"""Real-time & On-Demand ESPN Match Summary Ingestion (Boxscore Stats + Key Events)."""
from __future__ import annotations

import json
import os
import ssl
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models.core import League, Match, MatchEvent, MatchStatistic, Team
from app.db.models.enums import MatchStatus
from app.services.match_progression import ESPN_LEAGUE_ENDPOINTS

_ESPN_STAT_MAP: Dict[str, str] = {
    "possessionPct": "possession",
    "totalShots": "shots_total",
    "shotsOnTarget": "shots_on_target",
    "wonCorners": "corners",
    "foulsCommitted": "fouls",
    "yellowCards": "yellow_cards",
    "redCards": "red_cards",
    "saves": "saves",
    "offsides": "offsides",
    "passPct": "pass_accuracy",
    "blockedShots": "blocked_shots",
    "interceptions": "interceptions",
}


def _fetch_espn_summary(league_slug: str, espn_event_id: str, timeout: float = 4.5) -> Optional[Dict[str, Any]]:
    url = (
        f"https://site.api.espn.com/apis/site/v2/sports/soccer/"
        f"{league_slug}/summary?event={espn_event_id}"
    )
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return json.loads(resp.read())
    except Exception:
        return None


def _parse_minute(ev: Dict[str, Any]) -> Optional[int]:
    clock = ev.get("clock") or {}
    val = clock.get("value")
    if isinstance(val, (int, float)) and val > 0:
        return max(1, min(130, int(round(val / 60.0)) if val > 150 else int(round(val))))
    disp = str(clock.get("displayValue") or "").replace("'", "").strip()
    if "+" in disp:
        parts = disp.split("+")
        try:
            return int(parts[0]) + int(parts[1])
        except ValueError:
            pass
    try:
        return int(float(disp))
    except ValueError:
        return None


def _persist_espn_summary(
    db: Session,
    match: Match,
    summary: Dict[str, Any],
    home_name: str,
    away_name: str,
) -> bool:
    if not summary:
        return False

    has_stats = db.query(MatchStatistic.id).filter_by(match_id=match.id).first() is not None
    has_events = db.query(MatchEvent.id).filter_by(match_id=match.id).first() is not None

    # Determine home/away team IDs from header competitors if available
    header_comps = (summary.get("header") or {}).get("competitions") or []
    espn_home_id: Optional[str] = None
    espn_away_id: Optional[str] = None
    if header_comps:
        for comp in header_comps[0].get("competitors") or []:
            ha = (comp.get("homeAway") or "").lower()
            tid = str((comp.get("team") or {}).get("id") or "")
            if ha == "home" and tid:
                espn_home_id = tid
            elif ha == "away" and tid:
                espn_away_id = tid

    changed = False

    # 1. Boxscore team statistics
    if not has_stats:
        teams_box = (summary.get("boxscore") or {}).get("teams") or []
        for idx, tbox in enumerate(teams_box[:2]):
            t_info = tbox.get("team") or {}
            tid = str(t_info.get("id") or "")
            ha = (tbox.get("homeAway") or "").lower()
            if ha in ("home", "away"):
                side = ha
            elif espn_home_id and tid == espn_home_id:
                side = "home"
            elif espn_away_id and tid == espn_away_id:
                side = "away"
            else:
                t_disp = (t_info.get("displayName") or "").lower()
                if away_name and away_name.lower() in t_disp:
                    side = "away"
                elif home_name and home_name.lower() in t_disp:
                    side = "home"
                else:
                    side = "home" if idx == 0 else "away"

            for st in tbox.get("statistics") or []:
                raw_name = st.get("name") or ""
                canon_name = _ESPN_STAT_MAP.get(raw_name)
                if not canon_name:
                    continue
                val = str(st.get("displayValue") or "").strip()
                if not val:
                    continue
                if canon_name == "pass_accuracy":
                    try:
                        num = float(val)
                        if 0 < num <= 1.0:
                            val = f"{round(num * 100, 1)}"
                    except ValueError:
                        pass
                exists = (
                    db.query(MatchStatistic.id)
                    .filter_by(match_id=match.id, team=side, stat_name=canon_name, period="full")
                    .first()
                )
                if not exists:
                    db.add(
                        MatchStatistic(
                            match_id=match.id,
                            team=side,
                            stat_name=canon_name,
                            stat_value=val,
                            period="full",
                            source="espn",
                            source_record_id=f"espn_{match.id}_{side}_{canon_name}",
                        )
                    )
                    changed = True

    # 2. Key events (goals, cards, substitutions)
    if not has_events:
        key_events = summary.get("keyEvents") or []
        for idx, ev in enumerate(key_events):
            ev_type_obj = ev.get("type") or {}
            ev_type_raw = (ev_type_obj.get("type") or ev_type_obj.get("text") or "").lower()
            if "goal" in ev_type_raw or ev.get("scoringPlay"):
                canon_type = "goal"
            elif "yellow" in ev_type_raw or "red" in ev_type_raw or "card" in ev_type_raw:
                canon_type = "card"
            elif "sub" in ev_type_raw:
                canon_type = "sub"
            else:
                continue

            minute = _parse_minute(ev)
            t_obj = ev.get("team") or {}
            tid = str(t_obj.get("id") or "")
            if espn_home_id and tid == espn_home_id:
                side = "home"
            elif espn_away_id and tid == espn_away_id:
                side = "away"
            else:
                side = ""

            participants = ev.get("participants") or []
            player = ""
            if participants and isinstance(participants[0], dict):
                player = (participants[0].get("athlete") or {}).get("displayName") or ""

            prov_ev_id = f"espn_{match.id}_{ev.get('id') or idx}_{idx}"
            exists_ev = (
                db.query(MatchEvent.id)
                .filter_by(provider="espn", provider_event_id=prov_ev_id)
                .first()
            )
            if not exists_ev:
                db.add(
                    MatchEvent(
                        match_id=match.id,
                        minute=minute,
                        event_type=canon_type,
                        detail=(ev.get("text") or ev_type_obj.get("text") or "")[:250],
                        team=side,
                        player_name=player[:120],
                        provider="espn",
                        provider_event_id=prov_ev_id,
                        source="espn",
                    )
                )
                changed = True

    return changed


_TEAM_BACKFILL_COOLDOWN: Dict[int, float] = {}
_MATCH_SYNC_COOLDOWN: Dict[int, float] = {}


def sync_espn_match_details_async(match_id: int, timeout: float = 4.5) -> None:
    """Trigger single-match ESPN summary sync in a daemon background thread with 5m cooldown."""
    import threading
    import time

    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    now = time.time()
    if now - _MATCH_SYNC_COOLDOWN.get(match_id, 0.0) < 300:
        return
    _MATCH_SYNC_COOLDOWN[match_id] = now

    def _bg():
        try:
            from app.db.session import get_session_local

            bg_db = get_session_local()()
            try:
                m = bg_db.get(Match, match_id)
                if m:
                    sync_espn_match_details(bg_db, m, timeout=timeout)
            finally:
                bg_db.close()
        except Exception:
            pass

    threading.Thread(target=_bg, daemon=True).start()


def backfill_recent_team_details_async(team_id: int, limit: int = 8) -> None:
    """Trigger club ESPN summary backfill in a daemon background thread with 5m cooldown."""
    import threading
    import time

    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    now = time.time()
    if now - _TEAM_BACKFILL_COOLDOWN.get(team_id, 0.0) < 300:
        return
    _TEAM_BACKFILL_COOLDOWN[team_id] = now

    def _bg():
        try:
            from app.db.session import get_session_local

            bg_db = get_session_local()()
            try:
                backfill_recent_team_details(bg_db, team_id, limit=limit)
            finally:
                bg_db.close()
        except Exception:
            pass

    threading.Thread(target=_bg, daemon=True).start()


def sync_espn_match_details(db: Session, match: Match, timeout: float = 4.5) -> bool:
    """Fetch & persist real ESPN boxscore stats and key events for a single match if missing."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return False
    pm_id = match.provider_match_id or ""
    if not pm_id.startswith("espn_"):
        return False
    has_stats = db.query(MatchStatistic.id).filter_by(match_id=match.id).first() is not None
    has_events = db.query(MatchEvent.id).filter_by(match_id=match.id).first() is not None
    if has_stats and has_events:
        return False

    lg = db.get(League, match.league_id) if match.league_id else None
    slug = ESPN_LEAGUE_ENDPOINTS.get(lg.code if lg else "", "")
    if not slug:
        return False

    espn_ev_id = pm_id.replace("espn_", "", 1)
    summary = _fetch_espn_summary(slug, espn_ev_id, timeout=timeout)
    if not summary:
        return False

    home = db.get(Team, match.home_team_id)
    away = db.get(Team, match.away_team_id)
    changed = _persist_espn_summary(
        db,
        match,
        summary,
        home.name if home else "",
        away.name if away else "",
    )
    if changed:
        try:
            db.commit()
        except Exception:
            db.rollback()
            return False
    return changed


def backfill_recent_team_details(db: Session, team_id: int, limit: int = 8) -> int:
    """Concurrently fetch missing ESPN stats/events for a club's recent finished matches."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return 0
    recent = (
        db.query(Match)
        .filter(
            Match.status == MatchStatus.FINISHED.value,
            Match.provider_match_id.like("espn_%"),
            or_(Match.home_team_id == team_id, Match.away_team_id == team_id),
        )
        .order_by(Match.kickoff_at.desc())
        .limit(limit)
        .all()
    )
    if not recent:
        return 0

    league_map = {lg.id: lg.code for lg in db.query(League).all()}
    jobs: List[Tuple[Match, str, str]] = []
    for m in recent:
        has_stats = db.query(MatchStatistic.id).filter_by(match_id=m.id).first() is not None
        has_events = db.query(MatchEvent.id).filter_by(match_id=m.id).first() is not None
        if has_stats and has_events:
            continue
        slug = ESPN_LEAGUE_ENDPOINTS.get(league_map.get(m.league_id, ""), "")
        if not slug:
            continue
        ev_id = (m.provider_match_id or "").replace("espn_", "", 1)
        if ev_id:
            jobs.append((m, slug, ev_id))

    if not jobs:
        return 0

    summaries: Dict[int, Dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(jobs))) as pool:
        futs = {
            pool.submit(_fetch_espn_summary, slug, ev_id, 4.0): m
            for m, slug, ev_id in jobs
        }
        for fut in as_completed(futs):
            m = futs[fut]
            try:
                res = fut.result()
                if res:
                    summaries[m.id] = res
            except Exception:
                pass

    if not summaries:
        return 0

    team_names = {t.id: t.name for t in db.query(Team).all()}
    updated = 0
    for m, _, _ in jobs:
        summ = summaries.get(m.id)
        if not summ:
            continue
        if _persist_espn_summary(
            db,
            m,
            summ,
            team_names.get(m.home_team_id, ""),
            team_names.get(m.away_team_id, ""),
        ):
            updated += 1

    if updated:
        try:
            db.commit()
        except Exception:
            db.rollback()
            return 0
    return updated


def backfill_recent_finished_matches(db: Session, limit: int = 25) -> int:
    """Concurrently fetch missing ESPN stats/events for the latest finished matches globally."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return 0
    recent = (
        db.query(Match)
        .filter(
            Match.status == MatchStatus.FINISHED.value,
            Match.provider_match_id.like("espn_%"),
        )
        .order_by(Match.kickoff_at.desc())
        .limit(limit)
        .all()
    )
    if not recent:
        return 0

    league_map = {lg.id: lg.code for lg in db.query(League).all()}
    jobs: List[Tuple[Match, str, str]] = []
    for m in recent:
        has_stats = db.query(MatchStatistic.id).filter_by(match_id=m.id).first() is not None
        has_events = db.query(MatchEvent.id).filter_by(match_id=m.id).first() is not None
        if has_stats and has_events:
            continue
        slug = ESPN_LEAGUE_ENDPOINTS.get(league_map.get(m.league_id, ""), "")
        if not slug:
            continue
        ev_id = (m.provider_match_id or "").replace("espn_", "", 1)
        if ev_id:
            jobs.append((m, slug, ev_id))

    if not jobs:
        return 0

    summaries: Dict[int, Dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(jobs))) as pool:
        futs = {
            pool.submit(_fetch_espn_summary, slug, ev_id, 4.0): m
            for m, slug, ev_id in jobs
        }
        for fut in as_completed(futs):
            m = futs[fut]
            try:
                res = fut.result()
                if res:
                    summaries[m.id] = res
            except Exception:
                pass

    if not summaries:
        return 0

    team_names = {t.id: t.name for t in db.query(Team).all()}
    updated = 0
    for m, _, _ in jobs:
        summ = summaries.get(m.id)
        if not summ:
            continue
        if _persist_espn_summary(
            db,
            m,
            summ,
            team_names.get(m.home_team_id, ""),
            team_names.get(m.away_team_id, ""),
        ):
            updated += 1

    if updated:
        try:
            db.commit()
        except Exception:
            db.rollback()
            return 0
    return updated
