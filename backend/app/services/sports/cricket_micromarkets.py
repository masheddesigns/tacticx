"""Parimatch-style Cricket micro-market predictions & visualizations (Over Runs, Odd/Even, Next Wicket, Player Milestones)."""
from __future__ import annotations

import json
import logging
import math
import os
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

_SUMMARY_CACHE: Dict[str, Dict[str, Any]] = {}
_SUMMARY_TTL = 45


def _poisson_cdf(k: int, lam: float) -> float:
    lam = max(0.05, lam)
    total = 0.0
    for i in range(k + 1):
        total += math.exp(-lam) * (lam ** i) / math.factorial(i)
    return min(0.999, max(0.001, total))


def _odd_prob_poisson(lam: float) -> float:
    """Exact Poisson parity P(X is odd) = (1 - exp(-2*lam)) / 2."""
    lam = max(0.2, lam)
    p = 0.5 * (1.0 - math.exp(-2.0 * lam))
    return max(0.42, min(0.58, p))


def _fair_odds(prob_pct: float) -> float:
    p = max(4.0, min(96.0, prob_pct))
    return round(max(1.04, (100.0 / p) * 0.95), 2)


def fetch_espn_match_summary(league_id: str, event_id: str) -> Dict[str, Any]:
    """Fetch live batting/bowling cards & Playing XI rosters from ESPN Cricket summary."""
    if os.environ.get("PYTEST_CURRENT_TEST") or not event_id:
        return {}
    key = f"{league_id}:{event_id}"
    now = time.time()
    cached = _SUMMARY_CACHE.get(key)
    if cached and (now - cached["ts"] < _SUMMARY_TTL):
        return cached["data"]

    lid = league_id or "0"
    url = f"https://site.api.espn.com/apis/site/v2/sports/cricket/{lid}/summary?event={event_id}"
    out: Dict[str, Any] = {"batters": [], "bowlers": [], "rosters": []}
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "TacticX-Cricket/1.0"})
        with urllib.request.urlopen(req, timeout=3.5) as resp:
            if resp.status == 200:
                data = json.loads(resp.read().decode("utf-8"))
                for r in data.get("rosters") or []:
                    tname = (r.get("team") or {}).get("displayName", "")
                    players = [
                        (p.get("athlete") or {}).get("displayName", "")
                        for p in (r.get("roster") or [])
                        if (p.get("athlete") or {}).get("displayName")
                    ]
                    if players:
                        out["rosters"].append({"team": tname, "players": players[:11]})

                for mc in data.get("matchcards") or []:
                    hl = str(mc.get("headline") or "").lower()
                    details = mc.get("playerDetails") or []
                    if "bat" in hl:
                        for p in details:
                            if p.get("playerName"):
                                out["batters"].append({
                                    "name": p.get("playerName"),
                                    "runs": int(p.get("runs") or 0),
                                    "balls": int(p.get("ballsFaced") or 0),
                                    "dismissal": str(p.get("dismissal") or ""),
                                })
                    elif "bowl" in hl:
                        for p in details:
                            if p.get("playerName"):
                                out["bowlers"].append({
                                    "name": p.get("playerName"),
                                    "wickets": int(p.get("wickets") or 0),
                                    "overs": str(p.get("overs") or "0"),
                                })
    except Exception as exc:
        logger.debug("Cricket summary fetch skipped for %s: %s", event_id, exc)

    _SUMMARY_CACHE[key] = {"ts": now, "data": out}
    return out


def _form_score(form_str: str) -> float:
    """Convert recent form string like 'WWLWL' into a [0.0, 1.0] win ratio."""
    letters = [ch for ch in (form_str or "").upper() if ch in ("W", "L", "D", "T")]
    if not letters:
        return 0.5
    wins = sum(1.0 if ch == "W" else (0.5 if ch in ("D", "T") else 0.0) for ch in letters)
    return wins / len(letters)


def _confidence_label(prob_pct: float) -> str:
    if prob_pct >= 62.0:
        return "Strong"
    if prob_pct >= 54.0:
        return "Lean"
    return "Slight Edge"


def compute_cricket_micromarkets(
    fmt_family: str,
    status: str,
    home_team: str,
    away_team: str,
    pitch_label: str,
    par_delta: int,
    parsed_h: Optional[Tuple[int, int, Optional[float], Optional[int]]],
    parsed_a: Optional[Tuple[int, int, Optional[float], Optional[int]]],
    summary_data: Optional[Dict[str, Any]] = None,
    home_form: str = "",
    away_form: str = "",
) -> Dict[str, Any]:
    """Generate Parimatch-style micro-market predictions, stat-backed recommendations & visualizations."""
    max_overs = 20.0 if fmt_family == "T20" else (50.0 if fmt_family == "ODI" else 90.0)
    base_rpo = (8.5 + par_delta * 0.08) if fmt_family == "T20" else ((5.7 + par_delta * 0.03) if fmt_family == "ODI" else 3.45)

    # Determine active innings run rate, over progress & chase target
    active_runs, active_wkts, active_ov, active_target = 0, 0, 0.0, None
    batting_side = "home"
    if parsed_a and parsed_a[2] is not None:
        active_runs, active_wkts, active_ov, active_target = parsed_a
        batting_side = "away"
    elif parsed_h and parsed_h[2] is not None:
        active_runs, active_wkts, active_ov, active_target = parsed_h
        batting_side = "home"

    crr = (active_runs / active_ov) if (active_ov and active_ov > 0.5) else base_rpo
    ov_frac = min(1.0, active_ov / max_overs) if active_ov else 0.0

    # Format-accurate phase thresholds (T20: PP 1-6, Mid 7-15, Death 16-20; ODI: PP 1-10, Mid 11-40, Death 41-50)
    if fmt_family == "T20":
        pp_end, death_start = 0.30, 0.75
        phase_mult = 1.24 if ov_frac >= death_start else (0.94 if ov_frac >= pp_end else 1.04)
        phase_name = "Death Overs" if ov_frac >= death_start else ("Middle Overs" if ov_frac >= pp_end else "Powerplay")
    elif fmt_family == "ODI":
        pp_end, death_start = 0.20, 0.80
        phase_mult = 1.24 if ov_frac >= death_start else (0.94 if ov_frac >= pp_end else 1.02)
        phase_name = "Death Overs" if ov_frac >= death_start else ("Middle Overs" if ov_frac >= pp_end else "Powerplay")
    else:
        phase_mult = 1.0
        phase_name = "Session Play"

    lam_over = max(2.2, min(14.5, (0.55 * crr + 0.45 * base_rpo) * phase_mult))
    line_main = 7.5 if fmt_family == "T20" else (5.5 if fmt_family == "ODI" else 3.5)
    p_under_main = _poisson_cdf(int(math.floor(line_main)), lam_over) * 100.0
    p_over_main = round(100.0 - p_under_main, 1)
    p_under_main = round(p_under_main, 1)

    over_runs_pick_over = p_over_main >= p_under_main
    over_runs_rec_prob = p_over_main if over_runs_pick_over else p_under_main
    over_runs_rec = {
        "pick": f"{'Over' if over_runs_pick_over else 'Under'} {line_main} Runs",
        "side": "over" if over_runs_pick_over else "under",
        "confidence": _confidence_label(over_runs_rec_prob),
        "prob": over_runs_rec_prob,
        "odds": _fair_odds(over_runs_rec_prob),
        "reason": f"Expected {round(lam_over, 1)} runs/ov ({phase_name} · CRR {round(crr, 2)} vs Par {round(base_rpo, 2)})",
    }

    p_odd_over = round(_odd_prob_poisson(lam_over) * 100.0, 1)
    p_even_over = round(100.0 - p_odd_over, 1)
    odd_pick = p_odd_over >= p_even_over
    odd_rec_prob = p_odd_over if odd_pick else p_even_over
    odd_even_rec = {
        "pick": "Over Runs: Odd" if odd_pick else "Over Runs: Even",
        "side": "odd" if odd_pick else "even",
        "confidence": _confidence_label(odd_rec_prob),
        "prob": odd_rec_prob,
        "odds": _fair_odds(odd_rec_prob),
        "reason": f"Poisson parity at λ={round(lam_over, 1)} runs/ov gives {'Odd' if odd_pick else 'Even'} {odd_rec_prob}%",
    }

    # Innings total Odd/Even
    innings_lam = (172 + par_delta) if fmt_family == "T20" else ((282 + par_delta) if fmt_family == "ODI" else 360)
    p_odd_inn = 50.2 if fmt_family == "T20" else 50.0
    p_even_inn = round(100.0 - p_odd_inn, 1)

    # Next Wicket Method probabilities (format + pitch adjusted)
    is_spin = "spin" in pitch_label.lower()
    if fmt_family == "TEST":
        caught_p, bowled_p, lbw_p, run_out_p, stumped_p, other_raw_p = (
            (56.0, 21.0, 18.0, 2.5, 1.5, 1.0) if is_spin else (60.0, 21.0, 14.0, 2.5, 1.5, 1.0)
        )
    else:
        caught_p, bowled_p, lbw_p, run_out_p, stumped_p, other_raw_p = (
            (62.0, 16.0, 13.0, 5.0, 2.8, 1.2) if is_spin else (65.0, 17.0, 10.0, 4.8, 2.0, 1.2)
        )
    other_p = round(run_out_p + stumped_p + other_raw_p, 1)
    not_caught_p = round(100.0 - caught_p, 1)

    # Wicket in next 2 overs probability (elevated when wickets already falling or in death overs)
    wkt_pressure = min(0.06, active_wkts * 0.008)
    wkt_hazard_per_ov = ((0.31 if ov_frac >= 0.72 else 0.19) if fmt_family == "T20" else ((0.18 if ov_frac >= 0.72 else 0.12) if fmt_family == "ODI" else 0.09)) + wkt_pressure
    p_wkt_next2 = round(min(78.0, (1.0 - (1.0 - wkt_hazard_per_ov) ** 2) * 100.0), 1)

    # Runs before next dismissal (partnership / wicket hazard)
    exp_partnership_runs = max(12.0, round(lam_over / max(0.08, wkt_hazard_per_ov), 1))
    rbd_line = max(10.5, round(exp_partnership_runs) - 0.5)
    rbd_under_p = round(_poisson_cdf(int(math.floor(rbd_line)), exp_partnership_runs) * 100.0, 1)
    rbd_over_p = round(100.0 - rbd_under_p, 1)
    rbd_odd_p = round(_odd_prob_poisson(exp_partnership_runs) * 100.0, 1)
    rbd_even_p = round(100.0 - rbd_odd_p, 1)

    next_wkt_rec = {
        "pick": "Next Wicket: Caught",
        "side": "Caught",
        "timing_pick": "Wicket in Next 2 Ov: YES" if p_wkt_next2 >= 45.0 else "Wicket in Next 2 Ov: NO",
        "confidence": _confidence_label(caught_p),
        "prob": caught_p,
        "odds": _fair_odds(caught_p),
        "reason": f"{pitch_label or 'Standard'} track · Caught accounts for {caught_p}% of {fmt_family} dismissals (2-ov hazard {p_wkt_next2}%)",
    }

    # Parimatch Exact Runs off Next Delivery & Delivery Over/Under (0.5 / 1.5 / 3.5)
    # Empirical ball-by-ball distribution scaled by expected runs per over (lam_over / 6)
    rpb = lam_over / 6.0
    w0 = max(0.22, 0.56 - rpb * 0.11)
    w1 = max(0.20, 0.25 + rpb * 0.04)
    w2 = max(0.05, 0.06 + rpb * 0.015)
    w3 = max(0.012, 0.012 + rpb * 0.004)
    w4 = max(0.06, 0.07 + rpb * 0.032)
    w5p = max(0.015, 0.015 + rpb * 0.018)
    w_sum = w0 + w1 + w2 + w3 + w4 + w5p
    exact_outcomes = [
        ("0 runs", round((w0 / w_sum) * 100.0, 1)),
        ("1 run", round((w1 / w_sum) * 100.0, 1)),
        ("2 runs", round((w2 / w_sum) * 100.0, 1)),
        ("3 runs", round((w3 / w_sum) * 100.0, 1)),
        ("4 runs", round((w4 / w_sum) * 100.0, 1)),
        ("5+ runs", round((w5p / w_sum) * 100.0, 1)),
    ]
    exact_delivery_list = [
        {"outcome": lbl, "prob": p, "odds": _fair_odds(p)}
        for lbl, p in exact_outcomes
    ]
    p_dot = exact_outcomes[0][1]
    p_over_05 = round(100.0 - p_dot, 1)
    p_over_15 = round(max(6.0, exact_outcomes[2][1] + exact_outcomes[3][1] + exact_outcomes[4][1] + exact_outcomes[5][1]), 1)
    p_over_35 = round(max(4.0, exact_outcomes[4][1] + exact_outcomes[5][1]), 1)
    delivery_totals = [
        {
            "line": 0.5,
            "over_prob": p_over_05,
            "over_odds": _fair_odds(p_over_05),
            "under_prob": p_dot,
            "under_odds": _fair_odds(p_dot),
        },
        {
            "line": 1.5,
            "over_prob": p_over_15,
            "over_odds": _fair_odds(p_over_15),
            "under_prob": round(100.0 - p_over_15, 1),
            "under_odds": _fair_odds(100.0 - p_over_15),
        },
        {
            "line": 3.5,
            "over_prob": p_over_35,
            "over_odds": _fair_odds(p_over_35),
            "under_prob": round(100.0 - p_over_35, 1),
            "under_odds": _fair_odds(100.0 - p_over_35),
        },
    ]
    best_deliv = max(exact_delivery_list, key=lambda x: x["prob"])
    delivery_rec = {
        "pick": f"Delivery: {best_deliv['outcome']} (or Under 1.5)",
        "side": best_deliv["outcome"],
        "confidence": _confidence_label(max(best_deliv["prob"], 100.0 - p_over_15)),
        "prob": best_deliv["prob"],
        "odds": best_deliv["odds"],
        "reason": f"At {round(lam_over, 1)} runs/ov ({round(rpb, 2)}/ball), dot/single outcomes cover {round(p_dot + exact_outcomes[1][1], 1)}%",
    }

    # Parimatch Innings Total Runs 5-Line Ladder
    proj_innings_mid = int(round((innings_lam * 0.6 + (crr * max_overs) * 0.4) if active_ov > 0 else innings_lam))
    if active_target and active_target > 0:
        proj_innings_mid = min(active_target, proj_innings_mid)
    ladder_step = 15 if fmt_family == "T20" else 20
    innings_sigma = 22.0 if fmt_family == "T20" else (34.0 if fmt_family == "ODI" else 48.0)
    ladder_lines = []
    for offset in (-2, -1, 0, 1, 2):
        ln = max(40.5, float(proj_innings_mid + offset * ladder_step) - 0.5)
        z = (ln - proj_innings_mid) / innings_sigma
        # Logistic approximation to normal CDF
        p_under_ln = round(max(8.0, min(92.0, (1.0 / (1.0 + math.exp(-1.7 * z))) * 100.0)), 1)
        p_over_ln = round(100.0 - p_under_ln, 1)
        ladder_lines.append({
            "line": ln,
            "over_prob": p_over_ln,
            "over_odds": _fair_odds(p_over_ln),
            "under_prob": p_under_ln,
            "under_odds": _fair_odds(p_under_ln),
        })
    mid_ladder = ladder_lines[2]
    ladder_rec = {
        "pick": f"{'Over' if mid_ladder['over_prob'] >= mid_ladder['under_prob'] else 'Under'} {mid_ladder['line']} Innings Runs",
        "side": "over" if mid_ladder["over_prob"] >= mid_ladder["under_prob"] else "under",
        "confidence": _confidence_label(max(mid_ladder["over_prob"], mid_ladder["under_prob"])),
        "prob": max(mid_ladder["over_prob"], mid_ladder["under_prob"]),
        "odds": mid_ladder["over_odds"] if mid_ladder["over_prob"] >= mid_ladder["under_prob"] else mid_ladder["under_odds"],
        "reason": f"Projected innings total {proj_innings_mid} (Venue par {innings_lam}, CRR {round(crr, 2)})",
    }

    # Parimatch First 5 Overs & First 10 Overs (Over/Under + Even/Odd)
    def _session_block(overs_n: int) -> Dict[str, Any]:
        exp_n = round(max(6.0, base_rpo * overs_n * (1.02 if fmt_family == "T20" else 0.96)), 1)
        ln = float(int(round(exp_n))) - 0.5
        p_u = round(_poisson_cdf(int(math.floor(ln)), exp_n) * 100.0, 1)
        p_o = round(100.0 - p_u, 1)
        p_odd_n = round(_odd_prob_poisson(exp_n) * 100.0, 1)
        p_even_n = round(100.0 - p_odd_n, 1)
        pick_o = p_o >= p_u
        best_p = p_o if pick_o else p_u
        return {
            "overs": overs_n,
            "expected_runs": exp_n,
            "line": ln,
            "over_prob": p_o,
            "over_odds": _fair_odds(p_o),
            "under_prob": p_u,
            "under_odds": _fair_odds(p_u),
            "odd_prob": p_odd_n,
            "odd_odds": _fair_odds(p_odd_n),
            "even_prob": p_even_n,
            "even_odds": _fair_odds(p_even_n),
            "recommendation": {
                "pick": f"First {overs_n} Ov: {'Over' if pick_o else 'Under'} {ln}",
                "side": "over" if pick_o else "under",
                "confidence": _confidence_label(best_p),
                "prob": best_p,
                "odds": _fair_odds(best_p),
                "reason": f"Powerplay pace projects {exp_n} runs in first {overs_n} overs",
            },
        }

    session_overs = {
        "first_5": _session_block(5),
        "first_10": _session_block(10),
    }

    # Boundaries & Sixes
    sixes_line = 11.5 if fmt_family == "T20" else (9.5 if fmt_family == "ODI" else 6.5)
    lam_sixes = sixes_line + (par_delta * 0.15)
    p_over_sixes = round((1.0 - _poisson_cdf(int(math.floor(sixes_line)), lam_sixes)) * 100.0, 1)
    p_under_sixes = round(100.0 - p_over_sixes, 1)
    sixes_pick_over = p_over_sixes >= p_under_sixes
    sixes_rec_prob = p_over_sixes if sixes_pick_over else p_under_sixes
    boundaries_rec = {
        "pick": f"{'Over' if sixes_pick_over else 'Under'} {sixes_line} Sixes",
        "side": "over" if sixes_pick_over else "under",
        "confidence": _confidence_label(sixes_rec_prob),
        "prob": sixes_rec_prob,
        "odds": _fair_odds(sixes_rec_prob),
        "reason": f"Venue par delta ({par_delta:+d}) & {fmt_family} boundary rate project {round(lam_sixes, 1)} sixes",
    }

    # Player To Score milestones (from ESPN live/roster players, fallback to team slots)
    player_markets: List[Dict[str, Any]] = []
    batters = (summary_data or {}).get("batters") or []
    rosters = (summary_data or {}).get("rosters") or []

    home_f = _form_score(home_form)
    away_f = _form_score(away_form)

    candidate_names: List[Tuple[str, int, int, float]] = []
    for idx_b, b in enumerate(batters):
        if not b.get("dismissal"):  # currently batting or active
            team_f = away_f if batting_side == "away" else home_f
            candidate_names.append((b["name"], int(b.get("runs") or 0), int(b.get("balls") or 0), team_f))
    if not candidate_names and rosters:
        for r_idx, r in enumerate(rosters[:2]):
            t_f = home_f if r_idx == 0 else away_f
            for slot_idx, nm in enumerate((r.get("players") or [])[:2]):
                # Slot 0 (opener) slightly higher volume than slot 1 (#3)
                slot_adj = 0.04 if slot_idx == 0 else -0.02
                candidate_names.append((nm, 0, 0, max(0.25, min(0.85, t_f + slot_adj))))
    if not candidate_names:
        candidate_names = [
            (f"{home_team} Opener", 0, 0, min(0.85, home_f + 0.04)),
            (f"{home_team} #3 Batter", 0, 0, max(0.25, home_f - 0.02)),
            (f"{away_team} Opener", 0, 0, min(0.85, away_f + 0.04)),
            (f"{away_team} #3 Batter", 0, 0, max(0.25, away_f - 0.02)),
        ]

    for idx, (pname, cur_runs, cur_balls, t_form) in enumerate(candidate_names[:4]):
        milestone = 50 if (fmt_family in ("ODI", "TEST") or cur_runs >= 25) else 25
        needed = max(1, milestone - cur_runs)
        sr = round((cur_runs / cur_balls) * 100.0, 1) if cur_balls > 0 else 0.0
        if cur_runs >= milestone:
            prob = 96.0
        else:
            # Exponential survival curve adjusted by set-batter status, team form, pitch par & order slot
            expected_rem = 34.0 if fmt_family == "TEST" else (29.0 if fmt_family == "ODI" else 22.0)
            expected_rem *= (0.90 + t_form * 0.24) * (1.0 + max(-0.12, min(0.15, par_delta * 0.008)))
            if cur_balls > 15:
                expected_rem *= 1.18  # set batter bonus
            if idx % 2 == 0:
                expected_rem *= 1.05  # opener / top slot ball volume
            prob = round(max(12.0, min(92.0, math.exp(-needed / expected_rem) * 100.0)), 1)

        if cur_runs >= milestone:
            verdict, conf = "Cleared", "Strong"
            p_reason = f"Already on {cur_runs} ({cur_balls}b, SR {sr})"
        elif prob >= 45.0:
            verdict, conf = "Recommended", "Strong"
            p_reason = f"Set at crease ({cur_runs} off {cur_balls}b, SR {sr})" if cur_balls > 0 else f"Top-order volume · Team form {int(t_form * 100)}%"
        elif prob >= 25.0:
            verdict, conf = "Value Pick", "Lean"
            p_reason = f"Needs {needed} more · Pitch par {par_delta:+d}" if cur_balls > 0 else f"Form rating {int(t_form * 100)}% · Pitch par {par_delta:+d}"
        else:
            verdict, conf = "Longshot", "Slight Edge"
            p_reason = f"Needs {needed} runs · High milestone hurdle"

        # Individual batter Parimatch props: Total Runs O/U line, Even/Odd, Catch Out 2-way
        indiv_base = (24.5 if fmt_family == "T20" else (31.5 if fmt_family == "ODI" else 34.5))
        indiv_line = max(14.5, round(cur_runs + indiv_base * (0.90 + t_form * 0.22) * (0.85 if idx % 2 else 1.0)) - 0.5)
        indiv_exp = max(12.0, cur_runs + (expected_rem * 0.92))
        indiv_under_p = round(_poisson_cdf(int(math.floor(indiv_line)), indiv_exp) * 100.0, 1)
        indiv_over_p = round(100.0 - indiv_under_p, 1)
        indiv_odd_p = round(_odd_prob_poisson(indiv_exp) * 100.0, 1)
        indiv_even_p = round(100.0 - indiv_odd_p, 1)
        indiv_caught_p = round(min(72.0, caught_p + (2.0 if fmt_family == "T20" else 0.0)), 1)
        indiv_not_caught_p = round(100.0 - indiv_caught_p, 1)

        exp_fours = round(indiv_exp * (0.115 if fmt_family == "T20" else 0.095), 1)
        exp_sixes = round(indiv_exp * (0.042 if fmt_family == "T20" else 0.022), 1)
        exp_sr = round(sr if sr > 40 else (134.0 if fmt_family == "T20" else (88.0 if fmt_family == "ODI" else 54.0)), 1)

        player_markets.append({
            "player": pname,
            "current_score": f"{cur_runs} ({cur_balls}b)" if cur_balls > 0 else "Pre-Innings",
            "market": f"To Score {milestone}+ Runs",
            "expected_runs": round(indiv_exp, 1),
            "expected_fours": exp_fours,
            "expected_sixes": exp_sixes,
            "expected_sr": exp_sr,
            "prob": prob,
            "odds": _fair_odds(prob),
            "line": indiv_line,
            "over_prob": indiv_over_p,
            "over_odds": _fair_odds(indiv_over_p),
            "under_prob": indiv_under_p,
            "under_odds": _fair_odds(indiv_under_p),
            "even_prob": indiv_even_p,
            "even_odds": _fair_odds(indiv_even_p),
            "odd_prob": indiv_odd_p,
            "odd_odds": _fair_odds(indiv_odd_p),
            "caught_prob": indiv_caught_p,
            "caught_odds": _fair_odds(indiv_caught_p),
            "not_caught_prob": indiv_not_caught_p,
            "not_caught_odds": _fair_odds(indiv_not_caught_p),
            "recommendation": {
                "verdict": verdict,
                "confidence": conf,
                "reason": p_reason,
            },
        })

    # Bowler Wicket-Taker Projections (adapted from Beyond-Instinct / Cricsheet hazard model)
    bowlers = (summary_data or {}).get("bowlers") or []
    bowler_candidates: List[Tuple[str, int, str, float]] = []
    for idx_bw, bw in enumerate(bowlers[:4]):
        bowler_candidates.append((
            bw["name"],
            int(bw.get("wickets") or 0),
            str(bw.get("overs") or "0"),
            away_f if batting_side == "home" else home_f,
        ))
    if not bowler_candidates and rosters:
        for r_idx, r in enumerate(rosters[:2]):
            t_f = away_f if r_idx == 0 else home_f
            tail = list(reversed(r.get("players") or []))[:2]
            for nm in tail:
                bowler_candidates.append((nm, 0, "0", t_f))
    if not bowler_candidates:
        bowler_candidates = [
            (f"{away_team} Strike Pacer", 0, "0", away_f),
            (f"{away_team} Lead Spinner", 0, "0", away_f),
            (f"{home_team} Strike Pacer", 0, "0", home_f),
            (f"{home_team} Lead Spinner", 0, "0", home_f),
        ]

    bowler_projections: List[Dict[str, Any]] = []
    base_xw = 1.45 if fmt_family == "T20" else (1.75 if fmt_family == "ODI" else 2.25)
    for b_idx, (bname, cur_wkts, cur_ov_str, bf) in enumerate(bowler_candidates[:4]):
        pitch_mult = 1.12 if (is_spin and b_idx % 2 == 1) or (not is_spin and b_idx % 2 == 0) else 0.96
        xw = round(max(0.65, cur_wkts + base_xw * pitch_mult * (0.90 + bf * 0.22)), 2)
        p_1plus = round((1.0 - math.exp(-xw)) * 100.0, 1)
        p_2plus = round(max(8.0, (1.0 - math.exp(-xw) * (1.0 + xw)) * 100.0), 1)
        exp_econ = round(base_rpo * (0.94 if b_idx % 2 == 0 else 0.89), 2)
        b_verdict = "Top Wicket Pick" if p_1plus >= 76.0 else ("Value Bowler" if p_1plus >= 64.0 else "Hold")
        bowler_projections.append({
            "player": bname,
            "current_figures": f"{cur_wkts}w ({cur_ov_str} ov)" if cur_ov_str not in ("0", "0.0", "") else "Pre-Spell",
            "expected_wickets": xw,
            "expected_economy": exp_econ,
            "one_plus_prob": p_1plus,
            "one_plus_odds": _fair_odds(p_1plus),
            "two_plus_prob": p_2plus,
            "two_plus_odds": _fair_odds(p_2plus),
            "verdict": b_verdict,
            "reason": f"{pitch_label or 'Standard'} surface · xW {xw} · Econ {exp_econ}",
        })

    # Visualizations: Phase RPO Breakdown + 10-bucket Worm Chart
    if fmt_family == "T20":
        phases = [
            {"phase": "Powerplay (1-6)", "rpo": round(base_rpo * 1.04, 2), "wicket_risk": 22},
            {"phase": "Middle (7-15)", "rpo": round(base_rpo * 0.92, 2), "wicket_risk": 17},
            {"phase": "Death (16-20)", "rpo": round(base_rpo * 1.26, 2), "wicket_risk": 34},
        ]
    elif fmt_family == "ODI":
        phases = [
            {"phase": "Powerplay (1-10)", "rpo": round(base_rpo * 0.95, 2), "wicket_risk": 15},
            {"phase": "Middle (11-40)", "rpo": round(base_rpo * 0.92, 2), "wicket_risk": 12},
            {"phase": "Death (41-50)", "rpo": round(base_rpo * 1.32, 2), "wicket_risk": 28},
        ]
    else:
        phases = [
            {"phase": "Session 1 (New Ball)", "rpo": round(base_rpo * 0.92, 2), "wicket_risk": 14},
            {"phase": "Session 2 (Middle)", "rpo": round(base_rpo * 1.03, 2), "wicket_risk": 10},
            {"phase": "Session 3 (Old Ball)", "rpo": round(base_rpo * 1.06, 2), "wicket_risk": 12},
        ]

    worm_series = []
    steps = 10
    chase_cap = active_target if (active_target and active_target > 0) else None
    for i in range(1, steps + 1):
        frac = i / steps
        ov_mark = int(round(max_overs * frac))
        par_cum = int(round(innings_lam * (frac ** 1.06)))
        raw_proj = int(round(par_cum * (crr / max(1.0, base_rpo)) if active_ov > 0 else par_cum))
        proj_cum = min(chase_cap, raw_proj) if chase_cap else raw_proj
        worm_series.append({
            "over": ov_mark,
            "par_runs": par_cum,
            "projected_runs": proj_cum,
        })

    # Top stat-backed recommendations ranked across all micro-markets
    best_player = max(player_markets, key=lambda x: x["prob"]) if player_markets else None
    top_recs = [
        {
            "market": "Next Wicket Method",
            "pick": next_wkt_rec["pick"],
            "prob": next_wkt_rec["prob"],
            "odds": next_wkt_rec["odds"],
            "confidence": next_wkt_rec["confidence"],
            "reason": next_wkt_rec["reason"],
            "slip_key": "wkt-Caught",
        },
        {
            "market": "Total Sixes",
            "pick": boundaries_rec["pick"],
            "prob": boundaries_rec["prob"],
            "odds": boundaries_rec["odds"],
            "confidence": boundaries_rec["confidence"],
            "reason": boundaries_rec["reason"],
            "slip_key": "six-hi" if boundaries_rec["side"] == "over" else "six-lo",
        },
        {
            "market": "Runs in Over",
            "pick": over_runs_rec["pick"],
            "prob": over_runs_rec["prob"],
            "odds": over_runs_rec["odds"],
            "confidence": over_runs_rec["confidence"],
            "reason": over_runs_rec["reason"],
            "slip_key": "over-hi" if over_runs_rec["side"] == "over" else "over-lo",
        },
    ]
    if best_player and best_player["prob"] >= 30.0:
        top_recs.append({
            "market": "Player Milestone",
            "pick": f"{best_player['player']} — {best_player['market']}",
            "prob": best_player["prob"],
            "odds": best_player["odds"],
            "confidence": best_player["recommendation"]["confidence"],
            "reason": best_player["recommendation"]["reason"],
            "slip_key": f"pl-{player_markets.index(best_player)}",
        })
    top_recs.sort(key=lambda x: x["prob"], reverse=True)

    return {
        "phase_now": phase_name,
        "top_recommendations": top_recs[:3],
        "over_runs": {
            "expected_runs": round(lam_over, 1),
            "line": line_main,
            "over_prob": p_over_main,
            "over_odds": _fair_odds(p_over_main),
            "under_prob": p_under_main,
            "under_odds": _fair_odds(p_under_main),
            "recommendation": over_runs_rec,
        },
        "odd_even": {
            "over_odd_prob": p_odd_over,
            "over_odd_odds": _fair_odds(p_odd_over),
            "over_even_prob": p_even_over,
            "over_even_odds": _fair_odds(p_even_over),
            "innings_odd_prob": p_odd_inn,
            "innings_even_prob": p_even_inn,
            "recommendation": odd_even_rec,
        },
        "delivery_runs": {
            "exact": exact_delivery_list,
            "totals": delivery_totals,
            "recommendation": delivery_rec,
        },
        "innings_total_ladder": {
            "projected_total": proj_innings_mid,
            "lines": ladder_lines,
            "recommendation": ladder_rec,
        },
        "session_overs": session_overs,
        "next_wicket": {
            "in_next_2_overs_prob": p_wkt_next2,
            "in_next_2_overs_odds": _fair_odds(p_wkt_next2),
            "two_way": [
                {"method": "Caught", "prob": caught_p, "odds": _fair_odds(caught_p)},
                {"method": "Not caught", "prob": not_caught_p, "odds": _fair_odds(not_caught_p)},
            ],
            "six_way": [
                {"method": "Caught", "prob": caught_p, "odds": _fair_odds(caught_p)},
                {"method": "Bowled", "prob": bowled_p, "odds": _fair_odds(bowled_p)},
                {"method": "LBW", "prob": lbw_p, "odds": _fair_odds(lbw_p)},
                {"method": "Run out", "prob": run_out_p, "odds": _fair_odds(run_out_p)},
                {"method": "Stumped", "prob": stumped_p, "odds": _fair_odds(stumped_p)},
                {"method": "Other", "prob": other_raw_p, "odds": _fair_odds(other_raw_p)},
            ],
            "methods": [
                {"method": "Caught", "prob": caught_p, "odds": _fair_odds(caught_p)},
                {"method": "Bowled", "prob": bowled_p, "odds": _fair_odds(bowled_p)},
                {"method": "LBW", "prob": lbw_p, "odds": _fair_odds(lbw_p)},
                {"method": "Run Out / Stumped", "prob": other_p, "odds": _fair_odds(other_p)},
            ],
            "runs_before_dismissal": {
                "line": rbd_line,
                "over_prob": rbd_over_p,
                "over_odds": _fair_odds(rbd_over_p),
                "under_prob": rbd_under_p,
                "under_odds": _fair_odds(rbd_under_p),
                "even_prob": rbd_even_p,
                "even_odds": _fair_odds(rbd_even_p),
                "odd_prob": rbd_odd_p,
                "odd_odds": _fair_odds(rbd_odd_p),
            },
            "recommendation": next_wkt_rec,
        },
        "boundaries": {
            "sixes_line": sixes_line,
            "over_sixes_prob": p_over_sixes,
            "over_sixes_odds": _fair_odds(p_over_sixes),
            "under_sixes_prob": p_under_sixes,
            "under_sixes_odds": _fair_odds(p_under_sixes),
            "recommendation": boundaries_rec,
        },
        "player_to_score": player_markets,
        "bowler_projections": bowler_projections,
        "visualizations": {
            "phases": phases,
            "worm_series": worm_series,
        },
    }
