"""Shared Football match prediction evaluation and frozen pre-match record ledger."""
from __future__ import annotations

import math
import time
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models.core import Match
from app.db.models.multisport_record import FootballPredictionRecord
from app.db.models.odds import OddsSelection, OddsSnapshot
from app.services.features.prophitbet import ProphitBetFeatureEngine, compute_kelly_stake


def calc_commercial_odds(p: float, margin: float = 0.05) -> float:
    if p <= 0:
        return 1.01
    commercial_p = min(0.98, p * (1 + margin))
    return round(1.0 / commercial_p, 2)


def score_outcome(prob_val: float, odds_val: float, ev_val: float) -> float:
    p_norm = prob_val / 100.0
    return round(
        min(
            99.0,
            max(15.0, (p_norm * 75.0) + min(15.0, (odds_val - 1.0) * 8.0) + max(-5.0, ev_val * 0.4)),
        ),
        1,
    )


def _kelly_unit(prob_val: float, odds_val: float) -> str:
    k = compute_kelly_stake(prob_val / 100.0, odds_val, bankroll_fraction=0.25)
    return f"{k['recommended_units']}u" if k["recommended_units"] > 0 else "0.5u"


def compute_football_match_eval(
    db: Session,
    m: Match,
    h_name: str,
    a_name: str,
    poisson_model: Any,
    team_stat_cache: Dict[Any, Any],
    pred_match_cache: Dict[int, Dict[str, Any]],
    compute_stat_projections_fn: Callable[..., Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute calibrated probabilities, odds, and ranked candidates for a football match."""
    now_utc = datetime.now(timezone.utc)

    real_odds: Dict[str, float] = {}
    snaps = db.query(OddsSnapshot).filter_by(match_id=m.id).all()
    if snaps:
        snap_ids = [sp.id for sp in snaps]
        for sel in db.query(OddsSelection).filter(OddsSelection.snapshot_id.in_(snap_ids)).all():
            if sel.odds and sel.odds > 1.01:
                real_odds[sel.selection] = float(sel.odds)

    cached_m = pred_match_cache.get(m.id)
    if (
        cached_m
        and cached_m.get("status") == m.status
        and "projected_stats_payload" in cached_m
        and (time.time() - cached_m.get("ts", 0) < 600)
    ):
        projected_stats_payload = cached_m["projected_stats_payload"]
        p_h = cached_m["p_h"]
        p_d = cached_m["p_d"]
        p_a = cached_m["p_a"]
        p_o15 = cached_m["p_o15"]
        p_o25 = cached_m["p_o25"]
        p_u25 = cached_m.get("p_u25", round(1.0 - p_o25, 4))
        p_btts = cached_m["p_btts"]
        p_h_o05 = cached_m.get("p_h_o05", 0.72)
        p_a_o05 = cached_m.get("p_a_o05", 0.65)
        p_1h_o05 = cached_m.get("p_1h_o05", 0.68)
        top_scorelines = cached_m.get("top_scorelines", [])
        lam_h = cached_m["lam_h"]
        lam_a = cached_m["lam_a"]
        proj_data = cached_m.get("proj_data", {})
    else:
        proj_data = compute_stat_projections_fn(db, m, team_cache=team_stat_cache)
        comb = proj_data.get("combined_projections") or {}
        t_proj = proj_data.get("team_projections") or {}
        h_corn = t_proj.get("home", {}).get("corners", 5.0)
        a_corn = t_proj.get("away", {}).get("corners", 4.5)
        c_total = comb.get("corners_total", 9.5)
        cards_total = comb.get("yellow_cards_total", 3.5)
        sot_total = comb.get("shots_on_target", 8.5)

        projected_stats_payload = {
            "corners_total": round(c_total, 1),
            "corners_home": round(h_corn, 1),
            "corners_away": round(a_corn, 1),
            "cards_total": round(cards_total, 1),
            "shots_on_target": round(sot_total, 1),
        }

        base_lam_h = 1.45
        base_lam_a = 1.15
        try:
            pred = poisson_model.predict(db, m.id, cutoff=m.kickoff_at or now_utc)
            if pred and getattr(pred, "status", "") == "valid":
                base_lam_h = float(getattr(pred, "expected_home_goals", 1.45))
                base_lam_a = float(getattr(pred, "expected_away_goals", 1.15))
        except Exception:
            h_sot = t_proj.get("home", {}).get("shots_on_target", 4.5)
            a_sot = t_proj.get("away", {}).get("shots_on_target", 3.8)
            base_lam_h = max(0.6, min(3.2, h_sot * 0.32))
            base_lam_a = max(0.5, min(2.8, a_sot * 0.30))

        if "home" in real_odds and "away" in real_odds:
            inv_h = 1.0 / real_odds["home"]
            inv_a = 1.0 / real_odds["away"]
            inv_d = (1.0 / real_odds["draw"]) if "draw" in real_odds else 0.25
            mkt_sum = inv_h + inv_d + inv_a
            if mkt_sum > 0:
                mp_h = max(0.05, inv_h / mkt_sum)
                mp_a = max(0.05, inv_a / mkt_sum)
                log_ratio = math.log(mp_h / mp_a)
                tot_base = base_lam_h + base_lam_a
                share_h = 1.0 / (1.0 + math.exp(-0.55 * log_ratio))
                mkt_lam_h = max(0.35, min(3.4, tot_base * share_h))
                mkt_lam_a = max(0.35, min(3.4, tot_base * (1.0 - share_h)))
                base_lam_h = round(0.45 * base_lam_h + 0.55 * mkt_lam_h, 2)
                base_lam_a = round(0.45 * base_lam_a + 0.55 * mkt_lam_a, 2)

        pb_engine = ProphitBetFeatureEngine()
        calib = pb_engine.calibrate_lambdas_and_probabilities(
            db,
            m.home_team_id,
            m.away_team_id,
            base_lam_h=base_lam_h,
            base_lam_a=base_lam_a,
            cutoff=m.kickoff_at or now_utc,
            match_id=m.id,
        )

        p_h = calib["p_h"]
        p_d = calib["p_d"]
        p_a = calib["p_a"]
        p_o15 = calib["p_o15"]
        p_o25 = calib["p_o25"]
        p_u25 = calib.get("p_u25", round(1.0 - p_o25, 4))
        p_btts = calib["p_btts"]
        p_h_o05 = calib.get("p_h_o05", 0.72)
        p_a_o05 = calib.get("p_a_o05", 0.65)
        p_1h_o05 = calib.get("p_1h_o05", 0.68)
        top_scorelines = calib.get("top_scorelines", [])
        lam_h = calib["lam_h"]
        lam_a = calib["lam_a"]

        pred_match_cache[m.id] = {
            "ts": time.time(),
            "status": m.status,
            "projected_stats_payload": projected_stats_payload,
            "p_h": p_h,
            "p_d": p_d,
            "p_a": p_a,
            "p_o15": p_o15,
            "p_o25": p_o25,
            "p_u25": p_u25,
            "p_btts": p_btts,
            "p_h_o05": p_h_o05,
            "p_a_o05": p_a_o05,
            "p_1h_o05": p_1h_o05,
            "top_scorelines": top_scorelines,
            "lam_h": lam_h,
            "lam_a": lam_a,
            "proj_data": proj_data,
        }

    def _get_market_odds(key: str, fair_p: float) -> float:
        if key in real_odds:
            return round(real_odds[key], 2)
        if key == "1x" and "home" in real_odds and "draw" in real_odds:
            imp = (1.0 / real_odds["home"]) + (1.0 / real_odds["draw"])
            return round(max(1.04, 1.0 / min(0.96, imp)), 2)
        if key == "x2" and "away" in real_odds and "draw" in real_odds:
            imp = (1.0 / real_odds["away"]) + (1.0 / real_odds["draw"])
            return round(max(1.04, 1.0 / min(0.96, imp)), 2)
        return calc_commercial_odds(fair_p)

    match_candidates: List[Dict[str, Any]] = []

    p_h_odds = _get_market_odds("home", p_h)
    p_h_ev = round(((p_h * p_h_odds) - 1.0) * 100, 1)
    p_h_pct = round(p_h * 100, 1)
    match_candidates.append({
        "pick": f"{h_name} to Win",
        "market": "1X2 (Match Winner)",
        "probability": p_h_pct,
        "odds": p_h_odds,
        "confidence": "VERY HIGH" if p_h >= 0.70 else ("HIGH" if p_h >= 0.58 else "MEDIUM"),
        "category": "BANKER" if p_h >= 0.70 else ("VALUE" if p_h_ev >= 5.0 else "MATCH_WINNER"),
        "badge": "Top Home Banker" if p_h >= 0.70 else ("High Value Edge" if p_h_ev >= 5.0 else "Home Win"),
        "ev_edge": f"+{p_h_ev}% Edge" if p_h_ev > 0 else f"{p_h_ev}% Edge",
        "ai_score": score_outcome(p_h_pct, p_h_odds, p_h_ev),
        "recommended_stake": _kelly_unit(p_h_pct, p_h_odds),
    })

    p_a_odds = _get_market_odds("away", p_a)
    p_a_ev = round(((p_a * p_a_odds) - 1.0) * 100, 1)
    p_a_pct = round(p_a * 100, 1)
    match_candidates.append({
        "pick": f"{a_name} to Win",
        "market": "1X2 (Match Winner)",
        "probability": p_a_pct,
        "odds": p_a_odds,
        "confidence": "VERY HIGH" if p_a >= 0.65 else ("HIGH" if p_a >= 0.55 else "MEDIUM"),
        "category": "BANKER" if p_a >= 0.65 else ("VALUE" if p_a_ev >= 5.0 else "MATCH_WINNER"),
        "badge": "Top Away Banker" if p_a >= 0.65 else ("High Value Edge" if p_a_ev >= 5.0 else "Away Win"),
        "ev_edge": f"+{p_a_ev}% Edge" if p_a_ev > 0 else f"{p_a_ev}% Edge",
        "ai_score": score_outcome(p_a_pct, p_a_odds, p_a_ev),
        "recommended_stake": _kelly_unit(p_a_pct, p_a_odds),
    })

    p_1x = min(0.98, p_h + p_d)
    p_1x_odds = _get_market_odds("1x", p_1x)
    p_1x_ev = round(((p_1x * p_1x_odds) - 1.0) * 100, 1)
    p_1x_pct = round(p_1x * 100, 1)
    match_candidates.append({
        "pick": f"{h_name} or Draw (1X)",
        "market": "Double Chance",
        "probability": p_1x_pct,
        "odds": p_1x_odds,
        "confidence": "VERY HIGH" if p_1x >= 0.80 else "HIGH",
        "category": "SAFETY",
        "badge": "Safe Buffer (1X)",
        "ev_edge": f"+{p_1x_ev}% Edge" if p_1x_ev > 0 else f"{p_1x_ev}% Edge",
        "ai_score": score_outcome(p_1x_pct, p_1x_odds, p_1x_ev),
        "recommended_stake": _kelly_unit(p_1x_pct, p_1x_odds),
    })

    p_x2 = min(0.98, p_d + p_a)
    p_x2_odds = _get_market_odds("x2", p_x2)
    p_x2_ev = round(((p_x2 * p_x2_odds) - 1.0) * 100, 1)
    p_x2_pct = round(p_x2 * 100, 1)
    match_candidates.append({
        "pick": f"{a_name} or Draw (X2)",
        "market": "Double Chance",
        "probability": p_x2_pct,
        "odds": p_x2_odds,
        "confidence": "VERY HIGH" if p_x2 >= 0.80 else "HIGH",
        "category": "SAFETY",
        "badge": "Safe Buffer (X2)",
        "ev_edge": f"+{p_x2_ev}% Edge" if p_x2_ev > 0 else f"{p_x2_ev}% Edge",
        "ai_score": score_outcome(p_x2_pct, p_x2_odds, p_x2_ev),
        "recommended_stake": _kelly_unit(p_x2_pct, p_x2_odds),
    })

    p_o15_odds = calc_commercial_odds(p_o15)
    p_o15_ev = round(((p_o15 * p_o15_odds) - 1.0) * 100, 1)
    p_o15_pct = round(p_o15 * 100, 1)
    match_candidates.append({
        "pick": "Over 1.5 Total Goals",
        "market": "Totals",
        "probability": p_o15_pct,
        "odds": p_o15_odds,
        "confidence": "VERY HIGH" if p_o15 >= 0.80 else "HIGH",
        "category": "GOALS",
        "badge": "Over 1.5 Lock",
        "ev_edge": f"+{p_o15_ev}% Edge" if p_o15_ev > 0 else f"{p_o15_ev}% Edge",
        "ai_score": score_outcome(p_o15_pct, p_o15_odds, p_o15_ev),
        "recommended_stake": _kelly_unit(p_o15_pct, p_o15_odds),
    })

    p_o25_odds = _get_market_odds("over_2.5", p_o25)
    p_o25_ev = round(((p_o25 * p_o25_odds) - 1.0) * 100, 1)
    p_o25_pct = round(p_o25 * 100, 1)
    match_candidates.append({
        "pick": "Over 2.5 Total Goals",
        "market": "Totals",
        "probability": p_o25_pct,
        "odds": p_o25_odds,
        "confidence": "HIGH" if p_o25 >= 0.65 else "MEDIUM",
        "category": "GOALS",
        "badge": "Over 2.5 Goals",
        "ev_edge": f"+{p_o25_ev}% Edge" if p_o25_ev > 0 else f"{p_o25_ev}% Edge",
        "ai_score": score_outcome(p_o25_pct, p_o25_odds, p_o25_ev),
        "recommended_stake": _kelly_unit(p_o25_pct, p_o25_odds),
    })

    p_u25_odds = _get_market_odds("under_2.5", p_u25)
    p_u25_ev = round(((p_u25 * p_u25_odds) - 1.0) * 100, 1)
    p_u25_pct = round(p_u25 * 100, 1)
    match_candidates.append({
        "pick": "Under 2.5 Total Goals",
        "market": "Totals",
        "probability": p_u25_pct,
        "odds": p_u25_odds,
        "confidence": "HIGH" if p_u25 >= 0.62 else "MEDIUM",
        "category": "SAFETY" if p_u25 >= 0.60 else "GOALS",
        "badge": "Low-Scoring Edge",
        "ev_edge": f"+{p_u25_ev}% Edge" if p_u25_ev > 0 else f"{p_u25_ev}% Edge",
        "ai_score": score_outcome(p_u25_pct, p_u25_odds, p_u25_ev),
        "recommended_stake": _kelly_unit(p_u25_pct, p_u25_odds),
    })

    p_btts_odds = calc_commercial_odds(p_btts)
    p_btts_ev = round(((p_btts * p_btts_odds) - 1.0) * 100, 1)
    p_btts_pct = round(p_btts * 100, 1)
    match_candidates.append({
        "pick": "Both Teams to Score (Yes)",
        "market": "BTTS",
        "probability": p_btts_pct,
        "odds": p_btts_odds,
        "confidence": "HIGH" if p_btts >= 0.65 else "MEDIUM",
        "category": "GOALS",
        "badge": "BTTS (Yes)",
        "ev_edge": f"+{p_btts_ev}% Edge" if p_btts_ev > 0 else f"{p_btts_ev}% Edge",
        "ai_score": score_outcome(p_btts_pct, p_btts_odds, p_btts_ev),
        "recommended_stake": _kelly_unit(p_btts_pct, p_btts_odds),
    })

    match_candidates.sort(key=lambda x: (x["probability"] * 0.70) + (x["ai_score"] * 0.30), reverse=True)

    return {
        "p_h": p_h,
        "p_d": p_d,
        "p_a": p_a,
        "p_o15": p_o15,
        "p_o25": p_o25,
        "p_u25": p_u25,
        "p_btts": p_btts,
        "p_h_o05": p_h_o05,
        "p_a_o05": p_a_o05,
        "p_1h_o05": p_1h_o05,
        "p_1x_pct": p_1x_pct,
        "p_x2_pct": p_x2_pct,
        "p_o15_pct": p_o15_pct,
        "p_u25_pct": p_u25_pct,
        "top_scorelines": top_scorelines,
        "lam_h": lam_h,
        "lam_a": lam_a,
        "projected_stats_payload": projected_stats_payload,
        "match_candidates": match_candidates,
        "best_outcome": match_candidates[0],
    }


def get_or_freeze_football_prediction(
    db: Session,
    m: Match,
    computed_best: Dict[str, Any],
    lam_h: float,
    lam_a: float,
    existing_records: Dict[int, FootballPredictionRecord],
) -> Dict[str, Any]:
    """Return the frozen pre-match prediction if one exists; otherwise freeze computed_best in DB."""
    rec = existing_records.get(m.id)
    if rec is not None:
        ev_pct = round(((rec.probability / 100.0) * rec.odds - 1.0) * 100.0, 1)
        return {
            "pick": rec.pick,
            "market": rec.market,
            "probability": rec.probability,
            "odds": rec.odds,
            "confidence": rec.confidence,
            "category": rec.category,
            "badge": computed_best.get("badge") or rec.category,
            "ev_edge": f"+{ev_pct}% Edge" if ev_pct > 0 else f"{ev_pct}% Edge",
            "ai_score": rec.ai_score,
            "recommended_stake": _kelly_unit(rec.probability, rec.odds),
            "lam_h": rec.lam_h,
            "lam_a": rec.lam_a,
        }

    rec = FootballPredictionRecord(
        match_id=m.id,
        pick=str(computed_best["pick"]),
        market=str(computed_best["market"]),
        probability=float(computed_best["probability"]),
        odds=float(computed_best["odds"]),
        confidence=str(computed_best["confidence"]),
        category=str(computed_best["category"]),
        ai_score=float(computed_best.get("ai_score") or 50.0),
        lam_h=float(lam_h),
        lam_a=float(lam_a),
        status_at_record=(m.status or "SCHEDULED").upper(),
    )
    db.add(rec)
    existing_records[m.id] = rec
    return computed_best


def freeze_upcoming_football_predictions(
    db: Session,
    compute_stat_projections_fn: Callable[..., Dict[str, Any]],
    hours: int = 72,
    limit: int = 250,
) -> int:
    """Proactively freeze pre-match FootballPredictionRecord rows for upcoming matches."""
    from datetime import timedelta
    from app.db.models.core import Team
    from app.services.predictions.poisson import PoissonModel

    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    end_utc = now_utc + timedelta(hours=max(1, hours))

    upcoming = (
        db.query(Match)
        .filter(
            Match.status.in_(["SCHEDULED", "PRE_MATCH"]),
            Match.kickoff_at.isnot(None),
            Match.kickoff_at >= now_utc - timedelta(hours=1),
            Match.kickoff_at <= end_utc,
        )
        .order_by(Match.kickoff_at.asc())
        .limit(limit)
        .all()
    )
    if not upcoming:
        return 0

    m_ids = [m.id for m in upcoming]
    existing_records: Dict[int, FootballPredictionRecord] = {
        r.match_id: r
        for r in db.query(FootballPredictionRecord)
        .filter(FootballPredictionRecord.match_id.in_(m_ids))
        .all()
    }
    to_freeze = [m for m in upcoming if m.id not in existing_records]
    if not to_freeze:
        return 0

    poisson_model = PoissonModel()
    team_stat_cache: Dict[Any, Any] = {}
    pred_match_cache: Dict[int, Dict[str, Any]] = {}
    frozen_count = 0

    for m in to_freeze:
        try:
            ht = db.get(Team, m.home_team_id) if m.home_team_id else None
            at = db.get(Team, m.away_team_id) if m.away_team_id else None
            h_name = ht.name if ht else "Home"
            a_name = at.name if at else "Away"
            eval_res = compute_football_match_eval(
                db=db,
                m=m,
                h_name=h_name,
                a_name=a_name,
                poisson_model=poisson_model,
                team_stat_cache=team_stat_cache,
                pred_match_cache=pred_match_cache,
                compute_stat_projections_fn=compute_stat_projections_fn,
            )
            get_or_freeze_football_prediction(
                db=db,
                m=m,
                computed_best=eval_res["best_outcome"],
                lam_h=eval_res["lam_h"],
                lam_a=eval_res["lam_a"],
                existing_records=existing_records,
            )
            frozen_count += 1
        except Exception:
            continue

    if frozen_count > 0:
        try:
            db.commit()
        except Exception:
            db.rollback()
            return 0
    return frozen_count
