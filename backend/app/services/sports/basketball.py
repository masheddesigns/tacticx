"""Basketball live & scheduled fixture ingestion, standings, boxscores & predictions."""
from __future__ import annotations

import calendar
import concurrent.futures
import json
import logging
import os
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.services.sports.basketball_ml import compute_basketball_prediction
from app.services.sports.registry import CURATED_BASKETBALL_TOURNAMENTS

logger = logging.getLogger(__name__)

_CACHE: Dict[str, Dict[str, Any]] = {}
_SCOREBOARD_TTL = 90
_MONTH_TTL = 600
_SUMMARY_CACHE: Dict[str, Dict[str, Any]] = {}
_SUMMARY_TTL = 60

_HEADERS = {"User-Agent": "TacticX-Basketball/1.0"}


def _resolve_tz(tz_name: Optional[str]) -> timezone | ZoneInfo:
    if not tz_name or tz_name.upper() == "IST":
        return timezone(timedelta(hours=5, minutes=30))
    if tz_name.upper() == "UTC":
        return timezone.utc
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return timezone(timedelta(hours=5, minutes=30))


def _fetch_json(url: str, timeout: float = 5.0) -> Optional[Dict[str, Any]]:
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return None
    try:
        req = urllib.request.Request(url, headers=_HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        logger.debug("Basketball ESPN fetch skipped (%s): %s", url, exc)
    return None


def _parse_american_to_decimal(odds_val: Any) -> Optional[float]:
    try:
        v = float(odds_val)
        if v > 0:
            return round(1.0 + (v / 100.0), 2)
        if v < 0:
            return round(1.0 + (100.0 / abs(v)), 2)
    except Exception:
        pass
    return None


def _map_status(state: str) -> str:
    s = str(state or "").lower()
    if s == "in":
        return "LIVE"
    if s == "post":
        return "FINISHED"
    return "UPCOMING"


def _parse_scoreboard_events(raw: Dict[str, Any], league_key: str, espn_slug: str, league_name: str, league_short: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for ev in raw.get("events") or []:
        eid = str(ev.get("id") or "")
        if not eid:
            continue
        comp = (ev.get("competitions") or [{}])[0]
        comps = comp.get("competitors") or []
        home_c = next((c for c in comps if c.get("homeAway") == "home"), comps[0] if comps else {})
        away_c = next((c for c in comps if c.get("homeAway") == "away"), comps[1] if len(comps) > 1 else {})

        h_team = (home_c.get("team") or {})
        a_team = (away_c.get("team") or {})
        h_name = h_team.get("displayName") or h_team.get("name") or "Home"
        a_name = a_team.get("displayName") or a_team.get("name") or "Away"

        h_rec = ((home_c.get("records") or [{}])[0]).get("summary", "")
        a_rec = ((away_c.get("records") or [{}])[0]).get("summary", "")

        st_obj = comp.get("status") or ev.get("status") or {}
        st_type = st_obj.get("type") or {}
        status = _map_status(st_type.get("state", "pre"))
        status_detail = st_type.get("shortDetail") or st_type.get("detail") or ""
        period = int(st_obj.get("period") or 0)
        clock = str(st_obj.get("displayClock") or "")

        try:
            h_score = int(home_c.get("score")) if home_c.get("score") not in (None, "") else None
        except (TypeError, ValueError):
            h_score = None
        try:
            a_score = int(away_c.get("score")) if away_c.get("score") not in (None, "") else None
        except (TypeError, ValueError):
            a_score = None

        # Quarter/Period line scores
        h_lines = [int(ls.get("value") or 0) for ls in (home_c.get("linescores") or [])]
        a_lines = [int(ls.get("value") or 0) for ls in (away_c.get("linescores") or [])]

        # Odds from ESPN competition if present
        odds_arr = comp.get("odds") or []
        market_spread, market_total, m_h_odds, m_a_odds = None, None, None, None
        if odds_arr:
            o0 = odds_arr[0]
            try:
                if o0.get("spread") is not None:
                    market_spread = float(o0.get("spread"))
                if o0.get("overUnder") is not None:
                    market_total = float(o0.get("overUnder"))
            except (TypeError, ValueError):
                pass
            ml = o0.get("moneyline") or {}
            m_h_odds = _parse_american_to_decimal((ml.get("home") or {}).get("close", {}).get("odds") or (o0.get("homeTeamOdds") or {}).get("moneyLine"))
            m_a_odds = _parse_american_to_decimal((ml.get("away") or {}).get("close", {}).get("odds") or (o0.get("awayTeamOdds") or {}).get("moneyLine"))

        pred = compute_basketball_prediction(
            league_key=league_key,
            status=status,
            home_team=h_name,
            away_team=a_name,
            home_record=h_rec,
            away_record=a_rec,
            home_score=h_score,
            away_score=a_score,
            period=period,
            clock=clock,
            market_spread=market_spread,
            market_total=market_total,
            market_home_odds=m_h_odds,
            market_away_odds=m_a_odds,
        )

        venue = ((comp.get("venue") or {}).get("fullName")) or ""
        out.append({
            "event_id": eid,
            "name": ev.get("name") or f"{a_name} at {h_name}",
            "short_name": ev.get("shortName") or f"{a_team.get('abbreviation', '')} @ {h_team.get('abbreviation', '')}",
            "start_time_utc": ev.get("date") or "",
            "status": status,
            "status_detail": status_detail,
            "period": period,
            "clock": clock,
            "venue": venue,
            "league": {
                "key": league_key,
                "slug": espn_slug,
                "name": league_name,
                "short_name": league_short,
            },
            "home_team": {
                "name": h_name,
                "short_name": h_team.get("abbreviation") or h_name[:3].upper(),
                "logo": h_team.get("logo") or "",
                "score": h_score,
                "record": h_rec,
                "linescores": h_lines,
                "winner": bool(home_c.get("winner")),
            },
            "away_team": {
                "name": a_name,
                "short_name": a_team.get("abbreviation") or a_name[:3].upper(),
                "logo": a_team.get("logo") or "",
                "score": a_score,
                "record": a_rec,
                "linescores": a_lines,
                "winner": bool(away_c.get("winner")),
            },
            "prediction": pred,
        })
    return out


def fetch_basketball_matches(
    league: Optional[str] = None,
    status: Optional[str] = None,
    date: Optional[str] = None,
    tz: Optional[str] = "IST",
    scope: Optional[str] = "day",
    month: Optional[str] = None,
) -> Dict[str, Any]:
    """Fetch Basketball fixtures (single day or full 1-month schedule) across curated leagues."""
    tzinfo = _resolve_tz(tz)
    now = time.time()

    if (scope or "").lower() == "month":
        target_month = month or datetime.now(tzinfo).strftime("%Y-%m")
        try:
            yr, mo = map(int, target_month.split("-"))
            num_days = calendar.monthrange(yr, mo)[1]
        except Exception:
            now_dt = datetime.now(tzinfo)
            yr, mo = now_dt.year, now_dt.month
            target_month = f"{yr:04d}-{mo:02d}"
            num_days = calendar.monthrange(yr, mo)[1]

        cache_key = f"bb:month:{league or 'all'}:{target_month}"
        cached = _CACHE.get(cache_key)
        if cached and (now - cached["ts"] < _MONTH_TTL):
            all_events = cached["events"]
        else:
            tasks = []
            for t in CURATED_BASKETBALL_TOURNAMENTS:
                if league and league.lower() not in ("all", t.key, t.espn_slug):
                    continue
                for day_num in range(1, num_days + 1):
                    d_param = f"{yr:04d}{mo:02d}{day_num:02d}"
                    tasks.append((t, f"https://site.api.espn.com/apis/site/v2/sports/basketball/{t.espn_slug}/scoreboard?dates={d_param}"))

            def _run_one(item):
                t, url = item
                raw = _fetch_json(url, timeout=5.0)
                if not raw:
                    return []
                return _parse_scoreboard_events(raw, t.key, t.espn_slug, t.name, t.short_name)

            seen_ids = set()
            all_events = []
            if not os.environ.get("PYTEST_CURRENT_TEST") and tasks:
                with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
                    for ev_list in ex.map(_run_one, tasks):
                        for ev in ev_list:
                            eid = ev["event_id"]
                            if eid not in seen_ids:
                                seen_ids.add(eid)
                                all_events.append(ev)
            _CACHE[cache_key] = {"ts": now, "events": all_events}

        filtered = list(all_events)
        if status and status.upper() != "ALL":
            st_u = status.upper()
            filtered = [e for e in filtered if e["status"] == st_u]
        order_map = {"LIVE": 0, "UPCOMING": 1, "FINISHED": 2}
        filtered.sort(key=lambda x: (order_map.get(x["status"], 3), x.get("start_time_utc") or ""))
        return {
            "sport": "basketball",
            "date": target_month,
            "count": len(filtered),
            "live_count": sum(1 for e in filtered if e["status"] == "LIVE"),
            "matches": filtered,
        }

    date_param = ""
    if date:
        date_param = f"?dates={date.replace('-', '')}"

    cache_key = f"bb:{league or 'all'}:{date or 'today'}"
    cached = _CACHE.get(cache_key)
    if cached and (now - cached["ts"] < _SCOREBOARD_TTL):
        all_events = cached["events"]
    else:
        all_events = []
        for t in CURATED_BASKETBALL_TOURNAMENTS:
            if league and league.lower() not in ("all", t.key, t.espn_slug):
                continue
            url = f"https://site.api.espn.com/apis/site/v2/sports/basketball/{t.espn_slug}/scoreboard{date_param}"
            raw = _fetch_json(url)
            if raw:
                all_events.extend(_parse_scoreboard_events(raw, t.key, t.espn_slug, t.name, t.short_name))
        _CACHE[cache_key] = {"ts": now, "events": all_events}

    filtered = list(all_events)
    if date:
        filtered_date = []
        for ev in filtered:
            st = ev.get("start_time_utc") or ""
            if not st:
                continue
            try:
                dt = datetime.fromisoformat(st.replace("Z", "+00:00")).astimezone(tzinfo)
                if dt.strftime("%Y-%m-%d") == date:
                    filtered_date.append(ev)
            except Exception:
                pass
        # Keep events returned by ESPN ?dates= query even if UTC/IST boundary shifts slightly
        if filtered_date:
            filtered = filtered_date

    if status and status.upper() != "ALL":
        st_u = status.upper()
        filtered = [e for e in filtered if e["status"] == st_u]

    # Sort LIVE first, then UPCOMING, then FINISHED
    order_map = {"LIVE": 0, "UPCOMING": 1, "FINISHED": 2}
    filtered.sort(key=lambda x: (order_map.get(x["status"], 3), x.get("start_time_utc") or ""))

    if filtered:
        try:
            from app.services.sports.multisport_ledger import record_multisport_matches
            ledger_rows = []
            for m in filtered:
                ml = (m.get("prediction") or {}).get("moneyline") or {}
                ht = m["home_team"]["name"]
                at = m["away_team"]["name"]
                ph = float(ml.get("home_prob") or 50.0)
                pa = float(ml.get("away_prob") or 50.0)
                side = "home" if ph >= pa else "away"
                winner_name = ht if m["home_team"].get("winner") else (at if m["away_team"].get("winner") else "")
                ledger_rows.append({
                    "event_id": m["event_id"],
                    "league": (m.get("league") or {}).get("short_name", ""),
                    "fixture": m.get("name", f"{at} at {ht}"),
                    "home_team": ht,
                    "away_team": at,
                    "start_time_utc": m.get("start_time_utc", ""),
                    "status": m.get("status", "UPCOMING"),
                    "home_score": m["home_team"].get("score"),
                    "away_score": m["away_team"].get("score"),
                    "winner_name": winner_name,
                    "predicted_side": side,
                    "predicted_pick": f"{ht if side == 'home' else at} Win",
                    "predicted_prob": max(ph, pa),
                    "predicted_odds": ml.get("home_odds") if side == "home" else ml.get("away_odds"),
                })
            record_multisport_matches("basketball", ledger_rows)
        except Exception:
            pass

    return {
        "sport": "basketball",
        "date": date,
        "count": len(filtered),
        "live_count": sum(1 for e in filtered if e["status"] == "LIVE"),
        "matches": filtered,
    }


def _fetch_basketball_summary(espn_slug: str, event_id: str) -> Dict[str, Any]:
    key = f"{espn_slug}:{event_id}"
    now = time.time()
    cached = _SUMMARY_CACHE.get(key)
    if cached and (now - cached["ts"] < _SUMMARY_TTL):
        return cached["data"]

    raw = _fetch_json(f"https://site.api.espn.com/apis/site/v2/sports/basketball/{espn_slug}/summary?event={event_id}")
    rosters: Dict[str, List[Dict[str, Any]]] = {"home": [], "away": []}
    if raw:
        bx_players = (raw.get("boxscore") or {}).get("players") or []
        for idx, team_blk in enumerate(bx_players[:2]):
            side = "home" if idx == 1 else "away"
            stats_blk = (team_blk.get("statistics") or [{}])[0]
            aths = stats_blk.get("athletes") or []
            for a in aths[:6]:
                ath = a.get("athlete") or {}
                nm = ath.get("displayName") or ""
                pos = (ath.get("position") or {}).get("abbreviation") or ""
                s_vals = a.get("stats") or []
                pts_val = None
                try:
                    if s_vals:
                        pts_val = int(s_vals[-1])
                except Exception:
                    pass
                if nm:
                    rosters[side].append({"name": nm, "pos": pos, "pts": pts_val})
    _SUMMARY_CACHE[key] = {"ts": now, "data": rosters}
    return rosters


def get_basketball_match_detail(event_id: str) -> Optional[Dict[str, Any]]:
    """Return full Basketball match detail with Four Factors, Quarter lines & Player Props."""
    target = None
    # Search across cached scoreboards first, then live fetch
    for c in _CACHE.values():
        for ev in c.get("events") or []:
            if ev["event_id"] == event_id:
                target = ev
                break
        if target:
            break

    if target is None:
        res = fetch_basketball_matches()
        for ev in res.get("matches") or []:
            if ev["event_id"] == event_id:
                target = ev
                break

    if target is None:
        return None

    rosters = _fetch_basketball_summary(target["league"]["slug"], event_id)
    pred = compute_basketball_prediction(
        league_key=target["league"]["key"],
        status=target["status"],
        home_team=target["home_team"]["name"],
        away_team=target["away_team"]["name"],
        home_record=target["home_team"].get("record", ""),
        away_record=target["away_team"].get("record", ""),
        home_score=target["home_team"].get("score"),
        away_score=target["away_team"].get("score"),
        period=target.get("period", 0),
        clock=target.get("clock", ""),
        market_spread=target["prediction"]["projected_score"].get("spread"),
        market_total=target["prediction"]["projected_score"].get("total_line"),
        market_home_odds=target["prediction"]["moneyline"].get("home_odds"),
        market_away_odds=target["prediction"]["moneyline"].get("away_odds"),
        roster_players=rosters,
    )

    detail = dict(target)
    detail["prediction"] = pred
    return detail


def get_basketball_standings(league_slug: str = "nba") -> List[Dict[str, Any]]:
    """Fetch conference/league standings from ESPN Basketball API."""
    raw = _fetch_json(f"https://site.api.espn.com/apis/v2/sports/basketball/{league_slug}/standings")
    if not raw:
        return []
    rows: List[Dict[str, Any]] = []
    for child in raw.get("children") or [raw]:
        entries = ((child.get("standings") or {}).get("entries")) or []
        for idx, ent in enumerate(entries, start=1):
            tm = ent.get("team") or {}
            stats_map = {s.get("name"): s.get("displayValue") for s in (ent.get("stats") or []) if s.get("name")}
            rows.append({
                "rank": idx,
                "team_name": tm.get("displayName") or tm.get("name") or "Team",
                "short_name": tm.get("abbreviation") or "",
                "logo": (tm.get("logos") or [{}])[0].get("href", ""),
                "wins": stats_map.get("wins", "0"),
                "losses": stats_map.get("losses", "0"),
                "win_pct": stats_map.get("winPercent", "0.500"),
                "streak": stats_map.get("streak", "—"),
                "group": child.get("name") or league_slug.upper(),
            })
    return rows
