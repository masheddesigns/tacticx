"""Multi-sport catalog & Cricket intelligence routes."""
from __future__ import annotations

import ipaddress
import re
import socket
from typing import Dict, Optional, Tuple
from urllib.parse import urlparse, urlunsplit
import urllib.request

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.services.predictions.tournament_simulator import get_football_match_context, simulate_football_tournament
from app.services.sports import basketball, cricket, registry, tennis
from app.services.sports.multisport_ledger import get_multisport_ledger

router = APIRouter(prefix="/sports", tags=["sports"])


@router.get("", summary="List supported sports and roadmap")
def list_sports():
    return {"sports": registry.get_sports_catalog()}


@router.get("/engines/status", summary="Unified Football & Cricket prediction engine status")
def unified_engines_status():
    return {
        "football": {
            "engine": "Unified Football Ensemble v2",
            "components": [
                "Dixon-Coles Low-Score Correlation (tau)",
                "Exponential Time-Decay Elo & Form",
                "Bayesian Shrinkage for Thin Histories",
                "Shin (1991) Bookmaker Margin Stripping",
                "400-Iteration Season Monte Carlo Simulator",
                "MiroFish Qualitative Scenario Stress-Testing",
            ],
        },
        "cricket": {
            "engine": "Unified Cricket ML & DLS Resource Engine v2",
            "components": [
                "DLS Remaining Batting Resource Curve",
                "Live Chase RRR & Wickets-in-Hand Logit Model",
                "Venue Pitch & Par-Score Adjustment",
                "Persisted Historical Form Elo",
                "400-Iteration Tournament & Top-4 Playoff Simulator",
            ],
        },
    }


@router.get("/cricket/tournaments", summary="List tracked international and domestic cricket tournaments")
def list_cricket_tournaments():
    return {"tournaments": registry.get_cricket_tournaments()}


@router.get("/cricket/rankings", summary="Live Cricket Power Rankings from ICC priors and persisted form")
def list_cricket_rankings(limit: int = Query(30, ge=5, le=100)):
    return {"rankings": cricket.get_cricket_rankings(limit=limit)}


@router.post("/cricket/backfill", summary="Backfill recent Cricket match history from ESPN")
def backfill_cricket(days_back: int = Query(21, ge=1, le=45)):
    recorded = cricket.backfill_cricket_history(days_back=days_back)
    cricket._CACHE["ts"] = 0.0
    return {"status": "ok", "recorded_matches": recorded}


@router.get("/cricket/matches", summary="Live, upcoming, and recent cricket matches across Tests, ODIs, and T20s")
def list_cricket_matches(
    scope: str = Query("all", description="all | international | domestic | major_domestic"),
    format: str = Query("all", description="all | TEST | ODI | T20"),
    status: str = Query("all", description="all | LIVE | SCHEDULED | FINISHED"),
    search: str = Query("", description="Filter by team, series, or format"),
    date: Optional[str] = Query(None, description="Optional YYYY-MM-DD date filter"),
    refresh: bool = Query(False, description="Force bypass short cache"),
):
    return cricket.query_cricket_matches(
        scope=scope,
        fmt=format,
        status=status,
        search=search,
        date_str=date,
        force_refresh=refresh,
    )


@router.get("/cricket/predictions", summary="Cricket live predictions, high-return slips, and verified outcomes")
def list_cricket_predictions(
    date: Optional[str] = Query(None, description="Optional YYYY-MM-DD date filter"),
    refresh: bool = Query(False, description="Force bypass short cache"),
):
    return cricket.get_cricket_predictions_and_slips(date_str=date, force_refresh=refresh)


@router.get("/football/futures", summary="Football tournament winner and Top-4 finish probabilities")
def football_tournament_futures(
    league_code: str = Query("EPL", description="League code e.g. EPL, LA_LIGA, UCL, SAUDI_PRO"),
    db: Session = Depends(get_db),
):
    return simulate_football_tournament(db, league_code=league_code)


@router.get("/football/matches/{match_id}/context", summary="Football league table, home/away splits, and recent history for a match")
def football_match_context(match_id: int, db: Session = Depends(get_db)):
    ctx = get_football_match_context(db, match_id=match_id)
    if ctx is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return ctx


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


@router.get("/basketball/tournaments", summary="Curated Basketball leagues (NBA, EuroLeague, FIBA, NCAA, WNBA)")
def list_basketball_tournaments():
    return {"tournaments": registry.get_basketball_tournaments()}


@router.get("/basketball/matches", summary="Live & scheduled Basketball fixtures with Elo + Four Factors predictions")
def list_basketball_matches(
    league: Optional[str] = Query("all", description="nba | euroleague | fiba | ncaa_m | wnba | all"),
    status: Optional[str] = Query("all", description="LIVE | UPCOMING | FINISHED | all"),
    date: Optional[str] = Query(None, description="Optional YYYY-MM-DD date filter"),
    tz: Optional[str] = Query("IST", description="Timezone: IST | UTC"),
    scope: Optional[str] = Query("day", description="day | month"),
    month: Optional[str] = Query(None, description="YYYY-MM e.g. 2026-12 when scope=month"),
):
    return basketball.fetch_basketball_matches(league=league, status=status, date=date, tz=tz, scope=scope, month=month)


@router.get("/basketball/matches/{event_id}", summary="Basketball match quantitative detail, Four Factors & Parimatch micro-markets")
def get_basketball_match(event_id: str):
    match = basketball.get_basketball_match_detail(event_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Basketball match not found")
    return match


@router.get("/basketball/standings", summary="Basketball league standings")
def get_basketball_standings(
    league: str = Query("nba", description="espn slug e.g. nba, wnba, mens-college-basketball, euroleague"),
):
    return {"league": league, "standings": basketball.get_basketball_standings(league_slug=league)}


@router.get("/tennis/tournaments", summary="Curated Tennis tours (ATP, WTA)")
def list_tennis_tournaments():
    return {"tournaments": registry.get_tennis_tournaments()}


@router.get("/tennis/matches", summary="Live & scheduled Tennis matches with Surface Elo & Hold/Break predictions")
def list_tennis_matches(
    tour: Optional[str] = Query("all", description="atp | wta | all"),
    status: Optional[str] = Query("all", description="LIVE | UPCOMING | FINISHED | all"),
    date: Optional[str] = Query(None, description="Optional YYYY-MM-DD date filter"),
    tz: Optional[str] = Query("IST", description="Timezone: IST | UTC"),
):
    return tennis.fetch_tennis_matches(tour=tour, status=status, date=date, tz=tz)


@router.get("/tennis/matches/{event_id}", summary="Tennis match quantitative detail & Parimatch markets")
def get_tennis_match(event_id: str):
    match = tennis.get_tennis_match_detail(event_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Tennis match not found")
    return match


@router.get("/ledger", summary="Recorded Cricket, Basketball & Tennis matches and prediction settlement ledger")
def get_sports_ledger(
    sport: str = Query("all", description="all | cricket | basketball | tennis"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return get_multisport_ledger(db, sport=sport, limit=limit)


_LOGO_PROXY_CACHE: Dict[str, Tuple[bytes, str]] = {}
_ALLOWED_LOGO_HOSTS = (
    "espncdn.com",
    "crests.football-data.org",
    "media.api-sports.io",
    "upload.wikimedia.org",
    "cdn.sportmonks.com",
    "images.fotmob.com",
)


_HOSTNAME_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$")


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise HTTPException(status_code=400, detail="Redirects are not permitted")


_SAFE_OPENER = urllib.request.build_opener(_NoRedirectHandler())


def _build_safe_logo_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    host = (parsed.hostname or "").lower()
    if (
        parsed.scheme != "https"
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port not in (None, 443)
        or not _HOSTNAME_RE.match(host)
        or not any(host == h or host.endswith(f".{h}") for h in _ALLOWED_LOGO_HOSTS)
    ):
        raise HTTPException(status_code=400, detail="Logo host not allowlisted")

    path = parsed.path or "/"
    if not path.startswith("/") or ".." in path.split("/") or any(ord(c) < 32 for c in path):
        raise HTTPException(status_code=400, detail="Invalid logo path")

    try:
        addr_info = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise HTTPException(status_code=502, detail="Failed to resolve logo host")

    for entry in addr_info:
        ip_str = entry[4][0]
        ip_obj = ipaddress.ip_address(ip_str)
        if not ip_obj.is_global:
            raise HTTPException(status_code=400, detail="Logo host resolves to non-public address")

    return urlunsplit(("https", host, path, parsed.query, ""))


@router.get("/logo-proxy", summary="Same-origin image proxy for team/league logos in slip PNG export")
def proxy_sports_logo(url: str = Query(..., description="HTTPS logo URL from an allowlisted sports CDN")):
    safe_url = _build_safe_logo_url(url)

    cached = _LOGO_PROXY_CACHE.get(safe_url)
    if cached:
        body, ctype = cached
        return Response(content=body, media_type=ctype, headers={"Cache-Control": "public, max-age=86400"})

    try:
        req = urllib.request.Request(safe_url, headers={"User-Agent": "TacticX-LogoProxy/1.0"})
        with _SAFE_OPENER.open(req, timeout=4.0) as resp:
            if resp.status != 200:
                raise HTTPException(status_code=404, detail="Logo not found")
            body = resp.read()
            ctype = resp.headers.get("Content-Type", "image/png").split(";")[0].strip()
            if not ctype.startswith("image/"):
                raise HTTPException(status_code=400, detail="Invalid content type")
            if len(_LOGO_PROXY_CACHE) < 500:
                _LOGO_PROXY_CACHE[safe_url] = (body, ctype)
            return Response(content=body, media_type=ctype, headers={"Cache-Control": "public, max-age=86400"})
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="Failed to fetch logo")
