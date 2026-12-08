"""Persist & settle Cricket, Basketball, and Tennis match predictions in DB."""
from __future__ import annotations

import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.session import get_session_factory
from app.db.models.multisport_record import MultiSportMatchRecord

logger = logging.getLogger(__name__)


def record_multisport_matches(sport: str, items: List[Dict[str, Any]]) -> None:
    """Upsert match + top prediction records for Cricket, Basketball, or Tennis."""
    if os.environ.get("PYTEST_CURRENT_TEST") or not items:
        return
    db: Optional[Session] = None
    try:
        db = get_session_factory()()
        eids = [str(it.get("event_id") or "") for it in items if it.get("event_id")]
        if not eids:
            return
        existing = {
            r.event_id: r
            for r in db.query(MultiSportMatchRecord)
            .filter(MultiSportMatchRecord.sport == sport, MultiSportMatchRecord.event_id.in_(eids))
            .all()
        }
        now = datetime.now(timezone.utc)
        for it in items:
            eid = str(it.get("event_id") or "")
            if not eid:
                continue
            ht = str(it.get("home_team") or "")
            at = str(it.get("away_team") or "")
            status = str(it.get("status") or "UPCOMING").upper()
            winner = str(it.get("winner_name") or "")
            pred_side = str(it.get("predicted_side") or "home").lower()
            pred_pick = str(it.get("predicted_pick") or (ht if pred_side == "home" else at))
            pred_prob = float(it.get("predicted_prob") or 50.0)
            pred_odds = float(it.get("predicted_odds") or 1.90)

            outcome = "PENDING"
            if status == "FINISHED" and winner:
                picked_team = ht if pred_side == "home" else at
                outcome = "WON" if winner.strip().lower() == picked_team.strip().lower() else "LOST"

            rec = existing.get(eid)
            if rec is None:
                rec = MultiSportMatchRecord(
                    sport=sport,
                    event_id=eid,
                    league=str(it.get("league") or ""),
                    fixture=str(it.get("fixture") or f"{ht} vs {at}"),
                    home_team=ht,
                    away_team=at,
                    start_time_utc=str(it.get("start_time_utc") or ""),
                    status=status,
                    home_score=str(it.get("home_score")) if it.get("home_score") is not None else None,
                    away_score=str(it.get("away_score")) if it.get("away_score") is not None else None,
                    winner_name=winner or None,
                    predicted_pick=pred_pick,
                    predicted_side=pred_side,
                    predicted_prob=pred_prob,
                    predicted_odds=pred_odds,
                    outcome_status=outcome,
                )
                db.add(rec)
                existing[eid] = rec
            else:
                rec.status = status
                if it.get("home_score") is not None:
                    rec.home_score = str(it.get("home_score"))
                if it.get("away_score") is not None:
                    rec.away_score = str(it.get("away_score"))
                if winner:
                    rec.winner_name = winner
                if rec.outcome_status == "PENDING" and outcome != "PENDING":
                    rec.outcome_status = outcome
                rec.updated_at = now
        db.commit()
    except Exception as exc:
        logger.debug("MultiSport ledger record skipped (%s): %s", sport, exc)
        if db is not None:
            db.rollback()
    finally:
        if db is not None:
            db.close()


def get_multisport_ledger(db: Session, sport: str = "all", limit: int = 100) -> Dict[str, Any]:
    """Return recorded matches and prediction settlement summary for Cricket/Basketball/Tennis."""
    q = db.query(MultiSportMatchRecord)
    if sport and sport.lower() != "all":
        q = q.filter(MultiSportMatchRecord.sport == sport.lower())
    rows = q.order_by(MultiSportMatchRecord.start_time_utc.desc(), MultiSportMatchRecord.id.desc()).limit(limit).all()

    settled = [r for r in rows if r.outcome_status in ("WON", "LOST")]
    won = sum(1 for r in settled if r.outcome_status == "WON")
    lost = sum(1 for r in settled if r.outcome_status == "LOST")
    net_units = round(sum((r.predicted_odds - 1.0) if r.outcome_status == "WON" else -1.0 for r in settled), 2)
    win_rate = round((won / len(settled)) * 100.0, 1) if settled else 0.0

    return {
        "sport": sport,
        "summary": {
            "total_records": len(rows),
            "settled_count": len(settled),
            "won_count": won,
            "lost_count": lost,
            "pending_count": len(rows) - len(settled),
            "win_rate_pct": win_rate,
            "net_units": net_units,
        },
        "records": [
            {
                "id": r.id,
                "sport": r.sport,
                "event_id": r.event_id,
                "league": r.league,
                "fixture": r.fixture,
                "home_team": r.home_team,
                "away_team": r.away_team,
                "start_time_utc": r.start_time_utc,
                "status": r.status,
                "home_score": r.home_score,
                "away_score": r.away_score,
                "winner_name": r.winner_name,
                "predicted_pick": r.predicted_pick,
                "predicted_prob": r.predicted_prob,
                "predicted_odds": r.predicted_odds,
                "outcome_status": r.outcome_status,
            }
            for r in rows
        ],
    }
