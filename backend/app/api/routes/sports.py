"""Multi-sport catalog & Cricket intelligence routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.services.predictions.tournament_simulator import simulate_football_tournament
from app.services.sports import cricket, registry

router = APIRouter(prefix="/sports", tags=["sports"])


@router.get("", summary="List supported sports and roadmap")
def list_sports():
    return {"sports": registry.get_sports_catalog()}


@router.get("/cricket/tournaments", summary="List tracked international and domestic cricket tournaments")
def list_cricket_tournaments():
    return {"tournaments": registry.get_cricket_tournaments()}


@router.get("/cricket/matches", summary="Live, upcoming, and recent cricket matches across Tests, ODIs, and T20s")
def list_cricket_matches(
    scope: str = Query("all", description="all | international | domestic | major_domestic"),
    format: str = Query("all", description="all | TEST | ODI | T20"),
    status: str = Query("all", description="all | LIVE | SCHEDULED | FINISHED"),
    search: str = Query("", description="Filter by team, series, or format"),
    refresh: bool = Query(False, description="Force bypass short cache"),
):
    return cricket.query_cricket_matches(
        scope=scope,
        fmt=format,
        status=status,
        search=search,
        force_refresh=refresh,
    )


@router.get("/cricket/predictions", summary="Cricket live predictions, high-return slips, and verified outcomes")
def list_cricket_predictions(
    refresh: bool = Query(False, description="Force bypass short cache"),
):
    return cricket.get_cricket_predictions_and_slips(force_refresh=refresh)


@router.get("/football/futures", summary="Football tournament winner and Top-4 finish probabilities")
def football_tournament_futures(
    league_code: str = Query("EPL", description="League code e.g. EPL, LA_LIGA, UCL, SAUDI_PRO"),
    db: Session = Depends(get_db),
):
    return simulate_football_tournament(db, league_code=league_code)


@router.get("/cricket/futures", summary="Cricket tournament winner and Top-4 playoff probabilities")
def cricket_tournament_futures(
    tournament_id: str = Query("ipl", description="Tournament id e.g. ipl, bbl, icc_tests, icc_odi, icc_t20i"),
):
    return cricket.simulate_cricket_tournament_futures(tournament_id=tournament_id)


@router.get("/cricket/matches/{event_id}", summary="Cricket match quantitative intelligence detail")
def get_cricket_match(event_id: str):
    match = cricket.get_cricket_match_detail(event_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Cricket match not found")
    return match
