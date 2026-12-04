"""Sync/ingestion trigger endpoints (manual + visibility for the scheduler)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.db.models.core import League
from app.db.models.logs import DataSyncLog

router = APIRouter(prefix="/sync", tags=["sync"])


@router.get("/logs", summary="Recent ingestion runs (visibility into quota + failures)")
def sync_logs(db: Session = Depends(get_db), limit: int = 20):
    rows = db.query(DataSyncLog).order_by(DataSyncLog.created_at.desc()).limit(min(limit, 100)).all()
    return {"data": [
        {"provider": r.provider, "operation": r.operation, "league": r.league,
         "match_id": r.match_id, "received": r.records_received, "inserted": r.records_inserted,
         "updated": r.records_updated, "skipped": r.records_skipped,
         "duration_seconds": r.duration_seconds, "errors": r.errors,
         "created_at": r.created_at}
        for r in rows
    ]}


@router.get("/leagues", summary="Configured leagues and their provider mapping")
def configured_leagues(db: Session = Depends(get_db)):
    from app.config import get_settings

    configured = {e["code"]: e for e in get_settings().supported_leagues_parsed()}
    rows = db.query(League).all()
    stored = {r.code: r for r in rows}
    return {"data": [
        {"code": code, "provider_id": e["provider_id"], "season": e["season"],
         "ingested": code in stored}
        for code, e in configured.items()
    ]}


@router.post("/seed-expanded", summary="Re-seed authentic expanded leagues fixtures and predictions")
def trigger_seed_expanded(db: Session = Depends(get_db)):
    try:
        try:
            from scripts.seed_expanded_leagues import seed_expanded_leagues
        except ImportError:
            from backend.scripts.seed_expanded_leagues import seed_expanded_leagues
        result = seed_expanded_leagues(db)
        return {"status": "success", "result": result}
    except Exception as e:
        import traceback
        return {"status": "error", "message": str(e), "traceback": traceback.format_exc()}


@router.post("/season-backfill", summary="Record 2026/27 season or multi-season historical fixtures, scores, and odds")
def trigger_season_backfill(
    full_season: bool = Query(True),
    seasons_back: int = Query(0, ge=0, le=3, description="Number of prior seasons to include (0=2026/27, 2=2024/25..2026/27)"),
    days_ahead: int = Query(14, ge=1, le=30),
    db: Session = Depends(get_db),
):
    from app.api.routes.matches import _DAILY_SLIPS_CACHE
    from app.services.cloud_sync import backfill_full_season_espn, backfill_recent_espn_and_odds

    season_start = f"{2026 - seasons_back}0701"
    res = (
        backfill_full_season_espn(db, season_start=season_start, days_ahead=days_ahead)
        if full_season
        else backfill_recent_espn_and_odds(db, days_back=7, days_ahead=days_ahead)
    )
    _DAILY_SLIPS_CACHE.clear()
    return {"status": "success", "result": res}


@router.get("/fix-fixtures", summary="Purge fabricated fixtures and ensure authentic schedule from ESPN (GET)")
@router.post("/fix-fixtures", summary="Purge fabricated fixtures and ensure authentic schedule from ESPN (POST)")
def trigger_fix_fixtures(db: Session = Depends(get_db)):
    try:
        from app.services.match_progression import purge_phantom_fixtures_if_needed, sync_espn_live_and_recent
        from app.api.routes.matches import _DAILY_SLIPS_CACHE
        purge_phantom_fixtures_if_needed(db)
        sync_espn_live_and_recent(db, max_age_seconds=0)
        _DAILY_SLIPS_CACHE.clear()
        return {"status": "success", "message": "Purged phantom fixtures and synced authentic ESPN schedule"}
    except Exception as e:
        import traceback
        return {"status": "error", "message": str(e), "traceback": traceback.format_exc()}


@router.post("/season-backfill", summary="Record 2026/27 season or multi-season historical fixtures, scores, and odds")
def trigger_season_backfill(
    full_season: bool = Query(True),
    seasons_back: int = Query(0, ge=0, le=3, description="Number of prior seasons to include (0=2026/27, 2=2024/25..2026/27)"),
    days_ahead: int = Query(14, ge=1, le=30),
    db: Session = Depends(get_db),
):
    from app.api.routes.matches import _DAILY_SLIPS_CACHE
    from app.services.cloud_sync import backfill_full_season_espn, backfill_recent_espn_and_odds

    season_start = f"{2026 - seasons_back}0701"
    res = (
        backfill_full_season_espn(db, season_start=season_start, days_ahead=days_ahead)
        if full_season
        else backfill_recent_espn_and_odds(db, days_back=7, days_ahead=days_ahead)
    )
    _DAILY_SLIPS_CACHE.clear()
    return {"status": "success", "result": res}


