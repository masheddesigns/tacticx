"""Live In-Play Prediction Engine with Cross-Competition Form, H2H & High-Probability Outcome Slips.

Powers:
1. Bivariate Remaining-Time Poisson Model split per team (`lam_rem_h`, `lam_rem_a`) using:
   - Cross-competition rolling form (PPG, win rate, scored/conceded tempo, streaks)
   - Cross-competition Head-to-Head dominance, avg goals, BTTS% and Over 2.5%
   - Live ESPN boxscore pressure (shots on target, total shots, corners, possession, saves)
   - Asymmetric red card adjustments & score-state desperation multipliers
2. Multi-Market Live Outcome Evaluation (`1X2`, `Double Chance`, `Draw No Bet`, `BTTS`,
   `Over/Under`, `Team Goals`, and exact-correlated Same-Game Live Builders).
3. High-Probability Live Outcome Slips (`live_slips`) combining top Form+H2H backed live picks
   (plus Form+H2H pre-match banker pairings when <2 live games are active).
"""
from __future__ import annotations

import concurrent.futures
import json
import math
import os
import ssl
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus
from app.services.club_history import cache_espn_summary_h2h_payload, get_head_to_head_history
from app.services.features.prophitbet import ProphitBetFeatureEngine
from app.services.predictions.math_utils import score_grid


def _fetch_live_boxscore(eid: str) -> Dict[str, Any]:
    """Fetch live team boxscore stats from ESPN event summary and warm H2H summary cache."""
    if not eid or "PYTEST_CURRENT_TEST" in os.environ:
        return {}
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={eid}"
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(
            url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
            d = json.loads(resp.read().decode())
            cache_espn_summary_h2h_payload(eid, d)
            bs_teams = (d.get("boxscore") or {}).get("teams") or []
            parsed: Dict[str, Any] = {}
            for idx, bt in enumerate(bs_teams[:2]):
                role = "home" if idx == 0 else "away"
                st_dict: Dict[str, float] = {}
                for s in bt.get("statistics") or []:
                    k = s.get("name")
                    v = s.get("displayValue")
                    if k and v is not None:
                        try:
                            st_dict[k] = float(str(v).replace("%", "").strip())
                        except (ValueError, TypeError):
                            pass
                parsed[role] = st_dict
            return parsed
    except Exception:
        return {}


def _fair_odds_from_prob(prob_01: float) -> float:
    return round(max(1.04, min(25.0, 1.0 / max(0.04, min(0.96, prob_01)))), 2)


def _confidence_label(prob_pct: float, align_score: float = 70.0) -> str:
    if prob_pct >= 80.0 or (prob_pct >= 72.0 and align_score >= 78.0):
        return "VERY HIGH"
    if prob_pct >= 66.0:
        return "HIGH"
    return "MEDIUM"


def _compute_recent_cross_comp_metrics(
    club_hist: Dict[str, Any], pb_form: Dict[str, float]
) -> Dict[str, Any]:
    """Blend cross-competition match history with ProphitBet recency-weighted form."""
    summary = club_hist.get("summary") or {}
    matches = club_hist.get("matches") or []
    played = int(summary.get("played") or 0)

    if played >= 2:
        recent = matches[:8]
        rn = max(1, len(recent))
        r_pts = sum(3.0 if r.get("result") == "W" else (1.0 if r.get("result") == "D" else 0.0) for r in recent)
        r_gf = sum(float(r.get("team_goals") or 0) for r in recent)
        r_ga = sum(float(r.get("opponent_goals") or 0) for r in recent)
        r_btts = sum(1 for r in recent if (r.get("team_goals") or 0) > 0 and (r.get("opponent_goals") or 0) > 0)
        r_o25 = sum(1 for r in recent if ((r.get("team_goals") or 0) + (r.get("opponent_goals") or 0)) >= 3)
        recent_ppg = r_pts / rn
        season_ppg = float(summary.get("ppg") or recent_ppg)
        blended_ppg = round(0.60 * recent_ppg + 0.40 * season_ppg, 2)
        return {
            "played": played,
            "form_list": [str(r.get("result") or "") for r in recent[:6] if r.get("result")],
            "ppg": blended_ppg,
            "win_rate_pct": round(float(summary.get("win_rate_pct") or 0.0), 1),
            "avg_gf": round(r_gf / rn, 2),
            "avg_ga": round(r_ga / rn, 2),
            "btts_pct": round(0.55 * ((r_btts / rn) * 100.0) + 0.45 * float(summary.get("btts_pct") or 50.0), 1),
            "over_25_pct": round(0.55 * ((r_o25 / rn) * 100.0) + 0.45 * float(summary.get("over_25_pct") or 50.0), 1),
            "clean_sheet_pct": round(float(summary.get("clean_sheet_pct") or 20.0), 1),
            "momentum_index": float(pb_form.get("momentum_index") or 1.0),
            "win_streak": int(pb_form.get("win_streak") or 0),
            "unbeaten_streak": int(pb_form.get("unbeaten_streak") or 0),
        }

    # Sparse fallback from ProphitBet DB rolling form
    pb_samp = int(pb_form.get("sample_size") or 0)
    ppg = round(float(pb_form.get("weighted_points") or 1.4), 2)
    gf = float(pb_form.get("weighted_scored") or 1.3)
    ga = float(pb_form.get("weighted_conceded") or 1.2)
    return {
        "played": pb_samp,
        "form_list": [],
        "ppg": ppg,
        "win_rate_pct": round(min(90.0, max(10.0, (ppg / 3.0) * 100.0)), 1),
        "avg_gf": round(gf, 2),
        "avg_ga": round(ga, 2),
        "btts_pct": round(min(85.0, max(25.0, (min(gf, ga) / 1.3) * 58.0)), 1),
        "over_25_pct": round(min(88.0, max(25.0, ((gf + ga) / 2.6) * 54.0)), 1),
        "clean_sheet_pct": round(max(10.0, min(60.0, 42.0 - ga * 14.0)), 1),
        "momentum_index": float(pb_form.get("momentum_index") or 1.0),
        "win_streak": int(pb_form.get("win_streak") or 0),
        "unbeaten_streak": int(pb_form.get("unbeaten_streak") or 0),
    }


def _extract_live_form_and_h2h(
    db: Session,
    m: Match,
    h_name: str,
    a_name: str,
    calib: Dict[str, Any],
    eid: Optional[str],
) -> Dict[str, Any]:
    """Assemble cross-competition form & H2H insights and directional scaling signals."""
    h2h_data = get_head_to_head_history(db, m.home_team_id, m.away_team_id, espn_match_event_id=eid)
    h2h_sum = h2h_data.get("summary") or {}
    h2h_matches = h2h_data.get("h2h_matches") or []

    h_metrics = _compute_recent_cross_comp_metrics(h2h_data.get("home_history") or {}, calib.get("home_form") or {})
    a_metrics = _compute_recent_cross_comp_metrics(h2h_data.get("away_history") or {}, calib.get("away_form") or {})

    # Form differential edge normalized to [-0.25, +0.25]
    rel_form = min(1.0, min(max(1, h_metrics["played"]), max(1, a_metrics["played"])) / 5.0)
    ppg_diff = (h_metrics["ppg"] - a_metrics["ppg"]) / 3.0
    gd_diff = ((h_metrics["avg_gf"] - h_metrics["avg_ga"]) - (a_metrics["avg_gf"] - a_metrics["avg_ga"])) * 0.12
    form_edge_home = max(-0.25, min(0.25, (ppg_diff * 0.70 + gd_diff * 0.30) * rel_form))

    # Bayesian-shrunk H2H edge & H2H goal tempo
    tot_h2h = int(h2h_sum.get("total_meetings") or 0)
    hw = int(h2h_sum.get("home_wins") or 0)
    dr = int(h2h_sum.get("draws") or 0)
    aw = int(h2h_sum.get("away_wins") or 0)
    h2h_btts = float(h2h_sum.get("btts_pct") or 50.0)
    h2h_o15 = float(h2h_sum.get("over_15_pct") or 70.0)
    h2h_o25 = float(h2h_sum.get("over_25_pct") or 50.0)
    h2h_avg_goals = float(h2h_sum.get("avg_total_goals") or 2.60) if tot_h2h > 0 else 2.60

    if tot_h2h > 0:
        shrink = tot_h2h / (tot_h2h + 3.0)
        raw_h2h_edge = ((hw + 0.5 * dr) / tot_h2h) - 0.5
        h2h_edge = max(-0.25, min(0.25, raw_h2h_edge * shrink))
        h2h_tempo = 1.0 + 0.28 * ((h2h_avg_goals / 2.65) - 1.0) * shrink
    else:
        h2h_edge = 0.0
        h2h_tempo = 1.0

    # Combined recent scoring tempo across clubs
    avg_o25 = (h_metrics["over_25_pct"] + a_metrics["over_25_pct"]) / 2.0
    form_tempo = 1.0 + 0.16 * ((avg_o25 - 52.0) / 50.0)
    tempo_scale = max(0.85, min(1.30, 0.55 * h2h_tempo + 0.45 * form_tempo))

    if form_edge_home >= 0.03:
        form_adv = "HOME"
        form_label = f"{h_name} stronger form ({h_metrics['ppg']:.2f} vs {a_metrics['ppg']:.2f} PPG)"
    elif form_edge_home <= -0.03:
        form_adv = "AWAY"
        form_label = f"{a_name} stronger form ({a_metrics['ppg']:.2f} vs {h_metrics['ppg']:.2f} PPG)"
    else:
        form_adv = "EVEN"
        form_label = f"Balanced recent form ({h_metrics['ppg']:.2f} vs {a_metrics['ppg']:.2f} PPG)"

    if tot_h2h == 0:
        dom_side = "NONE"
        h2h_summary_txt = "No prior H2H recorded — weighted on recent cross-comp form"
    else:
        if hw > aw + 1 or (hw > aw and h2h_edge >= 0.08):
            dom_side = "HOME"
        elif aw > hw + 1 or (aw > hw and h2h_edge <= -0.08):
            dom_side = "AWAY"
        else:
            dom_side = "BALANCED"
        h2h_summary_txt = (
            f"{tot_h2h} H2H ({hw}W-{dr}D-{aw}L) · {h2h_avg_goals:.2f} avg G · {h2h_btts:.0f}% BTTS · {h2h_o25:.0f}% O2.5"
        )

    return {
        "home_metrics": h_metrics,
        "away_metrics": a_metrics,
        "form_edge_home": round(form_edge_home, 4),
        "h2h_edge": round(h2h_edge, 4),
        "tempo_scale": round(tempo_scale, 3),
        "form_edge": {
            "home_form": h_metrics["form_list"],
            "away_form": a_metrics["form_list"],
            "home_ppg": h_metrics["ppg"],
            "away_ppg": a_metrics["ppg"],
            "home_win_rate": h_metrics["win_rate_pct"],
            "away_win_rate": a_metrics["win_rate_pct"],
            "home_btts_pct": h_metrics["btts_pct"],
            "away_btts_pct": a_metrics["btts_pct"],
            "home_over_25_pct": h_metrics["over_25_pct"],
            "away_over_25_pct": a_metrics["over_25_pct"],
            "home_played": h_metrics["played"],
            "away_played": a_metrics["played"],
            "form_advantage_team": form_adv,
            "summary_text": form_label,
        },
        "h2h_insight": {
            "total_meetings": tot_h2h,
            "home_wins": hw,
            "draws": dr,
            "away_wins": aw,
            "home_goals": int(h2h_sum.get("home_goals") or 0),
            "away_goals": int(h2h_sum.get("away_goals") or 0),
            "avg_total_goals": round(h2h_avg_goals, 2),
            "btts_pct": round(h2h_btts, 1),
            "over_15_pct": round(h2h_o15, 1),
            "over_25_pct": round(h2h_o25, 1),
            "dominance_side": dom_side,
            "summary_text": h2h_summary_txt,
            "recent_meetings": [
                {
                    "date": str(rm.get("date") or "")[:10],
                    "competition": rm.get("competition") or "Competition",
                    "home_team": rm.get("home_team") or h_name,
                    "away_team": rm.get("away_team") or a_name,
                    "home_score": rm.get("home_score"),
                    "away_score": rm.get("away_score"),
                }
                for rm in h2h_matches[:4]
            ],
        },
    }


def _compute_live_lambdas(
    calib: Dict[str, Any],
    context: Dict[str, Any],
    minute: int,
    cur_h: int,
    cur_a: int,
    h_st: Dict[str, float],
    a_st: Dict[str, float],
) -> Dict[str, float]:
    """Compute per-team remaining expected goals using form, H2H, live boxscore, red cards & game state."""
    clamped_min = max(1, min(89, minute))
    elapsed_frac = max(0.10, clamped_min / 90.0)
    # Late stoppage/final minutes still carry small scoring mass (~0.04 at 89-90')
    rem_frac = max(0.04, ((90.0 - clamped_min) / 90.0) ** 0.90)

    tilt = 0.45 * context["form_edge_home"] + 0.60 * context["h2h_edge"]
    tempo = context["tempo_scale"]
    pre_h = calib["lam_h"] * math.exp(tilt) * tempo
    pre_a = calib["lam_a"] * math.exp(-tilt) * tempo

    h_sot = float(h_st.get("shotsOnTarget", 0.0))
    a_sot = float(a_st.get("shotsOnTarget", 0.0))
    h_shots = float(h_st.get("totalShots", 0.0))
    a_shots = float(a_st.get("totalShots", 0.0))
    h_corn = float(h_st.get("wonCorners", 0.0))
    a_corn = float(a_st.get("wonCorners", 0.0))
    h_poss = float(h_st.get("possessionPct", 50.0))
    a_poss = float(a_st.get("possessionPct", 50.0))
    h_red = float(h_st.get("redCards", 0.0))
    a_red = float(a_st.get("redCards", 0.0))

    tot_sot = h_sot + a_sot
    tot_shots = h_shots + a_shots
    exp_sot_team = max(0.75, 4.5 * elapsed_frac)
    exp_corn_team = max(0.85, 5.5 * elapsed_frac)

    if tot_sot > 0 or tot_shots > 0:
        h_pace = 0.62 + 0.24 * min(2.2, h_sot / exp_sot_team) + 0.08 * min(2.0, h_corn / exp_corn_team) + 0.06 * (h_poss / 50.0)
        a_pace = 0.62 + 0.24 * min(2.2, a_sot / exp_sot_team) + 0.08 * min(2.0, a_corn / exp_corn_team) + 0.06 * (a_poss / 50.0)
    else:
        h_pace = 1.0
        a_pace = 1.0

    h_pace = max(0.75, min(1.55, h_pace))
    a_pace = max(0.75, min(1.55, a_pace))

    # Asymmetric Red Card effect
    net_red = a_red - h_red  # positive means away has more reds -> boosts home
    if net_red > 0:
        red_h = min(1.45, 1.0 + 0.24 * net_red)
        red_a = max(0.45, 1.0 - 0.30 * net_red)
    elif net_red < 0:
        red_a = min(1.45, 1.0 + 0.24 * (-net_red))
        red_h = max(0.45, 1.0 - 0.30 * (-net_red))
    else:
        red_h = 1.0
        red_a = 1.0

    # Score-state tactical desperation vs lead protection
    diff = cur_h - cur_a
    state_h, state_a = 1.0, 1.0
    if clamped_min >= 55:
        if diff == -1:
            state_h, state_a = 1.15, 0.94
        elif diff == 1:
            state_h, state_a = 0.94, 1.15
        elif diff <= -2 and clamped_min >= 70:
            state_h, state_a = 1.08, 0.90
        elif diff >= 2 and clamped_min >= 70:
            state_h, state_a = 0.90, 1.08

    lam_rem_h = round(max(0.03, min(3.2, pre_h * rem_frac * h_pace * red_h * state_h)), 3)
    lam_rem_a = round(max(0.03, min(3.2, pre_a * rem_frac * a_pace * red_a * state_a)), 3)
    lam_rem_total = round(lam_rem_h + lam_rem_a, 2)

    exp_sot_total = max(1.0, 9.0 * elapsed_frac)
    pace_ratio = (tot_sot / exp_sot_total) if tot_sot > 0 else 1.0

    return {
        "lam_rem_h": lam_rem_h,
        "lam_rem_a": lam_rem_a,
        "lam_rem_total": lam_rem_total,
        "pace_ratio": pace_ratio,
        "h_pace": h_pace,
        "a_pace": a_pace,
        "tot_sot": tot_sot,
        "tot_corn": h_corn + a_corn,
        "h_red": h_red,
        "a_red": a_red,
        "tot_red": int(h_red + a_red),
    }


def _evaluate_live_markets_and_outcomes(
    h_name: str,
    a_name: str,
    cur_h: int,
    cur_a: int,
    minute: int,
    lams: Dict[str, float],
    context: Dict[str, Any],
) -> Dict[str, Any]:
    """Build remaining-time bivariate Poisson grid and rank Form+H2H backed live outcomes."""
    cur_tot = cur_h + cur_a
    lam_h = lams["lam_rem_h"]
    lam_a = lams["lam_rem_a"]
    grid = score_grid(lam_h, lam_a, max_goals=7, dixon_coles_rho=-0.10)

    p_h = p_d = p_a = 0.0
    p_o_next = p_o_two = p_btts = 0.0
    p_h_next = p_a_next = p_zero_rem = 0.0
    p_h_and_o15 = p_1x_and_o_next = p_x2_and_o_next = 0.0

    for sc_key, prob in grid.items():
        try:
            dh, da = (int(x) for x in sc_key.split("-"))
        except ValueError:
            continue
        fh = cur_h + dh
        fa = cur_a + da
        d_tot = dh + da
        ft_tot = fh + fa

        if fh > fa:
            p_h += prob
        elif fh < fa:
            p_a += prob
        else:
            p_d += prob

        if d_tot >= 1:
            p_o_next += prob
        else:
            p_zero_rem += prob
        if d_tot >= 2:
            p_o_two += prob
        if dh >= 1:
            p_h_next += prob
        if da >= 1:
            p_a_next += prob
        if fh >= 1 and fa >= 1:
            p_btts += prob

        # Exact forward-looking bivariate correlated same-game builders
        builder_min_ft = (cur_tot + 1) if cur_tot >= 1 else 2
        if fh > fa and ft_tot >= builder_min_ft:
            p_h_and_o15 += prob
        if fh >= fa and d_tot >= 1:
            p_1x_and_o_next += prob
        if fh <= fa and d_tot >= 1:
            p_x2_and_o_next += prob

    p_1x = min(0.995, p_h + p_d)
    p_x2 = min(0.995, p_a + p_d)
    dnb_denom = max(0.001, p_h + p_a)
    p_dnb_h = p_h / dnb_denom
    p_dnb_a = p_a / dnb_denom
    p_under_15_rem = max(0.0, min(0.995, 1.0 - p_o_two))

    h2h_i = context["h2h_insight"]
    f_edge = context["form_edge"]
    h_m = context["home_metrics"]
    a_m = context["away_metrics"]
    form_edge_home = context["form_edge_home"]
    h2h_edge = context["h2h_edge"]

    h_hist_btts = (h2h_i["btts_pct"] * 0.45 + ((h_m["btts_pct"] + a_m["btts_pct"]) / 2.0) * 0.55)
    h_hist_o25 = (h2h_i["over_25_pct"] * 0.45 + ((h_m["over_25_pct"] + a_m["over_25_pct"]) / 2.0) * 0.55)

    def _align_side(side: str) -> Tuple[float, str]:
        """Compute 0-100 Form+H2H+Pace alignment score and short explanation."""
        score = 62.0
        notes: List[str] = []
        if side == "HOME":
            if form_edge_home > 0.03:
                score += 14.0
                notes.append(f"{h_name} form edge ({h_m['ppg']:.2f} vs {a_m['ppg']:.2f} PPG)")
            elif form_edge_home < -0.05:
                score -= 8.0
            if h2h_i["total_meetings"] > 0 and h2h_edge >= 0.05:
                score += 13.0
                notes.append(f"H2H lead ({h2h_i['home_wins']}W-{h2h_i['draws']}D-{h2h_i['away_wins']}L)")
            if cur_h > cur_a:
                score += 10.0
                notes.append(f"leading {cur_h}-{cur_a}")
            if lams["h_pace"] >= 1.08:
                score += 6.0
                notes.append("live attacking pace")
        elif side == "AWAY":
            if form_edge_home < -0.03:
                score += 14.0
                notes.append(f"{a_name} form edge ({a_m['ppg']:.2f} vs {h_m['ppg']:.2f} PPG)")
            elif form_edge_home > 0.05:
                score -= 8.0
            if h2h_i["total_meetings"] > 0 and h2h_edge <= -0.05:
                score += 13.0
                notes.append(f"H2H edge ({h2h_i['away_wins']}W-{h2h_i['draws']}D-{h2h_i['home_wins']}L)")
            if cur_a > cur_h:
                score += 10.0
                notes.append(f"leading {cur_h}-{cur_a}")
            if lams["a_pace"] >= 1.08:
                score += 6.0
                notes.append("live attacking pace")
        elif side == "OVER":
            if h_hist_o25 >= 62.0:
                score += 14.0
                notes.append(f"high scoring trend ({h_hist_o25:.0f}% O2.5)")
            if h2h_i["total_meetings"] > 0 and h2h_i["avg_total_goals"] >= 2.8:
                score += 11.0
                notes.append(f"H2H avg {h2h_i['avg_total_goals']:.2f}G")
            if lams["pace_ratio"] >= 1.12 or lams["tot_red"] >= 1:
                score += 9.0
                notes.append(f"{int(lams['tot_sot'])} SoT pressure")
        elif side == "BTTS":
            if h_hist_btts >= 62.0:
                score += 15.0
                notes.append(f"{h_hist_btts:.0f}% historical BTTS")
            if h2h_i["total_meetings"] > 0 and h2h_i["btts_pct"] >= 65.0:
                score += 12.0
                notes.append(f"H2H {h2h_i['btts_pct']:.0f}% BTTS")
            if lams["pace_ratio"] >= 1.05:
                score += 6.0
                notes.append("live end-to-end shots")
        elif side == "UNDER":
            if h_hist_o25 <= 45.0:
                score += 10.0
                notes.append("low-scoring form profile")
            if lams["pace_ratio"] <= 0.85:
                score += 8.0
                notes.append("low live shot pace")
        elif side == "EVEN":
            if cur_h == cur_a:
                score += 10.0
                notes.append(f"level {cur_h}-{cur_a} scoreline")
            if h2h_i["total_meetings"] > 0 and h2h_i["draws"] >= 1:
                score += 9.0
                notes.append(f"H2H {h2h_i['draws']} draws in {h2h_i['total_meetings']} mtgs")
            if lams["pace_ratio"] <= 0.95:
                score += 6.0
                notes.append("contained live pace")

        if not notes:
            notes.append(f"Form ({h_m['ppg']:.2f} vs {a_m['ppg']:.2f} PPG) + live pace")
        return round(max(35.0, min(99.0, score)), 1), " · ".join(notes[:3])

    next_line = cur_tot + 0.5
    safe_under_line = cur_tot + 1.5
    candidates: List[Dict[str, Any]] = []

    def _add(
        pick: str,
        market: str,
        prob_01: float,
        side: str,
        actionable_weight: float = 1.0,
    ) -> None:
        if prob_01 < 0.45:
            return
        align, reason = _align_side(side)
        prob_pct = round(min(99.5, max(1.0, prob_01 * 100.0)), 1)
        # Rank outcomes balancing win probability, Form+H2H alignment, and avoiding empty >97% passive fillers when active 70-95% edges exist
        if prob_pct >= 96.5 and market == "Live Totals" and "Under" in pick:
            utility = 45.0
        else:
            sweet_spot = prob_pct - (max(0.0, prob_pct - 94.0) * 0.45)
            utility = (sweet_spot * 0.62 + align * 0.38) * actionable_weight
        candidates.append({
            "pick": pick,
            "market": market,
            "probability": prob_pct,
            "fair_odds": _fair_odds_from_prob(prob_01),
            "confidence": _confidence_label(prob_pct, align),
            "form_h2h_score": align,
            "backing_reason": reason,
            "_utility": round(utility, 2),
        })

    _add(f"{h_name} to Win", "1X2 (Match Winner)", p_h, "HOME", 1.06)
    _add(f"{a_name} to Win", "1X2 (Match Winner)", p_a, "AWAY", 1.06)
    if minute < 85 or p_d >= 0.55:
        _add("Draw (FT)", "1X2 (Match Winner)", p_d, "EVEN", 0.96)
    _add(f"{h_name} or Draw (1X)", "Double Chance", p_1x, "HOME", 1.02)
    _add(f"{a_name} or Draw (X2)", "Double Chance", p_x2, "AWAY", 1.02)

    if cur_h == cur_a:
        _add(f"{h_name} (Draw No Bet)", "Draw No Bet", p_dnb_h, "HOME", 0.99)
        _add(f"{a_name} (Draw No Bet)", "Draw No Bet", p_dnb_a, "AWAY", 0.99)

    _add(f"Over {next_line} Match Goals", "Live Totals", p_o_next, "OVER", 1.05 if minute < 82 else 0.92)
    if p_o_two >= 0.48:
        _add(f"Over {cur_tot + 1.5} Match Goals", "Live Totals", p_o_two, "OVER", 0.98)

    # Only include Under (cur_tot + 1.5) when it's meaningful rather than deep stoppage-time filler
    if minute <= 78 or (lams["lam_rem_total"] <= 0.45 and cur_h == cur_a):
        _add(f"Under {safe_under_line} Match Goals", "Live Totals", p_under_15_rem, "UNDER", 0.84)

    # BTTS Yes only if not already settled in the match!
    if not (cur_h > 0 and cur_a > 0):
        _add("Both Teams to Score (Yes)", "Live BTTS", p_btts, "BTTS", 1.02)

    if p_h_next >= 0.52 and minute <= 78:
        _add(f"{h_name} Over {cur_h + 0.5} Goals", "Team Goals", p_h_next, "HOME", 0.97)
    if p_a_next >= 0.52 and minute <= 78:
        _add(f"{a_name} Over {cur_a + 0.5} Goals", "Team Goals", p_a_next, "AWAY", 0.97)

    builder_line = (cur_tot + 0.5) if cur_tot >= 1 else 1.5

    # Exact Correlated Builders (forward-looking, not yet settled)
    if p_h_and_o15 >= 0.55:
        _add(
            f"{h_name} Win & Over {builder_line} Goals",
            "Same-Game Builder",
            p_h_and_o15,
            "HOME",
            1.01,
        )
    if p_1x_and_o_next >= 0.55:
        _add(f"{h_name} (1X) & Over {next_line} Goals", "Same-Game Builder", p_1x_and_o_next, "OVER", 0.99)
    if p_x2_and_o_next >= 0.55:
        _add(f"{a_name} (X2) & Over {next_line} Goals", "Same-Game Builder", p_x2_and_o_next, "OVER", 0.99)

    if not candidates:
        fallback_pick = f"Over {next_line} Match Goals" if p_o_next >= 0.50 else f"Under {safe_under_line} Match Goals"
        fallback_p = p_o_next if p_o_next >= 0.50 else p_under_15_rem
        _add(fallback_pick, "Live Totals", max(0.45, fallback_p), "OVER" if p_o_next >= 0.50 else "UNDER", 1.0)

    # Deduplicate by pick label keeping highest utility, then pick best per distinct market family
    candidates.sort(key=lambda c: (c["_utility"], c["probability"]), reverse=True)
    primary = candidates[0]

    top_outcomes: List[Dict[str, Any]] = []
    seen_picks = set()
    for c in candidates:
        if c["pick"] in seen_picks:
            continue
        seen_picks.add(c["pick"])
        row = {k: v for k, v in c.items() if k != "_utility"}
        top_outcomes.append(row)
        if len(top_outcomes) >= 4:
            break

    return {
        "primary": {k: v for k, v in primary.items() if k != "_utility"},
        "top_live_outcomes": top_outcomes,
        "p_next_goal_pct": round(p_o_next * 100.0, 1),
        "p_2_plus_rem_pct": round(p_o_two * 100.0, 1),
        "live_win_probs": {
            "home_win": round(p_h * 100.0, 1),
            "draw": round(p_d * 100.0, 1),
            "away_win": round(p_a * 100.0, 1),
            "double_chance_1x": round(p_1x * 100.0, 1),
            "double_chance_x2": round(p_x2 * 100.0, 1),
            "btts_yes": round(p_btts * 100.0, 1),
            "over_next_line": round(p_o_next * 100.0, 1),
            "next_line": next_line,
            "home_scores_again": round(p_h_next * 100.0, 1),
            "away_scores_again": round(p_a_next * 100.0, 1),
        },
        "builder_combo": (
            {
                "pick": (
                    f"{h_name} Win & Over {builder_line} Goals"
                    if p_h_and_o15 >= max(p_1x_and_o_next, p_x2_and_o_next)
                    else (
                        f"{h_name} (1X) & Over {next_line} Goals"
                        if p_1x_and_o_next >= p_x2_and_o_next
                        else f"{a_name} (X2) & Over {next_line} Goals"
                    )
                ),
                "probability": round(max(p_h_and_o15, p_1x_and_o_next, p_x2_and_o_next) * 100.0, 1),
            }
            if max(p_h_and_o15, p_1x_and_o_next, p_x2_and_o_next) >= 0.55
            else None
        ),
    }


def _find_upcoming_form_h2h_bankers(
    db: Session,
    pb: ProphitBetFeatureEngine,
    exclude_match_ids: set[int],
    teams_map: Dict[int, Team],
    leagues_map: Dict[int, League],
    limit: int = 2,
) -> List[Dict[str, Any]]:
    """Find top upcoming pre-match high-probability outcomes backed by Form + H2H for pairing."""
    now_utc = datetime.now(timezone.utc)
    upcoming = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value]))
        .filter(Match.kickoff_at >= now_utc - timedelta(minutes=10), Match.kickoff_at <= now_utc + timedelta(hours=36))
        .order_by(Match.kickoff_at.asc())
        .limit(25)
        .all()
    )
    picks: List[Dict[str, Any]] = []
    for m in upcoming:
        if m.id in exclude_match_ids or not m.home_team_id or not m.away_team_id:
            continue
        ht = teams_map.get(m.home_team_id)
        at = teams_map.get(m.away_team_id)
        lg = leagues_map.get(m.league_id)
        h_name = ht.name if ht else "Home"
        a_name = at.name if at else "Away"
        calib = pb.calibrate_lambdas_and_probabilities(
            db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at or now_utc, match_id=m.id, league_id=m.league_id
        )
        hf = calib.get("home_form") or {}
        af = calib.get("away_form") or {}
        h2h = calib.get("h2h") or {}
        min_s = min(int(hf.get("sample_size") or 0), int(af.get("sample_size") or 0))
        if min_s < 1:
            continue

        opts = [
            (f"{h_name} or Draw (1X)", "Double Chance", min(0.96, calib["p_h"] + calib["p_d"]), "HOME"),
            (f"{a_name} or Draw (X2)", "Double Chance", min(0.96, calib["p_a"] + calib["p_d"]), "AWAY"),
            ("Over 1.5 Total Goals", "Totals", calib["p_o15"], "OVER"),
            (f"{h_name} to Win", "1X2 (Match Winner)", calib["p_h"], "HOME"),
            (f"{a_name} to Win", "1X2 (Match Winner)", calib["p_a"], "AWAY"),
        ]
        # Prefer actionable 72%-91% pre-match form/H2H bankers
        best_opt = max(
            opts,
            key=lambda o: (o[2] * 100.0) - max(0.0, o[2] * 100.0 - 90.0) * 0.6,
        )
        prob_01 = best_opt[2]
        if prob_01 < 0.68:
            continue
        prob_pct = round(prob_01 * 100.0, 1)
        h2h_n = int(h2h.get("h2h_sample") or 0)
        sample_bonus = min(15.0, min_s * 3.0) + min(12.0, h2h_n * 3.0)
        rank_score = prob_pct * 0.68 + sample_bonus
        reason_parts = [f"Form {hf.get('weighted_points', 1.4):.2f} vs {af.get('weighted_points', 1.4):.2f} PPG"]
        if h2h_n > 0:
            reason_parts.append(f"H2H {h2h_n} mtgs ({h2h.get('h2h_avg_goals', 2.5):.1f} avg G)")
        picks.append({
            "match_id": m.id,
            "fixture": f"{h_name} vs {a_name}",
            "home_team_logo": ht.logo_url if ht else None,
            "away_team_logo": at.logo_url if at else None,
            "league": lg.name if lg else "Football",
            "league_code": lg.code if lg else "LEAGUE",
            "pick": best_opt[0],
            "market": best_opt[1],
            "probability": round(prob_01, 4),
            "odds": _fair_odds_from_prob(prob_01),
            "confidence": "VERY HIGH" if prob_pct >= 80 else "HIGH",
            "status": "PRE-MATCH",
            "is_live": False,
            "reason": " · ".join(reason_parts),
            "_rank_score": rank_score,
        })

    picks.sort(key=lambda x: x["_rank_score"], reverse=True)
    return [{k: v for k, v in p.items() if k != "_rank_score"} for p in picks[:limit]]


def _make_slip_obj(
    picks: List[Dict[str, Any]],
    title: str,
    badge: str,
    description: str,
    slip_type: str,
    rank: int,
    is_single: bool = False,
) -> Dict[str, Any]:
    total_odds = 1.0
    combined_prob = 1.0
    for p in picks:
        total_odds *= float(p["odds"])
        prob_val = float(p["probability"])
        combined_prob *= (prob_val / 100.0 if prob_val > 1.0 else prob_val)
    return {
        "rank": rank,
        "title": title,
        "badge": badge,
        "type": slip_type,
        "description": description,
        "total_odds": round(total_odds, 2),
        "win_probability": round(combined_prob * 100.0, 1),
        "selections_count": len(picks),
        "outcome_status": "LIVE",
        "source_tag": "Live Form & H2H Engine",
        "is_single_match": is_single,
        "picks": picks,
    }


def _build_live_outcome_slips(
    db: Session,
    opportunities: List[Dict[str, Any]],
    pb: ProphitBetFeatureEngine,
    teams_map: Dict[int, Team],
    leagues_map: Dict[int, League],
) -> List[Dict[str, Any]]:
    """Build curated high-probability Live Outcome Slips driven by Form, H2H & Live Pace."""
    if not opportunities:
        return []

    def _opp_leg(opp: Dict[str, Any], outcome: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "match_id": opp["match_id"],
            "fixture": opp["fixture"],
            "home_team_logo": opp.get("home_team_logo"),
            "away_team_logo": opp.get("away_team_logo"),
            "league": f"{opp['league_name']} (LIVE {opp['minute']}')",
            "league_code": opp["league_code"],
            "pick": outcome["pick"],
            "market": outcome["market"],
            "probability": round(float(outcome["probability"]) / 100.0, 4),
            "odds": float(outcome["fair_odds"]),
            "confidence": outcome["confidence"],
            "status": "LIVE",
            "is_live": True,
            "live_score": opp["score"],
            "live_minute": opp["minute"],
            "reason": outcome["backing_reason"],
        }

    slips: List[Dict[str, Any]] = []

    # 1. Pure Multi-Match Live Banker Acca when >= 2 live matches exist
    if len(opportunities) >= 2:
        ranked_by_strength = sorted(
            opportunities,
            key=lambda o: (o.get("form_h2h_alignment_score", 60.0) * 0.45 + o["recommended_probability"] * 0.55),
            reverse=True,
        )
        pure_legs = [
            _opp_leg(opp, (opp.get("top_live_outcomes") or [])[0])
            for opp in ranked_by_strength[:3]
            if opp.get("top_live_outcomes")
        ]
        if len(pure_legs) >= 2:
            slips.append(
                _make_slip_obj(
                    pure_legs,
                    "Live Form & H2H Safe Acca",
                    "LIVE MULTI-BANKER",
                    "Top high-probability live outcomes across active matches aligned by form, H2H history & live pressure.",
                    "banker",
                    rank=len(slips) + 1,
                )
            )

        # Live Goals / BTTS Pace Slip if 2+ matches have Goals/BTTS outcomes
        goal_legs: List[Dict[str, Any]] = []
        for opp in opportunities:
            g_cand = next(
                (
                    oc
                    for oc in (opp.get("top_live_outcomes") or [])
                    if oc["market"] in ("Live Totals", "Live BTTS") and oc["probability"] >= 58.0
                ),
                None,
            )
            if g_cand:
                goal_legs.append(_opp_leg(opp, g_cand))
            if len(goal_legs) >= 3:
                break
        if len(goal_legs) >= 2:
            slips.append(
                _make_slip_obj(
                    goal_legs,
                    "Live Goals & H2H Pace Combo",
                    "LIVE GOALS SLIP",
                    "Combines live shots-on-target tempo with high historical H2H scoring & BTTS averages.",
                    "goals",
                    rank=len(slips) + 1,
                )
            )

    # 2. Highest-Confidence Single Live Banker Lock (form + H2H + live scoreline)
    best_opp = max(
        opportunities,
        key=lambda o: (o.get("form_h2h_alignment_score", 60.0) * 0.4 + o["recommended_probability"] * 0.6),
    )
    if best_opp.get("top_live_outcomes"):
        best_outcome = best_opp["top_live_outcomes"][0]
        slips.append(
            _make_slip_obj(
                [_opp_leg(best_opp, best_outcome)],
                f"Live Lock: {best_opp['fixture']}",
                "TOP LIVE BANKER",
                f"Highest form + H2H aligned live outcome ({best_opp['score']} @ {best_opp['minute']}'): {best_outcome['backing_reason']}.",
                "single_match",
                rank=len(slips) + 1,
                is_single=True,
            )
        )

    # 3. Live + Upcoming Form/H2H Banker Double (guarantees an actionable high-prob 2-leg slip even when 1 match is live)
    live_ids = {int(o["match_id"]) for o in opportunities}
    if best_opp.get("top_live_outcomes"):
        upcoming_bankers = _find_upcoming_form_h2h_bankers(db, pb, live_ids, teams_map, leagues_map, limit=2)
        if upcoming_bankers:
            hybrid_legs = [_opp_leg(best_opp, best_opp["top_live_outcomes"][0]), upcoming_bankers[0]]
            slips.append(
                _make_slip_obj(
                    hybrid_legs,
                    "Live + Form/H2H Matchday Double",
                    "HYBRID SAFE DOUBLE",
                    "Pairs the #1 live in-play lock with today's strongest form & H2H verified pre-match banker.",
                    "banker",
                    rank=len(slips) + 1,
                )
            )

    # 4. Exact Correlated Live Same-Game Builder (if a live match has a >=55% correlated combo)
    for opp in opportunities:
        builder = opp.get("builder_combo")
        if builder and builder["probability"] >= 55.0:
            p01 = builder["probability"] / 100.0
            builder_leg = _opp_leg(
                opp,
                {
                    "pick": builder["pick"],
                    "market": "Same-Game Builder",
                    "probability": builder["probability"],
                    "fair_odds": _fair_odds_from_prob(p01),
                    "confidence": _confidence_label(builder["probability"], opp.get("form_h2h_alignment_score", 70.0)),
                    "backing_reason": f"Bivariate remaining-time grid · {opp['h2h_insight']['summary_text']}",
                },
            )
            slips.append(
                _make_slip_obj(
                    [builder_leg],
                    f"Live Builder: {opp['fixture']}",
                    "SAME-GAME BUILDER",
                    "Exact bivariate Poisson result + goals combination verified against remaining-time correlation.",
                    "value",
                    rank=len(slips) + 1,
                    is_single=True,
                )
            )
            break

    # Assign clean rank ordering prioritizing higher win probability & alignment
    slips.sort(key=lambda s: (s["selections_count"] > 1, s["win_probability"]), reverse=True)
    for idx, s in enumerate(slips, 1):
        s["rank"] = idx
    return slips


def compute_live_inplay_opportunities_v2(db: Session) -> Dict[str, Any]:
    """Compute live remaining-time bivariate Poisson predictions, form/H2H edges & live outcome slips."""
    from app.api.routes.matches import _refresh_live_matches_if_needed

    _refresh_live_matches_if_needed(db, max_age_seconds=12)
    live_rows = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.LIVE.value, MatchStatus.HALFTIME.value]))
        .order_by(Match.minute.desc())
        .all()
    )

    if not live_rows:
        return {
            "live_count": 0,
            "opportunities": [],
            "live_slips": [],
            "scanner_meta": {
                "engine": "Live Bivariate Poisson + Cross-Comp Form & H2H",
                "h2h_integrated": True,
                "form_integrated": True,
            },
        }

    teams_map = {t.id: t for t in db.query(Team).all()}
    leagues_map = {l.id: l for l in db.query(League).all()}
    pb = ProphitBetFeatureEngine()

    # Fetch live boxscores strictly as pure-HTTP parallel jobs (never share Session across threads)
    boxscores: Dict[int, Dict[str, Any]] = {}
    targets: List[Tuple[int, str]] = []
    for m in live_rows:
        pmid = str(m.provider_match_id or "")
        if pmid.startswith("espn_"):
            tail = pmid.replace("espn_", "", 1)
            if tail.isdigit():
                targets.append((m.id, tail))

    if targets:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futs = {pool.submit(_fetch_live_boxscore, eid): mid for mid, eid in targets}
            try:
                for f in concurrent.futures.as_completed(futs, timeout=8):
                    mid = futs[f]
                    try:
                        boxscores[mid] = f.result()
                    except Exception:
                        pass
            except concurrent.futures.TimeoutError:
                pass

    eid_by_mid = {mid: eid for mid, eid in targets}
    opportunities: List[Dict[str, Any]] = []

    for m in live_rows:
        if not m.home_team_id or not m.away_team_id:
            continue
        ht = teams_map.get(m.home_team_id)
        at = teams_map.get(m.away_team_id)
        lg = leagues_map.get(m.league_id)
        h_name = ht.name if ht else "Home"
        a_name = at.name if at else "Away"

        calib = pb.calibrate_lambdas_and_probabilities(
            db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at, match_id=m.id, league_id=m.league_id
        )
        context = _extract_live_form_and_h2h(db, m, h_name, a_name, calib, eid_by_mid.get(m.id))

        minute = max(1, min(89, int(m.minute or 45)))
        elapsed_frac = max(0.10, minute / 90.0)
        cur_h = int(m.home_score or 0)
        cur_a = int(m.away_score or 0)
        cur_tot = cur_h + cur_a

        bx = boxscores.get(m.id, {})
        h_st = bx.get("home", {})
        a_st = bx.get("away", {})

        lams = _compute_live_lambdas(calib, context, minute, cur_h, cur_a, h_st, a_st)
        eval_res = _evaluate_live_markets_and_outcomes(h_name, a_name, cur_h, cur_a, minute, lams, context)
        primary = eval_res["primary"]

        # Build informative live + form + H2H signals
        signals: List[str] = []
        if m.status == "HALFTIME" and cur_tot == 0 and lams["tot_sot"] >= 4:
            signals.append("HT 0-0 High-xG Pressure")
        if lams["pace_ratio"] >= 1.25 and lams["tot_sot"] >= 3:
            signals.append(f"High Shot Pace ({int(lams['tot_sot'])} SoT in {minute}')")
        if lams["tot_corn"] >= max(5, int(11 * elapsed_frac)):
            signals.append(f"Corner Surge ({int(lams['tot_corn'])} corners)")
        if lams["tot_red"] >= 1:
            signals.append(f"Red Card Open Game ({int(lams['h_red'])}-{int(lams['a_red'])})")

        h2h_i = context["h2h_insight"]
        f_edge = context["form_edge"]
        if h2h_i["total_meetings"] >= 2 and h2h_i["avg_total_goals"] >= 3.0:
            signals.append(f"H2H High-Scoring ({h2h_i['avg_total_goals']:.1f} avg G · {h2h_i['btts_pct']:.0f}% BTTS)")
        elif h2h_i["dominance_side"] == "HOME":
            signals.append(f"H2H Home Edge ({h2h_i['home_wins']}W-{h2h_i['draws']}D-{h2h_i['away_wins']}L)")
        elif h2h_i["dominance_side"] == "AWAY":
            signals.append(f"H2H Away Edge ({h2h_i['away_wins']}W-{h2h_i['draws']}D-{h2h_i['home_wins']}L)")

        if f_edge["form_advantage_team"] != "EVEN":
            signals.append(
                f"Form Edge ({f_edge['home_ppg']:.2f} vs {f_edge['away_ppg']:.2f} PPG)"
            )
        if not signals:
            signals.append("Live Bivariate + Form/H2H Model")

        p_next = eval_res["p_next_goal_pct"]
        alert_level = (
            "HIGH"
            if (
                p_next >= 78.0
                or lams["tot_red"] >= 1
                or (m.status == "HALFTIME" and lams["tot_sot"] >= 4)
                or (primary["form_h2h_score"] >= 82.0 and primary["probability"] >= 74.0)
            )
            else "NORMAL"
        )

        opportunities.append({
            "match_id": m.id,
            "fixture": f"{h_name} vs {a_name}",
            "home_team": h_name,
            "away_team": a_name,
            "home_team_logo": ht.logo_url if ht else None,
            "away_team_logo": at.logo_url if at else None,
            "league_code": lg.code if lg else "LEAGUE",
            "league_name": lg.name if lg else "Football",
            "status": m.status,
            "minute": minute,
            "score": f"{cur_h} - {cur_a}",
            "home_score": cur_h,
            "away_score": cur_a,
            "live_stats": {
                "shots": f"{int(h_st.get('totalShots', 0))} - {int(a_st.get('totalShots', 0))}",
                "shots_on_target": f"{int(h_st.get('shotsOnTarget', 0))} - {int(a_st.get('shotsOnTarget', 0))}",
                "corners": f"{int(h_st.get('wonCorners', 0))} - {int(a_st.get('wonCorners', 0))}",
                "red_cards": f"{int(h_st.get('redCards', 0))} - {int(a_st.get('redCards', 0))}",
                "possession": f"{h_st.get('possessionPct', 50):.0f}% - {a_st.get('possessionPct', 50):.0f}%",
            },
            "remaining_home_xg": lams["lam_rem_h"],
            "remaining_away_xg": lams["lam_rem_a"],
            "remaining_expected_goals": lams["lam_rem_total"],
            "next_goal_probability": p_next,
            "two_more_goals_prob": eval_res["p_2_plus_rem_pct"],
            "recommended_live_pick": primary["pick"],
            "recommended_market": primary["market"],
            "recommended_probability": primary["probability"],
            "recommended_odds": primary["fair_odds"],
            "recommended_reason": primary["backing_reason"],
            "form_h2h_alignment_score": primary["form_h2h_score"],
            "top_live_outcomes": eval_res["top_live_outcomes"],
            "live_win_probs": eval_res["live_win_probs"],
            "form_edge": f_edge,
            "h2h_insight": h2h_i,
            "builder_combo": eval_res["builder_combo"],
            "alert_level": alert_level,
            "signals": signals[:4],
        })

    opportunities.sort(
        key=lambda x: (x["form_h2h_alignment_score"] * 0.40 + x["recommended_probability"] * 0.35 + x["next_goal_probability"] * 0.25),
        reverse=True,
    )
    live_slips = _build_live_outcome_slips(db, opportunities, pb, teams_map, leagues_map)
    return {
        "live_count": len(opportunities),
        "opportunities": opportunities,
        "live_slips": live_slips,
        "scanner_meta": {
            "engine": "Live Bivariate Poisson + Cross-Comp Form & H2H",
            "h2h_integrated": True,
            "form_integrated": True,
        },
    }
