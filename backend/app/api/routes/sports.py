"""Multi-sport catalog & Cricket intelligence routes."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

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


@router.get("/cricket/matches/{event_id}", summary="Cricket match quantitative intelligence detail")
def get_cricket_match(event_id: str):
    match = cricket.get_cricket_match_detail(event_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Cricket match not found")
    return match
