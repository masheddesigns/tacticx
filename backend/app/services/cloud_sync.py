"""Portable Season Snapshot Restore & Live ESPN + DraftKings Odds Backfill.

Ensures any fresh or cloud database (e.g. Render Postgres/SQLite) automatically
rebuilds the full multi-league match history, DraftKings odds snapshots, match
statistics, goalscorer events, and lineups matching localhost accuracy, and stays
continuously updated via ESPN scoreboards and summaries.
"""
from __future__ import annotations

import concurrent.futures
import gzip
import hashlib
import json
import logging
import os
import re
import ssl
import subprocess
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.db.models.core import League, Lineup, Match, MatchEvent, MatchStatistic, Team
from app.db.models.enums import MatchStatus
from app.db.models.odds import Bookmaker, Market, OddsSelection, OddsSnapshot
from app.services.features.prophitbet import _as_utc
from app.services.match_progression import ESPN_LEAGUE_ENDPOINTS, _teams_match, ensure_tracked_leagues

logger = logging.getLogger(__name__)

_DEFAULT_SNAPSHOT_NAMES = (
    "season_snapshot.json.gz",
    os.path.join("scripts", "season_snapshot.json.gz"),
    os.path.join("backend", "scripts", "season_snapshot.json.gz"),
    os.path.join("/app", "scripts", "season_snapshot.json.gz"),
)


def find_snapshot_path(explicit: Optional[str] = None) -> Optional[str]:
    if explicit and os.path.exists(explicit):
        return explicit
    here = Path(__file__).resolve()
    candidates = [
        str(here.parents[2] / "scripts" / "season_snapshot.json.gz"),
        *_DEFAULT_SNAPSHOT_NAMES,
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    return None


def _iso(dt: Optional[datetime]) -> Optional[str]:
    if not dt:
        return None
    u = _as_utc(dt)
    return u.isoformat() if u else None


def _parse_iso(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    try:
        dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def export_season_snapshot(db: Session, output_path: str) -> Dict[str, Any]:
    """Export authoritative local DB dataset into a compressed portable JSON.gz file."""
    leagues = db.query(League).all()
    teams = db.query(Team).all()
    matches = db.query(Match).all()

    lg_by_id = {l.id: l for l in leagues}
    tm_by_id = {t.id: t for t in teams}
    m_by_id = {m.id: m for m in matches}

    match_natural_key: Dict[int, str] = {}
    for m in matches:
        key = f"{m.provider}:{m.provider_match_id}" if (m.provider and m.provider_match_id) else f"id:{m.id}"
        match_natural_key[m.id] = key

    snaps = db.query(OddsSnapshot).all()
    sels = db.query(OddsSelection).all()
    sels_by_snap: Dict[int, List[OddsSelection]] = {}
    for s in sels:
        sels_by_snap.setdefault(s.snapshot_id, []).append(s)

    stats = db.query(MatchStatistic).all()
    events = db.query(MatchEvent).filter(MatchEvent.event_type.in_(["goal", "red_card", "yellow_card"])).all()
    lineups = db.query(Lineup).filter(Lineup.is_starting == 1).all()

    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "leagues": [
            {
                "code": l.code,
                "name": l.name,
                "country": l.country or "",
                "provider": l.provider or "",
                "provider_league_id": l.provider_league_id or "",
                "season": l.season or "2026",
            }
            for l in leagues
        ],
        "teams": [
            {
                "league_code": lg_by_id[t.league_id].code if t.league_id in lg_by_id else "",
                "name": t.name,
                "short_name": t.short_name or "",
                "country": t.country or "",
                "provider": t.provider or "",
                "provider_team_id": t.provider_team_id or "",
                "logo_url": t.logo_url or "",
            }
            for t in teams
        ],
        "matches": [
            {
                "nkey": match_natural_key[m.id],
                "league_code": lg_by_id[m.league_id].code if m.league_id in lg_by_id else "",
                "home_name": tm_by_id[m.home_team_id].name if m.home_team_id in tm_by_id else "",
                "home_provider": tm_by_id[m.home_team_id].provider if m.home_team_id in tm_by_id else "",
                "home_pid": tm_by_id[m.home_team_id].provider_team_id if m.home_team_id in tm_by_id else "",
                "away_name": tm_by_id[m.away_team_id].name if m.away_team_id in tm_by_id else "",
                "away_provider": tm_by_id[m.away_team_id].provider if m.away_team_id in tm_by_id else "",
                "away_pid": tm_by_id[m.away_team_id].provider_team_id if m.away_team_id in tm_by_id else "",
                "kickoff_at": _iso(m.kickoff_at),
                "status": m.status,
                "minute": m.minute,
                "home_score": m.home_score,
                "away_score": m.away_score,
                "provider": m.provider or "",
                "provider_match_id": m.provider_match_id or "",
            }
            for m in matches
            if m.home_team_id in tm_by_id and m.away_team_id in tm_by_id
        ],
        "odds": [
            {
                "match_nkey": match_natural_key[sn.match_id],
                "market_type": sn.market_type,
                "timestamp": _iso(sn.timestamp),
                "source": sn.source or "DraftKings",
                "is_live": bool(sn.is_live),
                "source_event_id": sn.source_event_id or "",
                "selections": [
                    {
                        "selection": sel.selection,
                        "odds": sel.odds,
                        "point": sel.point,
                        "dedup_hash": sel.dedup_hash,
                    }
                    for sel in sels_by_snap.get(sn.id, [])
                ],
            }
            for sn in snaps
            if sn.match_id in match_natural_key and sels_by_snap.get(sn.id)
        ],
        "stats": [
            {
                "match_nkey": match_natural_key[st.match_id],
                "team": st.team,
                "stat_name": st.stat_name,
                "stat_value": st.stat_value,
                "period": st.period,
                "source": st.source or "espn",
            }
            for st in stats
            if st.match_id in match_natural_key
        ],
        "events": [
            {
                "match_nkey": match_natural_key[ev.match_id],
                "minute": ev.minute,
                "minute_added": ev.minute_added,
                "event_type": ev.event_type,
                "detail": ev.detail or "",
                "team": ev.team or "",
                "player_name": ev.player_name or "",
                "assist_player": ev.assist_player or "",
                "provider": ev.provider or "",
                "provider_event_id": ev.provider_event_id or "",
                "source": ev.source or "espn",
            }
            for ev in events
            if ev.match_id in match_natural_key and ev.provider and ev.provider_event_id
        ],
        "lineups": [
            {
                "match_nkey": match_natural_key[lu.match_id],
                "team": lu.team or "",
                "player_name": lu.player_name,
                "position": lu.position or "",
                "is_starting": int(lu.is_starting or 0),
                "formation": lu.formation or "",
                "source": lu.source or "espn",
            }
            for lu in lineups
            if lu.match_id in match_natural_key
        ],
    }

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    with gzip.open(output_path, "wb", compresslevel=6) as f:
        f.write(raw)

    return {
        "path": output_path,
        "bytes_gz": os.path.getsize(output_path),
        "leagues": len(payload["leagues"]),
        "teams": len(payload["teams"]),
        "matches": len(payload["matches"]),
        "odds_snapshots": len(payload["odds"]),
        "stats": len(payload["stats"]),
        "events": len(payload["events"]),
        "lineups": len(payload["lineups"]),
    }


def _needs_snapshot_restore(db: Session, snapshot_path: Optional[str] = None) -> bool:
    fin_cnt = db.query(Match).filter(Match.status == MatchStatus.FINISHED.value).count()
    total_odds_cnt = db.query(OddsSnapshot).count()
    now_utc = datetime.now(timezone.utc)
    up_ids = [
        r[0]
        for r in db.query(Match.id)
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value]))
        .filter(Match.kickoff_at >= now_utc - timedelta(hours=2))
        .all()
    ]
    up_odds_cnt = (
        db.query(OddsSnapshot.match_id)
        .filter(OddsSnapshot.match_id.in_(up_ids))
        .distinct()
        .count()
        if up_ids
        else 0
    )
    if fin_cnt < 180 or total_odds_cnt < 50 or (len(up_ids) >= 5 and up_odds_cnt < 5):
        return True

    # Also detect when newly added competitions or a major full-season snapshot expansion are missing from DB
    path = find_snapshot_path(snapshot_path)
    if not path:
        return False
    try:
        league_rows = db.query(League.id, League.code).all()
        counts_by_code: Dict[str, int] = {code: 0 for _lid, code in league_rows}
        id_to_code = {lid: code for lid, code in league_rows}
        for (lid,) in db.query(Match.league_id).all():
            c = id_to_code.get(lid)
            if c:
                counts_by_code[c] = counts_by_code.get(c, 0) + 1

        with gzip.open(path, "rb") as f:
            snap_meta = json.loads(f.read().decode("utf-8"))
        snap_matches = snap_meta.get("matches", [])
        snap_fin = sum(1 for m in snap_matches if m.get("status") == MatchStatus.FINISHED.value)
        if snap_fin > 0 and fin_cnt < int(snap_fin * 0.75):
            return True
        snap_codes = {m.get("league_code") for m in snap_matches if m.get("league_code")}
        if any(counts_by_code.get(c, 0) == 0 for c in snap_codes):
            return True
    except Exception:
        return False
    return False


def restore_season_snapshot_if_sparse(
    db: Session,
    snapshot_path: Optional[str] = None,
    force: bool = False,
) -> Dict[str, Any]:
    """Idempotently hydrate any sparse or partial DB from portable season_snapshot.json.gz."""
    if not force and not _needs_snapshot_restore(db, snapshot_path=snapshot_path):
        return {"skipped": True, "reason": "database_already_populated"}

    path = find_snapshot_path(snapshot_path)
    if not path:
        return {"skipped": True, "reason": "snapshot_not_found"}

    with gzip.open(path, "rb") as f:
        data = json.loads(f.read().decode("utf-8"))

    # 1. Leagues
    lg_id_by_code: Dict[str, int] = {r[1]: r[0] for r in db.query(League.id, League.code).all()}
    added_lg = 0
    for item in data.get("leagues", []):
        code = item["code"]
        if code not in lg_id_by_code:
            lg = League(
                code=code,
                name=item["name"],
                country=item.get("country") or "",
                provider=item.get("provider") or "curated",
                provider_league_id=item.get("provider_league_id") or f"lg_{code}",
                season=item.get("season") or "2026",
            )
            db.add(lg)
            db.flush()
            lg_id_by_code[code] = lg.id
            added_lg += 1

    # 2. Teams (index by (provider, pid) AND normalized name without touching created_at)
    existing_teams = db.query(
        Team.id, Team.league_id, Team.name, Team.provider, Team.provider_team_id, Team.logo_url
    ).all()
    team_id_by_prov: Dict[Tuple[str, str], int] = {}
    team_id_by_name_lg: Dict[Tuple[Optional[int], str], int] = {}
    team_id_by_name: Dict[str, int] = {}
    for tid, tlg, tname, tprov, tpid, _tlogo in existing_teams:
        if tprov and tpid:
            team_id_by_prov[(tprov, tpid)] = tid
        nl = (tname or "").strip().lower()
        team_id_by_name_lg[(tlg, nl)] = tid
        team_id_by_name[nl] = tid

    added_tm = 0
    for item in data.get("teams", []):
        prov = item.get("provider") or ""
        pid = item.get("provider_team_id") or ""
        nm = (item.get("name") or "").strip()
        nm_low = nm.lower()
        lg_id = lg_id_by_code.get(item.get("league_code") or "")

        found_id = team_id_by_prov.get((prov, pid)) if (prov and pid) else None
        if not found_id:
            found_id = team_id_by_name_lg.get((lg_id, nm_low)) or team_id_by_name.get(nm_low)

        if found_id:
            if item.get("logo_url"):
                db.query(Team).filter(Team.id == found_id, Team.logo_url.is_(None)).update({"logo_url": item["logo_url"]})
            continue

        safe_pid = pid if pid else hashlib.md5(f"{lg_id}:{nm_low}".encode()).hexdigest()[:24]
        safe_prov = prov or "snapshot"
        if (safe_prov, safe_pid) in team_id_by_prov:
            continue
        t = Team(
            league_id=lg_id,
            name=nm,
            short_name=item.get("short_name") or nm[:16],
            country=item.get("country") or "",
            provider=safe_prov,
            provider_team_id=safe_pid,
            logo_url=item.get("logo_url") or None,
        )
        db.add(t)
        db.flush()
        team_id_by_prov[(safe_prov, safe_pid)] = t.id
        team_id_by_name_lg[(lg_id, nm_low)] = t.id
        team_id_by_name.setdefault(nm_low, t.id)
        added_tm += 1

    # Helper to resolve team_id for a match
    def _resolve_team_id(name: str, prov: str, pid: str, lg_id: Optional[int]) -> Optional[int]:
        if prov and pid and (prov, pid) in team_id_by_prov:
            return team_id_by_prov[(prov, pid)]
        nl = (name or "").strip().lower()
        if (lg_id, nl) in team_id_by_name_lg:
            return team_id_by_name_lg[(lg_id, nl)]
        if nl in team_id_by_name:
            return team_id_by_name[nl]
        for cand_nm, cand_id in team_id_by_name.items():
            if _teams_match(cand_nm, name):
                return cand_id
        return None

    # 3. Matches
    existing_matches = db.query(
        Match.id, Match.home_team_id, Match.away_team_id, Match.kickoff_at, Match.status, Match.provider, Match.provider_match_id
    ).all()
    match_id_by_prov: Dict[Tuple[str, str], Tuple[int, str]] = {}
    match_id_by_teams_day: Dict[Tuple[Optional[int], Optional[int], str], Tuple[int, str]] = {}
    for mid, hid, aid, ko_dt, mst, mprov, mpid in existing_matches:
        if mprov and mpid:
            match_id_by_prov[(mprov, mpid)] = (mid, mst)
        day_k = _as_utc(ko_dt).strftime("%Y-%m-%d") if ko_dt else ""
        match_id_by_teams_day[(hid, aid, day_k)] = (mid, mst)

    nkey_to_match_id: Dict[str, int] = {}
    added_m = 0
    for item in data.get("matches", []):
        lg_id = lg_id_by_code.get(item.get("league_code") or "")
        ht_id = _resolve_team_id(item["home_name"], item.get("home_provider", ""), item.get("home_pid", ""), lg_id)
        at_id = _resolve_team_id(item["away_name"], item.get("away_provider", ""), item.get("away_pid", ""), lg_id)
        if not ht_id or not at_id:
            continue

        ko = _parse_iso(item.get("kickoff_at"))
        day_k = ko.strftime("%Y-%m-%d") if ko else ""
        m_prov = item.get("provider") or ""
        m_pid = item.get("provider_match_id") or ""

        ex = match_id_by_prov.get((m_prov, m_pid)) if (m_prov and m_pid) else None
        if not ex:
            ex = match_id_by_teams_day.get((ht_id, at_id, day_k))

        if ex:
            ex_id, ex_st = ex
            if item.get("status") == MatchStatus.FINISHED.value and ex_st != MatchStatus.FINISHED.value:
                db.query(Match).filter(Match.id == ex_id).update({
                    "status": MatchStatus.FINISHED.value,
                    "home_score": item.get("home_score"),
                    "away_score": item.get("away_score"),
                    "minute": item.get("minute"),
                })
            nkey_to_match_id[item["nkey"]] = ex_id
            continue

        safe_prov = m_prov or "snapshot"
        safe_pid = m_pid or hashlib.md5(item["nkey"].encode()).hexdigest()[:32]
        if (safe_prov, safe_pid) in match_id_by_prov:
            nkey_to_match_id[item["nkey"]] = match_id_by_prov[(safe_prov, safe_pid)][0]
            continue

        new_m = Match(
            league_id=lg_id,
            home_team_id=ht_id,
            away_team_id=at_id,
            kickoff_at=ko,
            status=item.get("status") or MatchStatus.SCHEDULED.value,
            minute=item.get("minute"),
            home_score=item.get("home_score"),
            away_score=item.get("away_score"),
            provider=safe_prov,
            provider_match_id=safe_pid,
        )
        db.add(new_m)
        db.flush()
        match_id_by_prov[(safe_prov, safe_pid)] = (new_m.id, new_m.status)
        match_id_by_teams_day[(ht_id, at_id, day_k)] = (new_m.id, new_m.status)
        nkey_to_match_id[item["nkey"]] = new_m.id
        added_m += 1

    # 4. Bookmaker & Markets + Odds
    bk_row = db.query(Bookmaker.id).filter_by(provider="espn", provider_bookmaker_id="draftkings").first()
    if not bk_row:
        bk = Bookmaker(name="DraftKings (ESPN)", provider="espn", provider_bookmaker_id="draftkings")
        db.add(bk)
        db.flush()
        bk_id = bk.id
    else:
        bk_id = bk_row[0]

    existing_hashes = {r[0] for r in db.query(OddsSelection.dedup_hash).all()}
    added_odds = 0
    for sn_item in data.get("odds", []):
        m_id = nkey_to_match_id.get(sn_item["match_nkey"])
        if not m_id:
            continue
        pending_sels = [s for s in sn_item.get("selections", []) if s.get("dedup_hash") not in existing_hashes]
        if not pending_sels:
            continue
        snap = OddsSnapshot(
            match_id=m_id,
            bookmaker_id=bk_id,
            market_type=sn_item.get("market_type") or "h2h",
            timestamp=_parse_iso(sn_item.get("timestamp")) or datetime.now(timezone.utc),
            source=sn_item.get("source") or "espn_draftkings",
            is_live=bool(sn_item.get("is_live")),
            source_event_id=sn_item.get("source_event_id") or None,
        )
        db.add(snap)
        db.flush()
        for sel in pending_sels:
            dh = sel["dedup_hash"]
            if dh in existing_hashes:
                continue
            existing_hashes.add(dh)
            db.add(
                OddsSelection(
                    snapshot_id=snap.id,
                    selection=sel["selection"],
                    odds=float(sel["odds"]),
                    point=sel.get("point"),
                    dedup_hash=dh,
                )
            )
            added_odds += 1

    # 5. Match Statistics
    existing_stat_keys = {
        (r[0], r[1], r[2], r[3])
        for r in db.query(MatchStatistic.match_id, MatchStatistic.team, MatchStatistic.stat_name, MatchStatistic.period).all()
    }
    added_stats = 0
    for st in data.get("stats", []):
        m_id = nkey_to_match_id.get(st["match_nkey"])
        if not m_id:
            continue
        sk = (m_id, st["team"], st["stat_name"], st["period"])
        if sk in existing_stat_keys:
            continue
        existing_stat_keys.add(sk)
        db.add(
            MatchStatistic(
                match_id=m_id,
                team=st["team"],
                stat_name=st["stat_name"],
                stat_value=str(st["stat_value"]),
                period=st["period"],
                source=st.get("source") or "espn",
            )
        )
        added_stats += 1

    # 6. Match Events (goals / cards)
    existing_ev_keys = {(r[0], r[1]) for r in db.query(MatchEvent.provider, MatchEvent.provider_event_id).all()}
    added_events = 0
    for ev in data.get("events", []):
        m_id = nkey_to_match_id.get(ev["match_nkey"])
        if not m_id:
            continue
        ek = (ev["provider"], ev["provider_event_id"])
        if ek in existing_ev_keys:
            continue
        existing_ev_keys.add(ek)
        db.add(
            MatchEvent(
                match_id=m_id,
                minute=ev.get("minute"),
                minute_added=ev.get("minute_added"),
                event_type=ev["event_type"],
                detail=ev.get("detail") or "",
                team=ev.get("team") or "",
                player_name=ev.get("player_name") or "",
                assist_player=ev.get("assist_player") or "",
                provider=ev["provider"],
                provider_event_id=ev["provider_event_id"],
                source=ev.get("source") or "espn",
            )
        )
        added_events += 1

    # 7. Lineups (starters)
    existing_lu_keys = {(r[0], r[1], r[2]) for r in db.query(Lineup.match_id, Lineup.team, Lineup.player_name).all()}
    added_lu = 0
    for lu in data.get("lineups", []):
        m_id = nkey_to_match_id.get(lu["match_nkey"])
        if not m_id:
            continue
        lk = (m_id, lu["team"], lu["player_name"])
        if lk in existing_lu_keys:
            continue
        existing_lu_keys.add(lk)
        db.add(
            Lineup(
                match_id=m_id,
                team=lu["team"],
                player_name=lu["player_name"],
                position=lu.get("position") or "",
                is_starting=int(lu.get("is_starting") or 1),
                formation=lu.get("formation") or "",
                source=lu.get("source") or "espn",
            )
        )
        added_lu += 1

    db.commit()
    res = {
        "skipped": False,
        "leagues_added": added_lg,
        "teams_added": added_tm,
        "matches_added": added_m,
        "odds_added": added_odds,
        "stats_added": added_stats,
        "events_added": added_events,
        "lineups_added": added_lu,
    }
    logger.info("Restored season snapshot into DB: %s", json.dumps(res))
    return res


def _parse_american_odds(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        s = str(val).strip().upper()
        if s == "EVEN":
            return 2.0
        n = float(s)
        if n >= 100:
            return round(1.0 + (n / 100.0), 3)
        if n <= -100:
            return round(1.0 + (100.0 / abs(n)), 3)
        if 1.01 < n < 50.0:
            return round(n, 3)
    except Exception:
        return None
    return None


def _http_get_json(url: str, timeout: int = 8) -> Optional[Dict[str, Any]]:
    """Fetch JSON from ESPN using urllib first, falling back to curl if Akamai throttles TLS JA3."""
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept": "application/json",
    }
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        if err.code not in (403, 429) or "PYTEST_CURRENT_TEST" in os.environ:
            return None
    except Exception:
        if "PYTEST_CURRENT_TEST" in os.environ:
            return None

    try:
        proc = subprocess.run(
            ["curl", "-sS", "--max-time", str(timeout), "-H", "Accept: application/json", url],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout and proc.stdout.lstrip().startswith("{"):
            return json.loads(proc.stdout)
    except Exception:
        pass
    return None


def _fetch_scoreboard_with_odds(args: Tuple[str, str, str]) -> List[Dict[str, Any]]:
    code, slug, dt_str = args
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard?dates={dt_str}"
    out: List[Dict[str, Any]] = []
    data = _http_get_json(url, timeout=8)
    if not data:
        return out
    try:
        for ev in data.get("events", []):
            comp = (ev.get("competitions") or [{}])[0]
            cs = comp.get("competitors") or []
            if len(cs) != 2:
                continue
            hc = next((c for c in cs if c.get("homeAway") == "home"), cs[0])
            ac = next((c for c in cs if c.get("homeAway") == "away"), cs[1])
            st_type = comp.get("status", {}).get("type", {})
            st_name = st_type.get("name", "")
            clock_str = comp.get("status", {}).get("displayClock", "")

            try:
                hs = int(hc.get("score")) if hc.get("score") is not None else None
                as_ = int(ac.get("score")) if ac.get("score") is not None else None
            except (ValueError, TypeError):
                hs, as_ = None, None

            if st_name in ("STATUS_FULL_TIME", "STATUS_FINAL_AET", "STATUS_FINAL_PEN"):
                st, minute = MatchStatus.FINISHED.value, 90
            elif st_name == "STATUS_HALFTIME":
                st, minute = MatchStatus.HALFTIME.value, 45
            elif st_name in ("STATUS_IN_PROGRESS", "STATUS_FIRST_HALF", "STATUS_SECOND_HALF", "STATUS_OVERTIME"):
                st = MatchStatus.LIVE.value
                mm = re.search(r"(\d+)", clock_str or "")
                minute = int(mm.group(1)) if mm else 45
            elif st_name in ("STATUS_POSTPONED", "STATUS_ABANDONED", "STATUS_CANCELED"):
                st, minute, hs, as_ = "POSTPONED", None, None, None
            else:
                st, minute, hs, as_ = MatchStatus.SCHEDULED.value, None, None, None

            odds_list = comp.get("odds") or []
            odds_payload = None
            o0 = odds_list[0] if (odds_list and isinstance(odds_list[0], dict)) else None
            if o0:
                ml = (o0.get("moneyline") or {})
                h_ml = (ml.get("home") or {}).get("close", {}).get("odds") or (ml.get("home") or {}).get("open", {}).get("odds") or (o0.get("homeTeamOdds") or {}).get("moneyLine")
                a_ml = (ml.get("away") or {}).get("close", {}).get("odds") or (ml.get("away") or {}).get("open", {}).get("odds") or (o0.get("awayTeamOdds") or {}).get("moneyLine")
                d_ml = (ml.get("draw") or {}).get("close", {}).get("odds") or (ml.get("draw") or {}).get("open", {}).get("odds") or (o0.get("drawOdds") or {}).get("moneyLine")
                h_dec = _parse_american_odds(h_ml)
                a_dec = _parse_american_odds(a_ml)
                d_dec = _parse_american_odds(d_ml)
                ou_val = o0.get("overUnder")
                ov_dec = _parse_american_odds(o0.get("overOdds"))
                un_dec = _parse_american_odds(o0.get("underOdds"))
                if (h_dec and a_dec) or (ou_val and ov_dec and un_dec):
                    odds_payload = {
                        "home": h_dec,
                        "away": a_dec,
                        "draw": d_dec,
                        "ou_line": ou_val,
                        "over": ov_dec,
                        "under": un_dec,
                    }

            out.append({
                "ev_id": str(ev["id"]),
                "league_code": code,
                "date_str": ev.get("date"),
                "status": st,
                "minute": minute,
                "home_team": hc["team"].get("displayName") or hc["team"].get("name"),
                "home_short": hc["team"].get("shortDisplayName") or hc["team"].get("name"),
                "home_id": str(hc["team"].get("id") or ""),
                "home_logo": hc["team"].get("logo") or "",
                "home_score": hs,
                "away_team": ac["team"].get("displayName") or ac["team"].get("name"),
                "away_short": ac["team"].get("shortDisplayName") or ac["team"].get("name"),
                "away_id": str(ac["team"].get("id") or ""),
                "away_logo": ac["team"].get("logo") or "",
                "away_score": as_,
                "odds": odds_payload,
            })
    except Exception:
        pass
    return out


def _ingest_espn_events(db: Session, events: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Shared idempotent upserter for ESPN scoreboard events + inline DraftKings odds."""
    now_utc = datetime.now(timezone.utc)
    ensure_tracked_leagues(db)
    lg_by_code = {l.code: l for l in db.query(League).all()}
    teams_all = db.query(Team).all()
    team_by_espn: Dict[str, Team] = {
        t.provider_team_id: t for t in teams_all if t.provider == "espn" and t.provider_team_id
    }
    team_by_name: Dict[str, Team] = {(t.name or "").strip().lower(): t for t in teams_all}

    lg_by_id = {l.id: l for l in lg_by_code.values()}
    from app.services.predictions.power_rankings import (
        CONTINENTAL_AND_CUP_LEAGUES,
        NATIONAL_TEAM_LEAGUES,
        REGION_BY_LEAGUE,
    )

    def _compatible_region(existing_lg_id: Optional[int], incoming_lg_id: Optional[int]) -> bool:
        if not existing_lg_id or not incoming_lg_id or existing_lg_id == incoming_lg_id:
            return True
        c1 = (lg_by_id[existing_lg_id].code or "").upper() if existing_lg_id in lg_by_id else ""
        c2 = (lg_by_id[incoming_lg_id].code or "").upper() if incoming_lg_id in lg_by_id else ""
        if (c1 in NATIONAL_TEAM_LEAGUES) != (c2 in NATIONAL_TEAM_LEAGUES):
            return False
        r1 = REGION_BY_LEAGUE.get(c1)
        r2 = REGION_BY_LEAGUE.get(c2)
        if r1 and r2 and r1 != r2:
            return False
        # Two distinct domestic leagues (not cups/continental) must not merge by name
        if c1 not in CONTINENTAL_AND_CUP_LEAGUES and c2 not in CONTINENTAL_AND_CUP_LEAGUES:
            if {c1, c2} != {"EPL", "CHAMPIONSHIP"}:
                return False
        return True

    def _get_or_create_team(nm: str, short_nm: str, eid: str, lg_id: Optional[int], logo: str) -> Team:
        if eid and eid in team_by_espn:
            t = team_by_espn[eid]
            if _compatible_region(t.league_id, lg_id):
                if logo and not t.logo_url:
                    t.logo_url = logo
                return t
        nl = (nm or "").strip().lower()
        if nl in team_by_name:
            t = team_by_name[nl]
            if _compatible_region(t.league_id, lg_id):
                if logo and not t.logo_url:
                    t.logo_url = logo
                return t
        for c_nm, c_t in team_by_name.items():
            if _teams_match(c_nm, nm) and _compatible_region(c_t.league_id, lg_id):
                if logo and not c_t.logo_url:
                    c_t.logo_url = logo
                return c_t
        pid = eid if eid else hashlib.md5(f"espn:{nl}".encode()).hexdigest()[:24]
        if pid in team_by_espn:
            return team_by_espn[pid]
        t = Team(
            league_id=lg_id,
            name=nm,
            short_name=short_nm or nm[:16],
            provider="espn",
            provider_team_id=pid,
            logo_url=logo or None,
        )
        db.add(t)
        db.flush()
        team_by_espn[pid] = t
        team_by_name[nl] = t
        return t

    all_matches = db.query(Match).all()
    match_by_espn: Dict[str, Match] = {}
    match_by_teams_day: Dict[Tuple[Optional[int], Optional[int], str], Match] = {}
    for m in all_matches:
        if m.provider == "espn" and m.provider_match_id:
            match_by_espn[m.provider_match_id] = m
        day_k = _as_utc(m.kickoff_at).strftime("%Y-%m-%d") if m.kickoff_at else ""
        match_by_teams_day[(m.home_team_id, m.away_team_id, day_k)] = m

    bk = db.query(Bookmaker).filter_by(provider="espn", provider_bookmaker_id="draftkings").first()
    if not bk:
        bk = Bookmaker(name="DraftKings (ESPN)", provider="espn", provider_bookmaker_id="draftkings")
        db.add(bk)
        db.flush()

    existing_hashes = {r[0] for r in db.query(OddsSelection.dedup_hash).all()}
    updated_matches = 0
    created_matches = 0
    odds_added = 0
    seen_ev_ids: set[str] = set()

    for ev in events:
        ev_id = str(ev.get("ev_id") or "")
        if not ev_id or ev_id in seen_ev_ids:
            continue
        seen_ev_ids.add(ev_id)

        lg = lg_by_code.get(ev["league_code"])
        lg_id = lg.id if lg else None
        ht = _get_or_create_team(ev["home_team"], ev["home_short"], ev["home_id"], lg_id, ev["home_logo"])
        at = _get_or_create_team(ev["away_team"], ev["away_short"], ev["away_id"], lg_id, ev["away_logo"])
        ko = _parse_iso(ev.get("date_str")) or now_utc
        pm_id = f"espn_{ev_id}"
        m_obj = match_by_espn.get(pm_id)
        if not m_obj:
            for d_off in (0, -1, 1):
                dk = (ko + timedelta(days=d_off)).strftime("%Y-%m-%d")
                m_obj = match_by_teams_day.get((ht.id, at.id, dk))
                if m_obj:
                    break
        if m_obj:
            m_obj.status = ev["status"]
            m_obj.minute = ev["minute"]
            m_obj.home_score = ev["home_score"]
            m_obj.away_score = ev["away_score"]
            m_obj.kickoff_at = ko
            if lg_id and not m_obj.league_id:
                m_obj.league_id = lg_id
            updated_matches += 1
        else:
            m_obj = Match(
                league_id=lg_id,
                home_team_id=ht.id,
                away_team_id=at.id,
                kickoff_at=ko,
                status=ev["status"],
                minute=ev["minute"],
                home_score=ev["home_score"],
                away_score=ev["away_score"],
                provider="espn",
                provider_match_id=pm_id,
            )
            db.add(m_obj)
            db.flush()
            match_by_espn[pm_id] = m_obj
            match_by_teams_day[(ht.id, at.id, ko.strftime("%Y-%m-%d"))] = m_obj
            created_matches += 1

        o_data = ev.get("odds")
        if o_data:
            snap_ts = ko if ev["status"] == MatchStatus.FINISHED.value else now_utc
            bucket = "ft" if ev["status"] == MatchStatus.FINISHED.value else str(int(now_utc.timestamp()) // 600)
            if o_data.get("home") and o_data.get("away"):
                sels = [("home", o_data["home"]), ("away", o_data["away"])]
                if o_data.get("draw"):
                    sels.append(("draw", o_data["draw"]))
                new_sels = [
                    (sk, sv, hashlib.sha256(f"sb:{m_obj.id}:{sk}:{sv}:{bucket}".encode()).hexdigest()[:32])
                    for sk, sv in sels
                ]
                pending = [x for x in new_sels if x[2] not in existing_hashes]
                if pending:
                    snap = OddsSnapshot(
                        match_id=m_obj.id,
                        bookmaker_id=bk.id,
                        market_type="h2h",
                        timestamp=snap_ts,
                        source="espn_draftkings",
                        source_event_id=ev_id,
                    )
                    db.add(snap)
                    db.flush()
                    for sk, sv, dh in pending:
                        existing_hashes.add(dh)
                        db.add(OddsSelection(snapshot_id=snap.id, selection=sk, odds=sv, dedup_hash=dh))
                        odds_added += 1
            if o_data.get("ou_line") is not None and o_data.get("over") and o_data.get("under"):
                ou = o_data["ou_line"]
                new_t_sels = [
                    (sk, sv, hashlib.sha256(f"sb:{m_obj.id}:{sk}:{sv}:{bucket}".encode()).hexdigest()[:32])
                    for sk, sv in [(f"over_{ou}", o_data["over"]), (f"under_{ou}", o_data["under"])]
                ]
                pending_t = [x for x in new_t_sels if x[2] not in existing_hashes]
                if pending_t:
                    snap_t = OddsSnapshot(
                        match_id=m_obj.id,
                        bookmaker_id=bk.id,
                        market_type="totals",
                        timestamp=snap_ts,
                        source="espn_draftkings",
                        source_event_id=ev_id,
                    )
                    db.add(snap_t)
                    db.flush()
                    for sk, sv, dh in pending_t:
                        existing_hashes.add(dh)
                        db.add(OddsSelection(snapshot_id=snap_t.id, selection=sk, odds=sv, point=float(ou), dedup_hash=dh))
                        odds_added += 1

    db.commit()
    return {
        "fetched_events": len(events),
        "updated_matches": updated_matches,
        "created_matches": created_matches,
        "odds_added": odds_added,
    }


def backfill_recent_espn_and_odds(db: Session, days_back: int = 5, days_ahead: int = 5) -> Dict[str, Any]:
    """Pull live/recent/upcoming ESPN scoreboards & inline DraftKings odds into active DB."""
    now_utc = datetime.now(timezone.utc)
    dates = [(now_utc + timedelta(days=d)).strftime("%Y%m%d") for d in range(-days_back, days_ahead + 1)]
    tasks = [(code, slug, dt) for code, slug in ESPN_LEAGUE_ENDPOINTS.items() for dt in dates]

    events: List[Dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        for chunk in pool.map(_fetch_scoreboard_with_odds, tasks):
            events.extend(chunk)

    return _ingest_espn_events(db, events)


def _fetch_league_calendar_dates(
    code: str,
    slug: str,
    season_start: str = "20260701",
    days_ahead: int = 14,
) -> List[str]:
    """Discover matchday query dates (`YYYYMMDD`) from ESPN calendars across requested seasons."""
    now_utc = datetime.now(timezone.utc)
    max_dt = now_utc + timedelta(days=days_ahead)
    start_dt = datetime.strptime(season_start, "%Y%m%d").replace(tzinfo=timezone.utc)
    max_ymd = max_dt.strftime("%Y%m%d")

    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard"
    dates: set[str] = set()
    for d in range(-10, days_ahead + 1):
        dates.add((now_utc + timedelta(days=d)).strftime("%Y%m%d"))

    continental_cups = {"UCL", "UEL", "UECL", "ACL_ELITE", "ACL_TWO"}
    data = _http_get_json(url, timeout=8)
    if data:
        cal = ((data.get("leagues") or [{}])[0]).get("calendar") or []
        for item in cal:
            if isinstance(item, str):
                ymd = item[:10].replace("-", "")
                if len(ymd) == 8 and season_start <= ymd <= max_ymd:
                    dates.add(ymd)
            elif isinstance(item, dict):
                entries = item.get("entries") or [item]
                for ent in entries:
                    s_raw = _parse_iso(ent.get("startDate"))
                    e_raw = _parse_iso(ent.get("endDate"))
                    if not s_raw or not e_raw:
                        continue
                    clamped_s = max(start_dt, s_raw)
                    clamped_e = min(max_dt, e_raw)
                    if clamped_s > clamped_e:
                        continue
                    span_days = (clamped_e - clamped_s).days + 1
                    if span_days <= 45:
                        for offset in range(span_days):
                            dates.add((clamped_s + timedelta(days=offset)).strftime("%Y%m%d"))
                    else:
                        cap_s = max(clamped_s, now_utc - timedelta(days=120))
                        for offset in range(max(0, (clamped_e - cap_s).days + 1)):
                            cand_dt = cap_s + timedelta(days=offset)
                            if code in continental_cups and cand_dt.weekday() not in (0, 1, 2, 3):
                                continue
                            dates.add(cand_dt.strftime("%Y%m%d"))
    return sorted(dates)


_COMP_NAME_TO_CODE: Dict[str, str] = {
    "english premier league": "EPL",
    "premier league": "EPL",
    "spanish laliga": "LA_LIGA",
    "spanish primera división": "LA_LIGA",
    "italian serie a": "SERIE_A",
    "german bundesliga": "BUNDESLIGA",
    "french ligue 1": "LIGUE_1",
    "uefa champions league": "UCL",
    "uefa europa league": "UEL",
    "uefa conference league": "UECL",
    "spanish copa del rey": "COPA_DEL_REY",
    "german dfb-pokal": "DFB_POKAL",
    "italian coppa italia": "COPPA_ITALIA",
    "saudi pro league": "SAUDI_PRO",
    "afc champions league elite": "ACL_ELITE",
    "afc champions league": "ACL_ELITE",
    "afc champions league two": "ACL_TWO",
    "afc cup": "ACL_TWO",
    "japanese j.league": "J_LEAGUE",
    "indian super league": "ISL",
    "brazilian serie a": "BRA_SERIE_A",
    "argentine liga profesional": "LIGA_ARG",
    "major league soccer": "MLS",
    "mls": "MLS",
    "uefa nations league": "UNL",
    "international friendly": "FRIENDLIES",
}


def _extract_numeric_espn_id(team: Team) -> Optional[str]:
    pid = str(team.provider_team_id or "").strip()
    if pid.startswith("espn-"):
        tail = pid.replace("espn-", "", 1)
        if tail.isdigit():
            return tail
    elif pid.startswith("espn_"):
        tail = pid.replace("espn_", "", 1)
        if tail.isdigit():
            return tail
    elif pid.isdigit() and (team.provider or "").lower() == "espn":
        return pid
    logo = str(team.logo_url or "")
    m = re.search(r"/soccer/\d+/(\d+)\.png", logo)
    return m.group(1) if m else None


def _fetch_team_schedule_events(
    args: Tuple[str, int, Dict[str, str]],
) -> List[Dict[str, Any]]:
    """Fetch one club's ESPN schedule for `season_year` mapped cleanly to tracked league codes."""
    espn_tid, season_year, slug_to_code = args
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/{espn_tid}/schedule?season={season_year}"
    data = _http_get_json(url, timeout=8)
    if not data:
        return []

    out: List[Dict[str, Any]] = []
    for ev in data.get("events") or []:
        ev_id = str(ev.get("id") or "")
        if not ev_id:
            continue
        lg_info = ev.get("league") or {}
        slug = str(lg_info.get("slug") or "").lower().strip()
        lg_name = str(lg_info.get("name") or "").lower().strip()
        lcode = slug_to_code.get(slug) or _COMP_NAME_TO_CODE.get(lg_name)
        if not lcode:
            continue
        comps = ev.get("competitions") or []
        if not comps:
            continue
        comp = comps[0]
        cs = comp.get("competitors") or []
        if len(cs) != 2:
            continue
        hc = next((c for c in cs if c.get("homeAway") == "home"), cs[0])
        ac = next((c for c in cs if c.get("homeAway") == "away"), cs[1])
        st_type = (comp.get("status") or {}).get("type") or {}
        st_name = st_type.get("name", "")
        if st_name in ("STATUS_FULL_TIME", "STATUS_FINAL_AET", "STATUS_FINAL_PEN"):
            st, minute = MatchStatus.FINISHED.value, 90
        elif st_name == "STATUS_HALFTIME":
            st, minute = MatchStatus.HALFTIME.value, 45
        elif st_name in ("STATUS_IN_PROGRESS", "STATUS_FIRST_HALF", "STATUS_SECOND_HALF", "STATUS_OVERTIME"):
            st, minute = MatchStatus.LIVE.value, 45
        elif st_name in ("STATUS_POSTPONED", "STATUS_ABANDONED", "STATUS_CANCELED"):
            continue
        else:
            st, minute = MatchStatus.SCHEDULED.value, None

        try:
            hs_raw = (hc.get("score") or {}).get("value") if isinstance(hc.get("score"), dict) else hc.get("score")
            as_raw = (ac.get("score") or {}).get("value") if isinstance(ac.get("score"), dict) else ac.get("score")
            hs = int(float(hs_raw)) if hs_raw is not None else None
            as_ = int(float(as_raw)) if as_raw is not None else None
        except (ValueError, TypeError):
            hs, as_ = None, None
        if st != MatchStatus.FINISHED.value and not st_type.get("completed"):
            if hs is None or as_ is None:
                continue

        ht_info = hc.get("team") or {}
        at_info = ac.get("team") or {}
        h_logo = (ht_info.get("logos") or [{}])[0].get("href") or ht_info.get("logo") or ""
        a_logo = (at_info.get("logos") or [{}])[0].get("href") or at_info.get("logo") or ""
        out.append({
            "ev_id": ev_id,
            "league_code": lcode,
            "date_str": ev.get("date"),
            "status": st,
            "minute": minute,
            "home_team": ht_info.get("displayName") or ht_info.get("name") or "Home",
            "home_short": ht_info.get("shortDisplayName") or ht_info.get("name") or "Home",
            "home_id": str(ht_info.get("id") or ""),
            "home_logo": h_logo,
            "home_score": hs,
            "away_team": at_info.get("displayName") or at_info.get("name") or "Away",
            "away_short": at_info.get("shortDisplayName") or at_info.get("name") or "Away",
            "away_id": str(at_info.get("id") or ""),
            "away_logo": a_logo,
            "away_score": as_,
            "odds": None,
        })
    return out


def backfill_past_seasons_via_schedules(
    db: Session,
    seasons: Tuple[int, ...] = (2024, 2025),
    league_codes: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Backfill past 2 seasons cleanly via team schedules (covers all 21 leagues+cups at gentle concurrency)."""
    slug_to_code = {
        slug.lower(): code
        for code, slug in ESPN_LEAGUE_ENDPOINTS.items()
        if not league_codes or code in set(league_codes)
    }
    team_ids_seen: set[str] = set()
    for t in db.query(Team).all():
        eid = _extract_numeric_espn_id(t)
        if eid:
            team_ids_seen.add(eid)

    tasks_p1 = [(eid, yr, slug_to_code) for eid in sorted(team_ids_seen) for yr in seasons]
    events_p1: List[Dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for chunk in pool.map(_fetch_team_schedule_events, tasks_p1):
            events_p1.extend(chunk)

    res1 = _ingest_espn_events(db, events_p1)

    # Pass 2: Any relegated/promoted clubs newly discovered in Pass 1 (max 150) get queried for complete league closure
    new_eids: set[str] = set()
    for ev in events_p1:
        for key in ("home_id", "away_id"):
            val = str(ev.get(key) or "").strip()
            if val.isdigit() and val not in team_ids_seen:
                new_eids.add(val)

    res2 = {"fetched_events": 0, "updated_matches": 0, "created_matches": 0}
    if new_eids:
        tasks_p2 = [(eid, yr, slug_to_code) for eid in sorted(new_eids)[:120] for yr in seasons]
        events_p2: List[Dict[str, Any]] = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            for chunk in pool.map(_fetch_team_schedule_events, tasks_p2):
                events_p2.extend(chunk)
        res2 = _ingest_espn_events(db, events_p2)

    return {
        "teams_scanned": len(team_ids_seen) + min(120, len(new_eids)),
        "fetched_events": res1["fetched_events"] + res2["fetched_events"],
        "created_matches": res1["created_matches"] + res2["created_matches"],
        "updated_matches": res1["updated_matches"] + res2["updated_matches"],
    }


def backfill_full_season_espn(
    db: Session,
    season_start: str = "20260701",
    days_ahead: int = 14,
    league_codes: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Record current 2026/27 season via ESPN calendars plus optional past 2 seasons via team schedules."""
    import time as _time
    from app.db.models.logs import DataSyncLog

    t0 = _time.monotonic()
    target_endpoints = (
        {c: s for c, s in ESPN_LEAGUE_ENDPOINTS.items() if c in set(league_codes)}
        if league_codes
        else ESPN_LEAGUE_ENDPOINTS
    )

    # Step A: Current 2026/27 season scoreboards + inline DraftKings odds (polite concurrency)
    tasks: List[Tuple[str, str, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futs = {
            pool.submit(_fetch_league_calendar_dates, code, slug, "20260701", days_ahead): (code, slug)
            for code, slug in target_endpoints.items()
        }
        for f in concurrent.futures.as_completed(futs, timeout=45):
            code, slug = futs[f]
            try:
                for dt in f.result():
                    tasks.append((code, slug, dt))
            except Exception:
                pass

    events: List[Dict[str, Any]] = []
    if tasks:
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
            for chunk in pool.map(_fetch_scoreboard_with_odds, tasks):
                events.extend(chunk)

    res = _ingest_espn_events(db, events)

    # Step B: If requested, also backfill historical seasons (2024/25, 2025/26) via team schedules
    past_res = {"fetched_events": 0, "created_matches": 0, "updated_matches": 0}
    if season_start < "20260701":
        start_yr = max(2023, int(season_start[:4]))
        seasons_list = tuple(range(start_yr, 2026))
        if seasons_list:
            past_res = backfill_past_seasons_via_schedules(db, seasons=seasons_list, league_codes=league_codes)

    elapsed = round(_time.monotonic() - t0, 2)
    total_fetched = res["fetched_events"] + past_res["fetched_events"]
    total_created = res["created_matches"] + past_res["created_matches"]
    total_updated = res["updated_matches"] + past_res["updated_matches"]

    try:
        db.add(
            DataSyncLog(
                provider="espn",
                operation="multi_season_backfill" if season_start < "20260701" else "full_season_backfill",
                league=",".join(sorted(target_endpoints.keys()))[:64],
                records_received=total_fetched,
                records_inserted=total_created,
                records_updated=total_updated,
                records_skipped=max(0, total_fetched - total_created - total_updated),
                duration_seconds=elapsed,
                errors=0,
            )
        )
        db.commit()
    except Exception:
        db.rollback()

    return {
        "fetched_events": total_fetched,
        "created_matches": total_created,
        "updated_matches": total_updated,
        "odds_added": res["odds_added"],
        "season_start": season_start,
        "leagues_scanned": len(target_endpoints),
        "calendar_days_queried": len(tasks),
        "duration_seconds": elapsed,
    }
