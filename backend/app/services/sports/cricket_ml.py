"""Unified Cricket ML & DLS Resource Engine (Cricsheet-inspired phase/resource + H2H + multi-factor ensemble)."""
from __future__ import annotations

import math
from typing import Any, Dict, Optional, Tuple


def remaining_batting_resource(overs_bowled: float, wickets_lost: int, max_overs: float) -> float:
    """Smooth Duckworth-Lewis-Stern style resource fraction remaining in [0.0, 1.0]."""
    overs_left = max(0.0, max_overs - max(0.0, overs_bowled))
    wkts_left = max(0, 10 - max(0, min(10, wickets_lost)))
    if overs_left <= 0 or wkts_left <= 0:
        return 0.0
    ov_frac = overs_left / max(1.0, max_overs)
    wkt_factor = (wkts_left / 10.0) ** 0.72
    res = (1.0 - math.exp(-2.3 * ov_frac)) / (1.0 - math.exp(-2.3)) * (0.35 + 0.65 * wkt_factor)
    return max(0.0, min(1.0, res))


def predict_cricket_ensemble(
    fmt_family: str,
    status_state: str,
    status_summary: str,
    home_team: str,
    away_team: str,
    elo_h: float,
    elo_a: float,
    pitch_label: str,
    par_delta: int,
    parsed_h: Optional[Tuple[int, int, Optional[float], Optional[int]]],
    parsed_a: Optional[Tuple[int, int, Optional[float], Optional[int]]],
    home_winner: bool,
    away_winner: bool,
    h2h_elo_delta: float = 0.0,
    h2h_summary: str = "",
    market_odds: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Combine Elo, Previous Games Form, H2H, Venue/Pitch, Market Consensus, and Live DLS/Test Lead."""
    # Sub-model 1: Format-aware Elo + Previous Games Form + H2H Prior
    elo_diff = (elo_h + 18.0 + h2h_elo_delta - elo_a) / 400.0
    p_elo = 1.0 / (1.0 + 10.0 ** (-elo_diff))

    # Sub-model 2: Venue & Pitch-Adjusted Prior
    venue_shift = 0.015 if par_delta <= -6 else (-0.01 if par_delta >= 10 else 0.005)
    p_venue = max(0.05, min(0.95, p_elo + venue_shift))

    draw_prob = 0.24 if fmt_family == "TEST" else 0.0
    prior_h = 0.65 * p_elo + 0.35 * p_venue

    # Sub-model 3: Blend Shin-stripped Market Consensus (25%) when live bookmaker odds exist
    if market_odds and status_state == "pre":
        mkt_h = float(market_odds.get("shin_home_prob", 50.0)) / 100.0
        mkt_d = float(market_odds.get("shin_draw_prob", 0.0)) / 100.0
        if fmt_family == "TEST" and mkt_d > 0:
            draw_prob = 0.70 * draw_prob + 0.30 * mkt_d
        cond_mkt_h = mkt_h / max(0.05, 1.0 - mkt_d)
        prior_h = 0.72 * prior_h + 0.28 * max(0.05, min(0.95, cond_mkt_h))

    if fmt_family == "TEST":
        home_prob = prior_h * (1.0 - draw_prob)
        away_prob = (1.0 - prior_h) * (1.0 - draw_prob)
    else:
        home_prob = prior_h
        away_prob = 1.0 - prior_h

    h2h_note = f" · {h2h_summary}" if h2h_summary else ""
    tactical_edge = (
        f"{home_team} edge ({pitch_label}{h2h_note})"
        if home_prob >= away_prob
        else f"{away_team} edge ({pitch_label}{h2h_note})"
    )
    if fmt_family == "T10":
        projected_total = f"{102 + round(par_delta * 0.6)}-{118 + round(par_delta * 0.6)} ({pitch_label})"
    elif fmt_family == "T20":
        projected_total = f"{166 + par_delta}-{180 + par_delta} ({pitch_label})"
    elif fmt_family == "ODI":
        projected_total = f"{272 + par_delta}-{292 + par_delta} ({pitch_label})"
    else:
        projected_total = f"340-390 ({pitch_label})"

    model_basis = f"Unified {fmt_family} Ensemble (Elo + Form + H2H + Pitch)"
    agreement = round((1.0 - abs(p_elo - p_venue)) * 100.0, 1)
    resource_pct: Optional[float] = None

    if status_state == "post":
        if home_winner:
            home_prob, away_prob, draw_prob = 1.0, 0.0, 0.0
            tactical_edge = f"{home_team} verified winner"
        elif away_winner:
            home_prob, away_prob, draw_prob = 0.0, 1.0, 0.0
            tactical_edge = f"{away_team} verified winner"
        else:
            if fmt_family == "TEST":
                home_prob, away_prob, draw_prob = 0.0, 0.0, 1.0
                tactical_edge = "Match drawn / no result"
            else:
                home_prob, away_prob, draw_prob = 0.5, 0.5, 0.0
                tactical_edge = status_summary or "Match tied / no result"
        model_basis = "Verified Final Result"
        agreement = 100.0
    elif status_state == "in":
        max_overs = (
            10.0 if fmt_family == "T10"
            else (20.0 if fmt_family == "T20" else (50.0 if fmt_family == "ODI" else 90.0))
        )
        chaser = None
        if parsed_h and parsed_h[3]:
            chaser = ("home", parsed_h)
        elif parsed_a and parsed_a[3]:
            chaser = ("away", parsed_a)

        if chaser is not None:
            side, (runs, wkts, overs, target) = chaser
            need = max(0, target - runs)
            ov_used = overs if overs is not None else max_overs * 0.5
            balls_left = max(1, int(round((max_overs - ov_used) * 6)))
            rrr = (need * 6.0) / balls_left
            wkts_left = max(0, 10 - wkts)
            res_rem = remaining_batting_resource(ov_used, wkts, max_overs)
            resource_pct = round(res_rem * 100.0, 1)

            par_rrr = (
                (10.8 + par_delta * 0.10) if fmt_family == "T10"
                else ((8.4 + par_delta * 0.08) if fmt_family == "T20" else ((5.8 + par_delta * 0.03) if fmt_family == "ODI" else 3.6))
            )
            z_chase = (par_rrr - rrr) * 0.52 + (wkts_left - 5) * 0.26 + (res_rem - 0.35) * 1.15
            p_chase_live = 1.0 / (1.0 + math.exp(-z_chase))
            p_prior_side = prior_h if side == "home" else (1.0 - prior_h)
            p_chase = max(0.03, min(0.97, 0.82 * p_chase_live + 0.18 * p_prior_side))

            if fmt_family == "TEST":
                draw_prob = max(0.05, min(0.35, 0.18 - (10 - wkts_left) * 0.015))
                if side == "home":
                    home_prob = p_chase * (1.0 - draw_prob)
                    away_prob = (1.0 - p_chase) * (1.0 - draw_prob)
                else:
                    away_prob = p_chase * (1.0 - draw_prob)
                    home_prob = (1.0 - p_chase) * (1.0 - draw_prob)
            else:
                if side == "home":
                    home_prob, away_prob = p_chase, 1.0 - p_chase
                else:
                    away_prob, home_prob = p_chase, 1.0 - p_chase

            chasing_name = home_team if side == "home" else away_team
            tactical_edge = f"{chasing_name} chase RRR {rrr:.2f} · {resource_pct}% DLS res"
            projected_total = f"Target {target}"
            model_basis = f"Unified {fmt_family} DLS Resource + Chase Ensemble"
            agreement = round((1.0 - abs(p_chase_live - p_prior_side) * 0.35) * 100.0, 1)

        elif fmt_family == "TEST" and parsed_h and parsed_a:
            # Test / First-Class multi-innings lead & wickets-in-hand live model
            rh, wh, _, _ = parsed_h
            ra, wa, _, _ = parsed_a
            # Estimate remaining potential for team still batting (if wickets < 10)
            est_h = rh + (max(0, 10 - wh) * 18 if wh < 10 else 0)
            est_a = ra + (max(0, 10 - wa) * 18 if wa < 10 else 0)
            lead_diff = est_h - est_a
            z_lead = lead_diff / 110.0 + (prior_h - 0.5) * 1.1
            p_home_cond = max(0.06, min(0.94, 1.0 / (1.0 + math.exp(-z_lead))))
            draw_prob = max(0.12, min(0.36, 0.28 - abs(lead_diff) / 1400.0))
            home_prob = p_home_cond * (1.0 - draw_prob)
            away_prob = (1.0 - p_home_cond) * (1.0 - draw_prob)
            leader = home_team if rh >= ra else away_team
            raw_lead = abs(rh - ra)
            tactical_edge = f"{leader} +{raw_lead} run position ({10 - wa} away / {10 - wh} home wkts)"
            projected_total = f"Lead {raw_lead}"
            model_basis = "Unified TEST Lead & Wickets Live Model"
            agreement = round((1.0 - abs(p_home_cond - prior_h) * 0.3) * 100.0, 1)

        elif parsed_h or parsed_a:
            # 1st innings live projection + live win-probability adjustment
            active_side = "home" if (parsed_h and not parsed_a) else ("away" if (parsed_a and not parsed_h) else "home")
            runs, wkts, overs, _ = parsed_h if active_side == "home" else parsed_a  # type: ignore[misc]
            ov = max(1.0, overs or 6.0)
            crr = runs / ov
            res_rem = remaining_batting_resource(ov, wkts, max_overs)
            resource_pct = round(res_rem * 100.0, 1)

            if fmt_family in ("T10", "T20", "ODI"):
                par_base = (
                    (110 + round(par_delta * 0.6)) if fmt_family == "T10"
                    else ((172 + par_delta) if fmt_family == "T20" else (282 + par_delta))
                )
                par_rr = par_base / max_overs
                proj = int(round(runs + par_base * res_rem * (0.7 + 0.3 * min(1.5, crr / par_rr))))
                projected_total = f"Proj {proj} ({crr:.2f} RPO)"
                # Batting team gains win-prob if projected > par, loses if wickets/RR lag
                bat_shift = max(-0.22, min(0.22, (proj - par_base) / (par_base * 0.65)))
                p_bat = max(0.08, min(0.92, (prior_h if active_side == "home" else 1.0 - prior_h) + bat_shift))
                if active_side == "home":
                    home_prob, away_prob = p_bat, 1.0 - p_bat
                else:
                    away_prob, home_prob = p_bat, 1.0 - p_bat
            else:
                projected_total = f"{runs}/{wkts} ({crr:.2f} RPO)"
                bat_shift = max(-0.14, min(0.14, (crr - 3.4) * 0.05 - max(0, wkts - 3) * 0.025))
                p_h_cond = max(0.08, min(0.92, prior_h + (bat_shift if active_side == "home" else -bat_shift)))
                home_prob = p_h_cond * (1.0 - draw_prob)
                away_prob = (1.0 - p_h_cond) * (1.0 - draw_prob)

            model_basis = f"Unified {fmt_family} DLS Resource + Run-Rate Model"
            tactical_edge = f"CRR {crr:.2f} · {resource_pct}% DLS res · {10 - wkts} wkts left"

    return {
        "home_win_prob": round(home_prob * 100.0, 1),
        "away_win_prob": round(away_prob * 100.0, 1),
        "draw_prob": round(draw_prob * 100.0, 1),
        "projected_total": projected_total,
        "tactical_edge": tactical_edge,
        "model_basis": model_basis + (" + Market Odds" if market_odds else ""),
        "model_agreement": agreement,
        "resource_pct": resource_pct,
        "h2h_summary": h2h_summary,
        "market_odds": market_odds,
    }
