"""Team Intelligence & Dossier API routes."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus
from app.services.features.team_dossier import compute_team_profile

router = APIRouter(prefix="/clubs", tags=["clubs"])

_CLUBS_LIST_CACHE: dict = {}
_CLUBS_CACHE_TTL = 60.0


@router.get("", summary="List clubs with rolling form, goal averages, and trend rates")
def list_teams(
    league: Optional[str] = Query(None, description="League code filter, e.g. EPL, LA_LIGA"),
    q: Optional[str] = Query(None, description="Search club name"),
    min_played: int = Query(1, ge=0),
    limit: int = Query(80, ge=1, le=400),
    db: Session = Depends(get_db),
):
    import os
    import time

    cache_key = (
        (league or "").strip().upper(),
        (q or "").strip().lower(),
        min_played,
        limit,
    )
    now_ts = time.time()
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        cached = _CLUBS_LIST_CACHE.get(cache_key)
        if cached and (now_ts - cached[0] < _CLUBS_CACHE_TTL):
            return cached[1]

    query = db.query(Team)
    if league:
        lg = db.query(League).filter(
            (League.code.ilike(league.strip())) | (League.name.ilike(f"%{league.strip()}%"))
        ).first()
        if lg:
            # Include both primary-league teams and clubs playing in this competition (e.g. UCL clubs in EPL)
            match_team_ids = {
                tid
                for m in db.query(Match.home_team_id, Match.away_team_id).filter(Match.league_id == lg.id).all()
                for tid in (m[0], m[1])
                if tid
            }
            if match_team_ids:
                query = query.filter((Team.league_id == lg.id) | (Team.id.in_(list(match_team_ids))))
            else:
                query = query.filter(Team.league_id == lg.id)
    if q:
        query = query.filter(Team.name.ilike(f"%{q.strip()}%"))

    teams = query.order_by(Team.name.asc()).all()
    items = []
    for t in teams:
        prof = compute_team_profile(db, t.id, max_recent=15)
        summ = prof.get("summary") or {}
        if (summ.get("played") or 0) < min_played:
            continue
        items.append({
            **prof["team"],
            "played": summ["played"],
            "wins": summ["wins"],
            "draws": summ["draws"],
            "losses": summ["losses"],
            "ppg": summ["ppg"],
            "avg_scored": summ["avg_scored"],
            "avg_conceded": summ["avg_conceded"],
            "form": summ["form"],
            "over_2_5_pct": prof["probabilities_and_trends"]["over_2_5_pct"],
            "btts_pct": prof["probabilities_and_trends"]["btts_pct"],
            "clean_sheet_pct": prof["probabilities_and_trends"]["clean_sheet_pct"],
            "avg_corners_for": prof["situational_stats"]["avg_corners_for"],
            "avg_yellow_cards": prof["situational_stats"]["avg_yellow_cards"],
            "next_match": prof["upcoming_matches"][0] if prof["upcoming_matches"] else None,
        })

    items.sort(key=lambda x: (x["ppg"], x["played"]), reverse=True)
    total_matching = len(items)
    payload = {"data": items[:limit], "total": total_matching}
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        _CLUBS_LIST_CACHE[cache_key] = (now_ts, payload)
    return payload


@router.get("/h2h", summary="Cross-competition Head-to-Head & match history across all leagues and cups")
def get_clubs_h2h(
    home_team_id: int = Query(..., ge=1),
    away_team_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
):
    from app.services.club_history import get_head_to_head_history

    data = get_head_to_head_history(db, home_team_id, away_team_id)
    if not data:
        raise HTTPException(404, "one or both teams not found")
    return data


_POWER_RANKINGS_CACHE: dict = {}
_POWER_RANKINGS_TTL = 120.0


@router.get("/power-rankings", summary="Global & Continental Club Power Rankings (Europe, Asia, Americas)")
def get_clubs_power_rankings(
    region: str = Query("all", description="all | europe | asia | americas"),
    league: Optional[str] = Query(None, description="Optional league code filter"),
    q: Optional[str] = Query(None, description="Search club or league name"),
    min_played: int = Query(3, ge=1, le=30),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    import os
    import time
    from app.services.predictions.power_rankings import compute_global_power_rankings

    key = ((region or "all").lower(), (league or "").upper(), (q or "").lower(), min_played, limit)
    now_ts = time.time()
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        cached = _POWER_RANKINGS_CACHE.get(key)
        if cached and (now_ts - cached[0] < _POWER_RANKINGS_TTL):
            return cached[1]

    res = compute_global_power_rankings(
        db=db,
        region=region,
        league=league,
        q=q,
        min_played=min_played,
        limit=limit,
    )
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        _POWER_RANKINGS_CACHE[key] = (now_ts, res)
    return res


@router.get("/{team_id}/all-competitions-history", summary="Full club match history across leagues, domestic cups & Europe")
def get_club_all_competitions(
    team_id: int,
    competition: Optional[str] = Query(None),
    group: Optional[str] = Query(None, description="ALL | LEAGUE | CUP | CONTINENTAL | FRIENDLY"),
    db: Session = Depends(get_db),
):
    from app.services.club_history import get_team_all_competitions_history

    if not db.get(Team, team_id):
        raise HTTPException(404, "team not found")
    return get_team_all_competitions_history(db, team_id, competition=competition, group=group)


@router.get("/{team_id}/profile", summary="Full team-wise tactical dossier & game-by-game patterns")
def get_team_profile(
    team_id: int,
    max_recent: int = Query(15, ge=3, le=30),
    db: Session = Depends(get_db),
):
    if not db.get(Team, team_id):
        raise HTTPException(404, "team not found")
    from app.services.espn_match_details import backfill_recent_team_details_async

    backfill_recent_team_details_async(team_id, limit=min(max_recent, 8))
    return compute_team_profile(db, team_id, max_recent=max_recent)


@router.get("/{team_id}/weakness-profile", summary="Rolling tactical weakness, scenario splits & improvement plan")
def get_team_weakness_profile(
    team_id: int,
    limit: int = Query(10, ge=3, le=25),
    db: Session = Depends(get_db),
):
    from app.services.tactical_diagnostics import analyze_team_weaknesses

    res = analyze_team_weaknesses(db, team_id, limit=limit)
    if res is None:
        raise HTTPException(404, "team not found")
    return res
