"""API routes for Personal Bet Ledger, CLV tracking, and Pre-Kickoff sync."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.db.models.user_bets import UserBet
from app.services.bet_ledger import (
    get_bet_ledger_summary,
    log_user_bet,
    settle_and_update_clv,
    sync_prekickoff_lineups_and_odds,
)

router = APIRouter(prefix="/bets", tags=["bets"])


class CreateBetRequest(BaseModel):
    match_id: Optional[int] = None
    fixture: str = Field(..., min_length=2, max_length=256)
    home_team: str = ""
    away_team: str = ""
    league_code: str = ""
    league_name: str = ""
    kickoff_at: Optional[str] = None
    source_tab: str = "SHARP_EV"
    market: str = "1X2"
    pick: str = Field(..., min_length=1, max_length=160)
    model_probability: float = 50.0
    odds_taken: float = Field(..., gt=1.0)
    stake_units: float = Field(default=1.0, gt=0.0, le=25.0)
    notes: str = ""


@router.get("")
def read_bet_ledger(db: Session = Depends(get_db)):
    return get_bet_ledger_summary(db)


@router.post("")
def create_user_bet(body: CreateBetRequest, db: Session = Depends(get_db)):
    return log_user_bet(db, body.model_dump())


@router.post("/settle")
def trigger_bet_settlement(db: Session = Depends(get_db)):
    res = settle_and_update_clv(db)
    return {"status": "ok", **res, "summary": get_bet_ledger_summary(db)}


@router.post("/sync-prekickoff")
def trigger_prekickoff_sync(db: Session = Depends(get_db)):
    return sync_prekickoff_lineups_and_odds(db)


@router.post("/backfill-cloud")
def trigger_cloud_backfill(force_snapshot: bool = False, db: Session = Depends(get_db)):
    from app.services.cloud_sync import backfill_recent_espn_and_odds, restore_season_snapshot_if_sparse

    snap_res = restore_season_snapshot_if_sparse(db, force=force_snapshot)
    espn_res = backfill_recent_espn_and_odds(db, days_back=4, days_ahead=5)
    pk_res = sync_prekickoff_lineups_and_odds(db)
    return {"snapshot": snap_res, "espn_backfill": espn_res, "prekickoff": pk_res}


@router.delete("/{bet_id}")
def delete_user_bet(bet_id: int, db: Session = Depends(get_db)):
    row = db.query(UserBet).filter_by(id=bet_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Bet not found")
    db.delete(row)
    db.commit()
    return {"deleted": bet_id}
