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
) -> Dict[str, Any]:
    """Generate Parimatch-style micro-market predictions & over-by-over visualization data."""
    max_overs = 20.0 if fmt_family == "T20" else (50.0 if fmt_family == "ODI" else 90.0)
    base_rpo = (8.5 + par_delta * 0.08) if fmt_family == "T20" else ((5.7 + par_delta * 0.03) if fmt_family == "ODI" else 3.45)

    # Determine active innings run rate & over progress
    active_runs, active_wkts, active_ov = 0, 0, 0.0
    if parsed_a and parsed_a[2] is not None:
        active_runs, active_wkts, active_ov, _ = parsed_a
    elif parsed_h and parsed_h[2] is not None:
        active_runs, active_wkts, active_ov, _ = parsed_h

    crr = (active_runs / active_ov) if (active_ov and active_ov > 0.5) else base_rpo
    ov_frac = min(1.0, active_ov / max_overs) if active_ov else 0.0

    # Phase multiplier (Death overs accelerate, early powerplay moderate)
    if fmt_family in ("T20", "ODI"):
        phase_mult = 1.24 if ov_frac >= 0.72 else (0.94 if ov_frac >= 0.25 else 1.04)
        phase_name = "Death Overs" if ov_frac >= 0.72 else ("Middle Overs" if ov_frac >= 0.25 else "Powerplay")
    else:
        phase_mult = 1.0
        phase_name = "Session Play"

    lam_over = max(2.2, min(14.5, (0.55 * crr + 0.45 * base_rpo) * phase_mult))
    line_main = 7.5 if fmt_family == "T20" else (5.5 if fmt_family == "ODI" else 3.5)
    p_under_main = _poisson_cdf(int(math.floor(line_main)), lam_over) * 100.0
    p_over_main = round(100.0 - p_under_main, 1)
    p_under_main = round(p_under_main, 1)

    p_odd_over = round(_odd_prob_poisson(lam_over) * 100.0, 1)
    p_even_over = round(100.0 - p_odd_over, 1)

    # Innings total Odd/Even
    innings_lam = (172 + par_delta) if fmt_family == "T20" else ((282 + par_delta) if fmt_family == "ODI" else 360)
    p_odd_inn = 50.2 if fmt_family == "T20" else 50.0
    p_even_inn = round(100.0 - p_odd_inn, 1)

    # Next Wicket Method probabilities (format + pitch adjusted)
    is_spin = "spin" in pitch_label.lower()
    if fmt_family == "TEST":
        caught_p, bowled_p, lbw_p, other_p = (56.0, 21.0, 18.0, 5.0) if is_spin else (60.0, 21.0, 14.0, 5.0)
    else:
        caught_p, bowled_p, lbw_p, other_p = (62.0, 16.0, 13.0, 9.0) if is_spin else (65.0, 17.0, 10.0, 8.0)

    # Wicket in next 2 overs probability
    wkt_hazard_per_ov = (0.31 if ov_frac >= 0.72 else 0.19) if fmt_family == "T20" else ((0.18 if ov_frac >= 0.72 else 0.12) if fmt_family == "ODI" else 0.09)
    p_wkt_next2 = round((1.0 - (1.0 - wkt_hazard_per_ov) ** 2) * 100.0, 1)

    # Boundaries & Sixes
    sixes_line = 11.5 if fmt_family == "T20" else (9.5 if fmt_family == "ODI" else 6.5)
    lam_sixes = sixes_line + (par_delta * 0.15)
    p_over_sixes = round((1.0 - _poisson_cdf(int(math.floor(sixes_line)), lam_sixes)) * 100.0, 1)

    # Player To Score milestones (from ESPN live/roster players, fallback to team slots)
    player_markets: List[Dict[str, Any]] = []
    batters = (summary_data or {}).get("batters") or []
    rosters = (summary_data or {}).get("rosters") or []

    candidate_names: List[Tuple[str, int, int]] = []
    for b in batters:
        if not b.get("dismissal"):  # currently batting or active
            candidate_names.append((b["name"], int(b.get("runs") or 0), int(b.get("balls") or 0)))
    if not candidate_names and rosters:
        for r in rosters:
            for nm in (r.get("players") or [])[:2]:
                candidate_names.append((nm, 0, 0))
    if not candidate_names:
        candidate_names = [
            (f"{home_team} Opener", 0, 0),
            (f"{home_team} #3 Batter", 0, 0),
            (f"{away_team} Opener", 0, 0),
            (f"{away_team} #3 Batter", 0, 0),
        ]

    for idx, (pname, cur_runs, cur_balls) in enumerate(candidate_names[:4]):
        milestone = 50 if (fmt_family in ("ODI", "TEST") or cur_runs >= 25) else 25
        needed = max(1, milestone - cur_runs)
        if cur_runs >= milestone:
            prob = 96.0
        else:
            # Exponential survival curve for remaining runs needed
            expected_rem = 34.0 if fmt_family == "TEST" else (29.0 if fmt_family == "ODI" else 22.0)
            if cur_balls > 15:
                expected_rem *= 1.18  # set batter bonus
            prob = round(max(12.0, min(92.0, math.exp(-needed / expected_rem) * 100.0)), 1)
        player_markets.append({
            "player": pname,
            "current_score": f"{cur_runs} ({cur_balls}b)" if cur_balls > 0 else "Pre-Innings",
            "market": f"To Score {milestone}+ Runs",
            "prob": prob,
            "odds": _fair_odds(prob),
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
    for i in range(1, steps + 1):
        frac = i / steps
        ov_mark = int(round(max_overs * frac))
        par_cum = int(round(innings_lam * (frac ** 1.06)))
        proj_cum = int(round(par_cum * (crr / max(1.0, base_rpo)) if active_ov > 0 else par_cum))
        worm_series.append({
            "over": ov_mark,
            "par_runs": par_cum,
            "projected_runs": proj_cum,
        })

    return {
        "phase_now": phase_name,
        "over_runs": {
            "expected_runs": round(lam_over, 1),
            "line": line_main,
            "over_prob": p_over_main,
            "over_odds": _fair_odds(p_over_main),
            "under_prob": p_under_main,
            "under_odds": _fair_odds(p_under_main),
        },
        "odd_even": {
            "over_odd_prob": p_odd_over,
            "over_odd_odds": _fair_odds(p_odd_over),
            "over_even_prob": p_even_over,
            "over_even_odds": _fair_odds(p_even_over),
            "innings_odd_prob": p_odd_inn,
            "innings_even_prob": p_even_inn,
        },
        "next_wicket": {
            "in_next_2_overs_prob": p_wkt_next2,
            "in_next_2_overs_odds": _fair_odds(p_wkt_next2),
            "methods": [
                {"method": "Caught", "prob": caught_p, "odds": _fair_odds(caught_p)},
                {"method": "Bowled", "prob": bowled_p, "odds": _fair_odds(bowled_p)},
                {"method": "LBW", "prob": lbw_p, "odds": _fair_odds(lbw_p)},
                {"method": "Run Out / Stumped", "prob": other_p, "odds": _fair_odds(other_p)},
            ],
        },
        "boundaries": {
            "sixes_line": sixes_line,
            "over_sixes_prob": p_over_sixes,
            "over_sixes_odds": _fair_odds(p_over_sixes),
            "under_sixes_prob": round(100.0 - p_over_sixes, 1),
            "under_sixes_odds": _fair_odds(100.0 - p_over_sixes),
        },
        "player_to_score": player_markets,
        "visualizations": {
            "phases": phases,
            "worm_series": worm_series,
        },
    }
