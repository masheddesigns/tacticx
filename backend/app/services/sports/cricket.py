"""Cricket live/upcoming feed & quantitative match intelligence (Tests, ODIs, T20s)."""
from __future__ import annotations

import json
import logging
import math
import os
import re
import sqlite3
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from datetime import datetime, timedelta, timezone
from app.services.sports.cricket_micromarkets import compute_cricket_micromarkets, fetch_espn_match_summary
from app.services.sports.cricket_ml import predict_cricket_ensemble
from app.services.sports.cricket_odds import lookup_match_odds
from app.services.sports.registry import CURATED_CRICKET_TOURNAMENTS, get_cricket_tournaments

logger = logging.getLogger(__name__)

_ESPN_SCOREPANEL_URL = "https://site.api.espn.com/apis/site/v2/sports/cricket/scorepanel"
_ESPN_LEAGUE_SCOREBOARD_URL = "https://site.api.espn.com/apis/site/v2/sports/cricket/{league_id}/scoreboard"

# Major leagues to poll in addition to the global scorepanel so key tournaments stay visible
_POLL_LEAGUE_IDS = ("8048", "8044", "8679", "21258", "20921", "8661", "8054", "8043", "21185", "21320")

_CACHE_TTL_SECONDS = 90
_LIVE_CACHE_TTL_SECONDS = 20
_CACHE: Dict[str, Any] = {"ts": 0.0, "matches": []}
_DATE_CACHE: Dict[str, Dict[str, Any]] = {}

_MAJOR_DOMESTIC_KEYWORDS = (
    "ipl", "indian premier league", "big bash", "bbl", "pakistan super league", "psl",
    "sa20", "ilt20", "international league t20", "caribbean premier", "cpl",
    "hundred", "syed mushtaq ali", "ranji", "sheffield shield", "county championship",
    "csa 4-day", "super smash", "bangladesh premier", "bpl", "lanka premier", "lpl",
    "quaid-e-azam", "major league", "vijay hazare", "one-day cup", "marsh", "vitality blast",
)

# Relative baseline ratings for major international & franchise sides (prior only; live state overrides)
_TEAM_PRIOR_ELO: Dict[str, float] = {
    "india": 1720, "australia": 1705, "england": 1680, "south africa": 1675,
    "new zealand": 1665, "pakistan": 1630, "sri lanka": 1615, "west indies": 1605,
    "bangladesh": 1585, "afghanistan": 1595, "ireland": 1525, "zimbabwe": 1500,
    "scotland": 1495, "netherlands": 1490, "nepal": 1475, "namibia": 1465,
    "united states": 1460, "u.s.a.": 1460, "oman": 1445, "u.a.e.": 1450,
    "uganda": 1420, "italy": 1405,
}


def _fetch_json(url: str, timeout: int = 8) -> Optional[Dict[str, Any]]:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "TacticX-Sports/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        logger.debug("Cricket fetch failed for %s: %s", url, exc)
    return None


def _normalize_format(comp: Dict[str, Any]) -> Tuple[str, str]:
    cls = comp.get("class") or {}
    fmt = comp.get("format") or {}
    event_type = str(cls.get("eventType") or "").upper()
    card = str(cls.get("generalClassCard") or fmt.get("abbreviation") or "").strip()
    card_lower = card.lower()

    if "test" in card_lower or "first-class" in card_lower or event_type in ("TEST", "FC"):
        label = "TEST" if "test" in card_lower and "first-class" not in card_lower else (card or "First-Class")
        return "TEST", label
    if "odi" in card_lower or "list a" in card_lower or "other od" in card_lower or event_type == "ODI":
        label = "ODI" if card_lower == "odi" else (card or "List A")
        return "ODI", label
    if "t10" in card_lower or "10-over" in card_lower or event_type == "T10":
        return "T10", card or "T10"
    if "t20" in card_lower or "twenty20" in card_lower or event_type == "T20":
        label = "T20I" if "t20i" in card_lower else (card or "T20")
        return "T20", label
    return "T20", card or "Cricket"


def _classify_scope(league_name: str, comp: Dict[str, Any], fmt_label: str) -> str:
    cls = comp.get("class") or {}
    intl_id = str(cls.get("internationalClassId") or "0")
    ln = league_name.lower()
    if intl_id != "0" or any(k in ln for k in ("tour of", "icc ", "world cup", "asia cup", "tri-nation", "t20i", "odi series", "test series")):
        return "international"
    if fmt_label in ("TEST", "ODI", "T20I"):
        return "international"
    return "domestic"


def _is_major_domestic(league_name: str) -> bool:
    ln = league_name.lower()
    return any(k in ln for k in _MAJOR_DOMESTIC_KEYWORDS)


def _parse_score_numbers(score_str: str) -> Optional[Tuple[int, int, Optional[float], Optional[int]]]:
    """Parse runs, wickets, overs, and target from ESPN score strings like '14/0 (1.4/20 ov, target 162)'."""
    if not score_str:
        return None
    m = re.search(r"(\d+)/(\d+)", score_str)
    if not m:
        # All out without slash (e.g., '245')
        m2 = re.match(r"^\s*(\d+)\b", score_str)
        if not m2:
            return None
        runs, wickets = int(m2.group(1)), 10
    else:
        runs, wickets = int(m.group(1)), int(m.group(2))
    ov_m = re.search(r"\(([\d.]+)(?:/\d+)?\s*ov", score_str)
    overs = float(ov_m.group(1)) if ov_m else None
    tgt_m = re.search(r"target\s+(\d+)", score_str, re.IGNORECASE)
    target = int(tgt_m.group(1)) if tgt_m else None
    return runs, wickets, overs, target


_VENUE_PROFILES: Dict[str, Tuple[str, int]] = {
    "wankhede": ("Batting / High-Scoring", 12),
    "chinnaswamy": ("Batting / High-Scoring", 15),
    "sharjah": ("Dew Chase Bias", 8),
    "dubai": ("Dew / Balanced", 4),
    "nagpur": ("Spin-Friendly", -10),
    "chepauk": ("Spin-Friendly", -12),
    "kirtipur": ("Balanced / Spin", -6),
    "gqeberha": ("Seam & Bounce", -4),
    "paarl": ("Balanced / Turn", -2),
    "lord's": ("Seam / Traditional", -5),
    "melbourne": ("Pace & Carry", 2),
    "perth": ("High Pace & Bounce", 6),
}

_CRICKET_DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
    "cricket_history.db",
)


def _persist_cricket_matches(matches: List[Dict[str, Any]]) -> None:
    if os.environ.get("PYTEST_CURRENT_TEST") or not matches:
        return
    try:
        conn = sqlite3.connect(_CRICKET_DB_PATH, timeout=3)
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cricket_match_history (
                event_id TEXT PRIMARY KEY,
                league_name TEXT,
                format TEXT,
                scope TEXT,
                home_team TEXT,
                away_team TEXT,
                status TEXT,
                winner_name TEXT,
                start_time_utc TEXT,
                updated_at REAL
            )
            """
        )
        now = time.time()
        for m in matches:
            winner = (
                m["home_team"]["name"]
                if m["home_team"].get("winner")
                else (m["away_team"]["name"] if m["away_team"].get("winner") else "")
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO cricket_match_history
                (event_id, league_name, format, scope, home_team, away_team, status, winner_name, start_time_utc, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    m["event_id"],
                    m["league"]["name"],
                    m["format"],
                    m["scope"],
                    m["home_team"]["name"],
                    m["away_team"]["name"],
                    m["status"],
                    winner,
                    m["start_time_utc"],
                    now,
                ),
            )
        conn.commit()
        conn.close()
    except Exception as exc:
        logger.debug("Cricket history persistence skipped: %s", exc)


def _load_recent_form_and_h2h() -> Tuple[Dict[str, float], Dict[Tuple[str, str], Tuple[int, int]], Dict[str, str]]:
    """Load persisted team form Elo adjustments, pairwise H2H win counts, and L5 form strings."""
    if os.environ.get("PYTEST_CURRENT_TEST") or not os.path.exists(_CRICKET_DB_PATH):
        return {}, {}, {}
    try:
        conn = sqlite3.connect(_CRICKET_DB_PATH, timeout=2)
        rows = conn.execute(
            "SELECT home_team, away_team, winner_name FROM cricket_match_history WHERE status='FINISHED' ORDER BY start_time_utc DESC LIMIT 600"
        ).fetchall()
        conn.close()
        adj: Dict[str, float] = {}
        h2h: Dict[Tuple[str, str], Tuple[int, int]] = {}
        form_chars: Dict[str, List[str]] = {}
        for ht, at, w in rows:
            if w == ht:
                adj[ht] = adj.get(ht, 0.0) + 12.0
                adj[at] = adj.get(at, 0.0) - 8.0
                form_chars.setdefault(ht, []).append("W")
                form_chars.setdefault(at, []).append("L")
            elif w == at:
                adj[at] = adj.get(at, 0.0) + 12.0
                adj[ht] = adj.get(ht, 0.0) - 8.0
                form_chars.setdefault(at, []).append("W")
                form_chars.setdefault(ht, []).append("L")
            if ht and at and w in (ht, at):
                a, b = sorted([ht, at])
                wa, wb = h2h.get((a, b), (0, 0))
                if w == a:
                    wa += 1
                else:
                    wb += 1
                h2h[(a, b)] = (wa, wb)
        form_l5 = {k: "".join(v[:5]) for k, v in form_chars.items()}
        return {k: max(-55.0, min(55.0, v)) for k, v in adj.items()}, h2h, form_l5
    except Exception:
        return {}, {}, {}


def backfill_cricket_history(days_back: int = 21) -> int:
    """Backfill recent Cricket results from ESPN scorepanel?dates=YYYYMMDD into cricket_history.db."""
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return 0
    collected: Dict[str, Dict[str, Any]] = {}
    today = datetime.now(timezone.utc).date()
    for offset in range(1, days_back + 1):
        d_str = (today - timedelta(days=offset)).strftime("%Y%m%d")
        panel = _fetch_json(f"{_ESPN_SCOREPANEL_URL}?dates={d_str}", timeout=5)
        if not panel:
            continue
        for group in panel.get("scores", []) or []:
            league_obj = (group.get("leagues") or [{}])[0]
            for ev in group.get("events", []) or []:
                parsed = _parse_espn_event(ev, league_obj)
                if parsed and parsed["event_id"]:
                    collected[parsed["event_id"]] = parsed
    if collected:
        _persist_cricket_matches(list(collected.values()))
    return len(collected)


def get_cricket_rankings(limit: int = 30) -> List[Dict[str, Any]]:
    """Compute live Cricket Power Rankings from ICC/tier Elo + persisted match history."""
    form_adj, _, form_l5 = _load_recent_form_and_h2h()
    names = set(_TEAM_PRIOR_ELO.keys()) | set(form_adj.keys())
    ranked = []
    for nm in names:
        display = nm.title() if nm in _TEAM_PRIOR_ELO else nm
        rating = round(_team_elo(display, form_adj))
        ranked.append({
            "team_name": display,
            "rating": rating,
            "form_l5": form_l5.get(display) or form_l5.get(nm) or "—",
        })
    ranked.sort(key=lambda x: x["rating"], reverse=True)
    for idx, r in enumerate(ranked[:limit], start=1):
        r["rank"] = idx
    return ranked[:limit]


def _venue_context(venue_name: str) -> Tuple[str, int]:
    low = (venue_name or "").lower()
    for key, (pitch_label, par_delta) in _VENUE_PROFILES.items():
        if key in low:
            return pitch_label, par_delta
    return "Balanced Pitch", 0


def _team_elo(name: str, form_adj: Optional[Dict[str, float]] = None) -> float:
    low = name.lower().strip()
    is_age_or_a = any(tok in low for tok in ("women", "under-19", "u19", " a", " xi", "lions", "emerg"))
    base = None
    if not is_age_or_a:
        for key, val in _TEAM_PRIOR_ELO.items():
            if low == key:
                base = val
                break
    if base is None:
        h = sum(ord(ch) for ch in low) % 45
        base = 1500.0 + h
    if form_adj and name in form_adj:
        base += form_adj[name]
    return base


def _compute_cricket_intelligence(
    fmt_family: str,
    status_state: str,
    status_summary: str,
    home_team: str,
    away_team: str,
    home_score: str,
    away_score: str,
    home_winner: bool,
    away_winner: bool,
    venue_name: str = "",
    form_adj: Optional[Dict[str, float]] = None,
    h2h_map: Optional[Dict[Tuple[str, str], Tuple[int, int]]] = None,
) -> Dict[str, Any]:
    """Compute unified multi-factor + DLS resource + H2H quantitative probabilities."""
    pitch_label, par_delta = _venue_context(venue_name)
    elo_h = _team_elo(home_team, form_adj)
    elo_a = _team_elo(away_team, form_adj)
    parsed_h = _parse_score_numbers(home_score)
    parsed_a = _parse_score_numbers(away_score)

    h2h_elo_delta = 0.0
    h2h_summary = ""
    if h2h_map and home_team and away_team:
        a, b = sorted([home_team, away_team])
        wa, wb = h2h_map.get((a, b), (0, 0))
        tot = wa + wb
        if tot > 0:
            wh = wa if home_team == a else wb
            w_away = tot - wh
            # Bayesian-shrunk H2H adjustment toward 50%
            h2h_rate = (wh + 1.5) / (tot + 3.0)
            h2h_elo_delta = (h2h_rate - 0.5) * 90.0
            h2h_summary = f"H2H {wh}-{w_away}"

    mkt_odds = None if os.environ.get("PYTEST_CURRENT_TEST") else lookup_match_odds(home_team, away_team)

    return predict_cricket_ensemble(
        fmt_family=fmt_family,
        status_state=status_state,
        status_summary=status_summary,
        home_team=home_team,
        away_team=away_team,
        elo_h=elo_h,
        elo_a=elo_a,
        pitch_label=pitch_label,
        par_delta=par_delta,
        parsed_h=parsed_h,
        parsed_a=parsed_a,
        home_winner=home_winner,
        away_winner=away_winner,
        h2h_elo_delta=h2h_elo_delta,
        h2h_summary=h2h_summary,
        market_odds=mkt_odds,
    )


def _parse_espn_event(
    ev: Dict[str, Any],
    league_obj: Dict[str, Any],
    form_adj: Optional[Dict[str, float]] = None,
    h2h_map: Optional[Dict[Tuple[str, str], Tuple[int, int]]] = None,
) -> Optional[Dict[str, Any]]:
    comp = (ev.get("competitions") or [{}])[0]
    competitors = comp.get("competitors") or []
    if len(competitors) < 2:
        return None

    home_c = next((c for c in competitors if c.get("homeAway") == "home"), competitors[0])
    away_c = next((c for c in competitors if c.get("homeAway") == "away"), competitors[1])

    home_team = (home_c.get("team") or {}).get("displayName") or (home_c.get("team") or {}).get("name") or "Home"
    away_team = (away_c.get("team") or {}).get("displayName") or (away_c.get("team") or {}).get("name") or "Away"
    home_logo = (home_c.get("team") or {}).get("logo") or ""
    away_logo = (away_c.get("team") or {}).get("logo") or ""
    home_score = str(home_c.get("score") or "").strip()
    away_score = str(away_c.get("score") or "").strip()
    home_winner = bool(home_c.get("winner"))
    away_winner = bool(away_c.get("winner"))

    status = ev.get("status") or {}
    status_type = status.get("type") or {}
    raw_state = str(status_type.get("state") or "pre").lower()
    if raw_state == "in":
        norm_status = "LIVE"
    elif raw_state == "post":
        norm_status = "FINISHED"
    else:
        norm_status = "SCHEDULED"

    status_detail = str(status_type.get("shortDetail") or status_type.get("description") or norm_status)
    status_summary = str(status.get("summary") or comp.get("note") or status_detail)

    league_id = str(league_obj.get("id") or "")
    league_name = str(league_obj.get("name") or "Cricket")
    league_abbr = str(league_obj.get("abbreviation") or league_name)

    fmt_family, fmt_label = _normalize_format(comp)
    scope = _classify_scope(league_name, comp, fmt_label)
    major_domestic = _is_major_domestic(league_name) if scope == "domestic" else False

    venue_obj = comp.get("venue") or {}
    venue_name = str(venue_obj.get("fullName") or "")
    venue_city = str((venue_obj.get("address") or {}).get("city") or "")
    venue_country = str((venue_obj.get("address") or {}).get("country") or "")

    intel = _compute_cricket_intelligence(
        fmt_family=fmt_family,
        status_state=raw_state,
        status_summary=status_summary,
        home_team=home_team,
        away_team=away_team,
        home_score=home_score,
        away_score=away_score,
        home_winner=home_winner,
        away_winner=away_winner,
        venue_name=venue_name,
        form_adj=form_adj,
        h2h_map=h2h_map,
    )

    return {
        "event_id": str(ev.get("id") or ""),
        "name": str(ev.get("name") or f"{home_team} vs {away_team}"),
        "start_time_utc": str(ev.get("date") or ""),
        "status": norm_status,
        "status_detail": status_detail,
        "status_summary": status_summary,
        "format": fmt_family,
        "format_label": fmt_label,
        "scope": scope,
        "is_major_domestic": major_domestic,
        "league": {
            "id": league_id,
            "name": league_name,
            "abbreviation": league_abbr,
        },
        "venue": {
            "name": venue_name,
            "city": venue_city,
            "country": venue_country,
        },
        "home_team": {
            "name": home_team,
            "short_name": (home_c.get("team") or {}).get("abbreviation") or home_team[:3].upper(),
            "logo": home_logo,
            "score": home_score,
            "winner": home_winner,
        },
        "away_team": {
            "name": away_team,
            "short_name": (away_c.get("team") or {}).get("abbreviation") or away_team[:3].upper(),
            "logo": away_logo,
            "score": away_score,
            "winner": away_winner,
        },
        "intelligence": intel,
    }


def fetch_cricket_matches(force_refresh: bool = False) -> List[Dict[str, Any]]:
    """Fetch and merge ESPN global cricket scorepanel + major tournament scoreboards."""
    now = time.time()
    has_live = any(m.get("status") == "LIVE" for m in (_CACHE.get("matches") or []))
    ttl = _LIVE_CACHE_TTL_SECONDS if has_live else _CACHE_TTL_SECONDS
    if not force_refresh and _CACHE["matches"] and (now - _CACHE["ts"] < ttl):
        return _CACHE["matches"]

    by_id: Dict[str, Dict[str, Any]] = {}
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        try:
            cnt = 0
            if os.path.exists(_CRICKET_DB_PATH):
                conn = sqlite3.connect(_CRICKET_DB_PATH, timeout=2)
                cnt = conn.execute("SELECT COUNT(*) FROM cricket_match_history WHERE status='FINISHED'").fetchone()[0]
                conn.close()
            if cnt < 40:
                backfill_cricket_history(days_back=21)
        except Exception:
            pass
    form_adj, h2h_map, form_l5 = _load_recent_form_and_h2h()

    # Warm market odds cache once in parallel before parsing events
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        from app.services.sports.cricket_odds import fetch_cricket_market_odds
        fetch_cricket_market_odds()

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=11) as pool:
        panel_future = pool.submit(_fetch_json, _ESPN_SCOREPANEL_URL, 5)
        board_futures = [pool.submit(_fetch_json, _ESPN_LEAGUE_SCOREBOARD_URL.format(league_id=lid), 2) for lid in _POLL_LEAGUE_IDS]
        panel = panel_future.result()
        boards = [bf.result() for bf in board_futures]

    if panel:
        for group in panel.get("scores", []) or []:
            league_obj = (group.get("leagues") or [{}])[0]
            for ev in group.get("events", []) or []:
                parsed = _parse_espn_event(ev, league_obj, form_adj=form_adj, h2h_map=h2h_map)
                if parsed and parsed["event_id"]:
                    parsed["home_team"]["form_l5"] = form_l5.get(parsed["home_team"]["name"], "—")
                    parsed["away_team"]["form_l5"] = form_l5.get(parsed["away_team"]["name"], "—")
                    by_id[parsed["event_id"]] = parsed

    for board in boards:
        if not board:
            continue
        league_obj = (board.get("leagues") or [{}])[0]
        for ev in board.get("events", []) or []:
            parsed = _parse_espn_event(ev, league_obj, form_adj=form_adj, h2h_map=h2h_map)
            if parsed and parsed["event_id"] and parsed["event_id"] not in by_id:
                parsed["home_team"]["form_l5"] = form_l5.get(parsed["home_team"]["name"], "—")
                parsed["away_team"]["form_l5"] = form_l5.get(parsed["away_team"]["name"], "—")
                by_id[parsed["event_id"]] = parsed

    # Sort: LIVE first, then SCHEDULED (soonest first), then FINISHED (latest first)
    status_rank = {"LIVE": 0, "SCHEDULED": 1, "FINISHED": 2}
    matches = sorted(
        by_id.values(),
        key=lambda m: (
            status_rank.get(m["status"], 3),
            0 if m["scope"] == "international" else 1,
            m["start_time_utc"],
        ),
    )

    if matches:
        _CACHE["matches"] = matches
        _CACHE["ts"] = now
        _persist_cricket_matches(matches)
        try:
            from app.services.sports.multisport_ledger import record_multisport_matches
            ledger_rows = []
            for m in matches:
                pred = m.get("prediction") or {}
                ht = m["home_team"]["name"]
                at = m["away_team"]["name"]
                ph = float(pred.get("home_win_prob") or 50.0)
                pa = float(pred.get("away_win_prob") or 50.0)
                side = "home" if ph >= pa else "away"
                prob = max(ph, pa)
                winner_name = ht if m["home_team"].get("winner") else (at if m["away_team"].get("winner") else "")
                ledger_rows.append({
                    "event_id": m["event_id"],
                    "league": (m.get("league") or {}).get("name", ""),
                    "fixture": m.get("name", f"{ht} vs {at}"),
                    "home_team": ht,
                    "away_team": at,
                    "start_time_utc": m.get("start_time_utc", ""),
                    "status": m.get("status", "UPCOMING"),
                    "home_score": m["home_team"].get("score"),
                    "away_score": m["away_team"].get("score"),
                    "winner_name": winner_name,
                    "predicted_side": side,
                    "predicted_pick": f"{ht if side == 'home' else at} Win",
                    "predicted_prob": prob,
                    "predicted_odds": round(max(1.04, (100.0 / max(5.0, prob)) * 0.95), 2),
                })
            record_multisport_matches("cricket", ledger_rows)
        except Exception:
            pass
    return matches or _CACHE["matches"]


def fetch_cricket_matches_for_date(
    date_str: Optional[str] = None,
    force_refresh: bool = False,
) -> List[Dict[str, Any]]:
    """Fetch Cricket matches for a specific YYYY-MM-DD date (or default live/today feed)."""
    if not date_str:
        return fetch_cricket_matches(force_refresh=force_refresh)

    compact = date_str.replace("-", "").strip()
    if len(compact) != 8 or not compact.isdigit():
        return fetch_cricket_matches(force_refresh=force_refresh)

    today_compact = datetime.now(timezone.utc).strftime("%Y%m%d")
    if compact == today_compact:
        return fetch_cricket_matches(force_refresh=force_refresh)

    now = time.time()
    cached = _DATE_CACHE.get(compact)
    date_has_live = bool(cached and any(m.get("status") == "LIVE" for m in (cached.get("matches") or [])))
    date_ttl = _LIVE_CACHE_TTL_SECONDS if date_has_live else 90
    if not force_refresh and cached and (now - cached["ts"] < date_ttl):
        return cached["matches"]

    form_adj, h2h_map, form_l5 = _load_recent_form_and_h2h()
    by_id: Dict[str, Dict[str, Any]] = {}
    panel = _fetch_json(f"{_ESPN_SCOREPANEL_URL}?dates={compact}", timeout=8)
    if panel:
        for group in panel.get("scores", []) or []:
            league_obj = (group.get("leagues") or [{}])[0]
            for ev in group.get("events", []) or []:
                parsed = _parse_espn_event(ev, league_obj, form_adj=form_adj, h2h_map=h2h_map)
                if parsed and parsed["event_id"]:
                    parsed["home_team"]["form_l5"] = form_l5.get(parsed["home_team"]["name"], "—")
                    parsed["away_team"]["form_l5"] = form_l5.get(parsed["away_team"]["name"], "—")
                    by_id[parsed["event_id"]] = parsed

    status_rank = {"LIVE": 0, "SCHEDULED": 1, "FINISHED": 2}
    matches = sorted(
        by_id.values(),
        key=lambda m: (
            status_rank.get(m["status"], 3),
            0 if m["scope"] == "international" else 1,
            m["start_time_utc"],
        ),
    )
    if matches:
        _persist_cricket_matches(matches)
    _DATE_CACHE[compact] = {"ts": now, "matches": matches}
    return matches


def query_cricket_matches(
    scope: str = "all",
    fmt: str = "all",
    status: str = "all",
    search: str = "",
    date_str: Optional[str] = None,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    all_matches = fetch_cricket_matches_for_date(date_str=date_str, force_refresh=force_refresh)

    filtered = []
    q = search.strip().lower()
    for m in all_matches:
        if scope == "international" and m["scope"] != "international":
            continue
        if scope == "domestic" and m["scope"] != "domestic":
            continue
        if scope == "major_domestic" and not (m["scope"] == "domestic" and m["is_major_domestic"]):
            continue
        if fmt != "all" and m["format"].upper() != fmt.upper():
            continue
        if status != "all" and m["status"].upper() != status.upper():
            continue
        if q:
            hay = " ".join([
                m["name"],
                m["league"]["name"],
                m["home_team"]["name"],
                m["away_team"]["name"],
                m["format_label"],
            ]).lower()
            if q not in hay:
                continue
        filtered.append(m)

    counts = {
        "total": len(all_matches),
        "live": sum(1 for m in all_matches if m["status"] == "LIVE"),
        "scheduled": sum(1 for m in all_matches if m["status"] == "SCHEDULED"),
        "finished": sum(1 for m in all_matches if m["status"] == "FINISHED"),
        "international": sum(1 for m in all_matches if m["scope"] == "international"),
        "domestic": sum(1 for m in all_matches if m["scope"] == "domestic"),
        "test": sum(1 for m in all_matches if m["format"] == "TEST"),
        "odi": sum(1 for m in all_matches if m["format"] == "ODI"),
        "t20": sum(1 for m in all_matches if m["format"] == "T20"),
        "t10": sum(1 for m in all_matches if m["format"] == "T10"),
    }

    return {
        "sport": "cricket",
        "provider": "espn_cricket_public",
        "counts": counts,
        "matches": filtered,
        "tournaments": get_cricket_tournaments(),
    }


def get_cricket_match_detail(event_id: str) -> Optional[Dict[str, Any]]:
    matches = fetch_cricket_matches()
    target = next((m for m in matches if m["event_id"] == str(event_id)), None)
    if target is None:
        for entry in _DATE_CACHE.values():
            target = next(
                (m for m in (entry.get("matches") or []) if m["event_id"] == str(event_id)),
                None,
            )
            if target is not None:
                break
    if target is None:
        return None

    ht = target["home_team"]["name"]
    at = target["away_team"]["name"]
    pitch_label, par_delta = _venue_context(target["venue"].get("name", ""))

    h2h_matches: List[Dict[str, Any]] = []
    home_recent: List[Dict[str, Any]] = []
    away_recent: List[Dict[str, Any]] = []
    home_splits = {"played": 0, "won": 0, "lost": 0, "win_pct": 0.0}
    away_splits = {"played": 0, "won": 0, "lost": 0, "win_pct": 0.0}
    league_table: List[Dict[str, Any]] = []

    if not os.environ.get("PYTEST_CURRENT_TEST") and os.path.exists(_CRICKET_DB_PATH):
        try:
            conn = sqlite3.connect(_CRICKET_DB_PATH, timeout=2)
            rows = conn.execute(
                """
                SELECT event_id, league_name, format, home_team, away_team, status, winner_name, start_time_utc
                FROM cricket_match_history
                WHERE (home_team IN (?, ?) OR away_team IN (?, ?)) AND event_id != ?
                ORDER BY start_time_utc DESC LIMIT 40
                """,
                (ht, at, ht, at, target["event_id"]),
            ).fetchall()
            lg_rows = conn.execute(
                """
                SELECT home_team, away_team, winner_name
                FROM cricket_match_history
                WHERE league_name = ? AND status = 'FINISHED'
                """,
                (target["league"]["name"],),
            ).fetchall()
            conn.close()
            for eid, lg, fmt, h, a, st, win, dt in rows:
                item = {
                    "event_id": eid,
                    "league": lg,
                    "format": fmt,
                    "home_team": h,
                    "away_team": a,
                    "status": st,
                    "winner": win,
                    "start_time_utc": dt,
                }
                if {h, a} == {ht, at}:
                    h2h_matches.append(item)
                if ht in (h, a) and len(home_recent) < 6:
                    home_recent.append(item)
                if at in (h, a) and len(away_recent) < 6:
                    away_recent.append(item)
                if st == "FINISHED" and win:
                    if h == ht:
                        home_splits["played"] += 1
                        if win == ht:
                            home_splits["won"] += 1
                        else:
                            home_splits["lost"] += 1
                    if a == at:
                        away_splits["played"] += 1
                        if win == at:
                            away_splits["won"] += 1
                        else:
                            away_splits["lost"] += 1

            # Build league/series table from finished matches in that league
            tbl: Dict[str, Dict[str, Any]] = {}
            for lh, la, lwin in lg_rows:
                for tname in (lh, la):
                    if tname not in tbl:
                        tbl[tname] = {"team_name": tname, "played": 0, "won": 0, "lost": 0, "points": 0}
                tbl[lh]["played"] += 1
                tbl[la]["played"] += 1
                if lwin == lh:
                    tbl[lh]["won"] += 1
                    tbl[lh]["points"] += 2
                    tbl[la]["lost"] += 1
                elif lwin == la:
                    tbl[la]["won"] += 1
                    tbl[la]["points"] += 2
                    tbl[lh]["lost"] += 1
                else:
                    tbl[lh]["points"] += 1
                    tbl[la]["points"] += 1
            for tname, row in tbl.items():
                row["is_home_team"] = tname == ht
                row["is_away_team"] = tname == at
                league_table.append(row)
            league_table.sort(key=lambda x: (x["points"], x["won"]), reverse=True)
            for idx, r in enumerate(league_table, start=1):
                r["rank"] = idx
        except Exception:
            pass

    if home_splits["played"] > 0:
        home_splits["win_pct"] = round((home_splits["won"] / home_splits["played"]) * 100.0, 1)
    if away_splits["played"] > 0:
        away_splits["win_pct"] = round((away_splits["won"] / away_splits["played"]) * 100.0, 1)

    summary_data = fetch_espn_match_summary(target["league"].get("id", ""), target["event_id"])
    micromarkets = compute_cricket_micromarkets(
        fmt_family=target["format"],
        status=target["status"],
        home_team=ht,
        away_team=at,
        pitch_label=pitch_label,
        par_delta=par_delta,
        parsed_h=_parse_score_numbers(target["home_team"].get("score", "")),
        parsed_a=_parse_score_numbers(target["away_team"].get("score", "")),
        summary_data=summary_data,
        home_form=target["home_team"].get("form_l5", ""),
        away_form=target["away_team"].get("form_l5", ""),
        home_splits=home_splits,
        away_splits=away_splits,
        h2h_matches=h2h_matches,
    )

    enriched = dict(target)
    enriched["venue_profile"] = {"pitch_label": pitch_label, "par_delta": par_delta}
    enriched["h2h_matches"] = h2h_matches[:8]
    enriched["home_recent_matches"] = home_recent
    enriched["away_recent_matches"] = away_recent
    enriched["home_splits"] = home_splits
    enriched["away_splits"] = away_splits
    enriched["league_table"] = league_table
    enriched["micromarkets"] = micromarkets
    return enriched


def _match_to_pick(m: Dict[str, Any]) -> Dict[str, Any]:
    """Convert a CricketMatch into a ranked betting pick with fair odds & outcome status."""
    intel = m["intelligence"]
    hp = float(intel["home_win_prob"])
    ap = float(intel["away_win_prob"])
    dp = float(intel["draw_prob"])

    if hp >= ap and hp >= dp:
        pick_side = "HOME"
        pick_label = f"{m['home_team']['name']} Win"
        prob = hp
    elif ap >= hp and ap >= dp:
        pick_side = "AWAY"
        pick_label = f"{m['away_team']['name']} Win"
        prob = ap
    else:
        pick_side = "DRAW"
        pick_label = "Match Draw"
        prob = dp

    prob_clamped = max(5.0, min(96.0, prob))
    fair_odds = round(100.0 / prob_clamped, 2)
    # Realistic market-shaded odds (~4% book margin)
    market_odds = round(max(1.04, fair_odds * 0.96), 2)

    outcome_status = "PENDING"
    if m["status"] == "FINISHED":
        if pick_side == "HOME":
            outcome_status = "WON" if m["home_team"]["winner"] else "LOST"
        elif pick_side == "AWAY":
            outcome_status = "WON" if m["away_team"]["winner"] else "LOST"
        else:
            outcome_status = "WON" if (not m["home_team"]["winner"] and not m["away_team"]["winner"]) else "LOST"

    tier = "HIGH" if prob_clamped >= 72.0 else ("MEDIUM" if prob_clamped >= 58.0 else "VALUE")
    return {
        "event_id": m["event_id"],
        "match_id": int(m["event_id"]) if m["event_id"].isdigit() else 0,
        "fixture": m["name"],
        "league": m["league"]["name"],
        "format": m["format"],
        "format_label": m["format_label"],
        "scope": m["scope"],
        "status": m["status"],
        "start_time_utc": m["start_time_utc"],
        "home_team": m["home_team"],
        "away_team": m["away_team"],
        "market": "Match Winner",
        "pick": pick_label,
        "pick_side": pick_side,
        "probability": round(prob_clamped, 1),
        "odds": market_odds,
        "fair_odds": fair_odds,
        "confidence_tier": tier,
        "tactical_edge": intel["tactical_edge"],
        "projected_total": intel["projected_total"],
        "model_basis": intel["model_basis"],
        "outcome_status": outcome_status,
        "status_summary": m["status_summary"],
    }


def _build_slip(
    slip_id: str,
    title: str,
    badge: str,
    description: str,
    picks: List[Dict[str, Any]],
    stake: str,
    source_tag: str = "TACTICX CRICKET AI",
) -> Optional[Dict[str, Any]]:
    if not picks:
        return None
    total_odds = 1.0
    win_prob = 1.0
    for p in picks:
        total_odds *= float(p["odds"])
        win_prob *= float(p["probability"]) / 100.0
    total_odds = round(total_odds, 2)
    win_prob_pct = round(win_prob * 100.0, 1)
    potential_10u = round(10.0 * total_odds, 1)

    statuses = {p["outcome_status"] for p in picks}
    if "LOST" in statuses:
        slip_outcome = "LOST"
    elif statuses == {"WON"}:
        slip_outcome = "WON"
    else:
        slip_outcome = "PENDING"

    formatted_picks = [
        {
            "match_id": p["match_id"],
            "fixture": p["fixture"],
            "league": f"{p['format_label']} · {p['league']}",
            "market": p["market"],
            "pick": p["pick"],
            "odds": p["odds"],
            "probability": round(p["probability"] / 100.0, 4),
            "ev_edge": p["tactical_edge"],
            "kickoff_utc": p["start_time_utc"],
            "home_logo": p["home_team"].get("logo") or "",
            "away_logo": p["away_team"].get("logo") or "",
            "outcome_status": p["outcome_status"],
            "live_score": (
                f"{p['home_team'].get('score') or '0'} vs {p['away_team'].get('score') or '0'}"
                if p["status"] in ("LIVE", "FINISHED")
                else ""
            ),
            "status": p["status"],
        }
        for p in picks
    ]

    return {
        "id": slip_id,
        "title": title,
        "badge": badge,
        "description": description,
        "source_tag": source_tag,
        "total_odds": total_odds,
        "win_probability": win_prob_pct,
        "recommended_stake": stake,
        "potential_return_10u": potential_10u,
        "ev_edge": f"10u -> {potential_10u}u return",
        "outcome_status": slip_outcome,
        "picks": formatted_picks,
    }


def get_cricket_predictions_and_slips(
    date_str: Optional[str] = None,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    matches = fetch_cricket_matches_for_date(date_str=date_str, force_refresh=force_refresh)
    all_picks = [_match_to_pick(m) for m in matches]

    active_picks = [p for p in all_picks if p["status"] in ("LIVE", "SCHEDULED")]
    live_picks = sorted(
        [p for p in active_picks if p["status"] == "LIVE"],
        key=lambda x: x["probability"],
        reverse=True,
    )
    high_prob_picks = sorted(
        active_picks,
        key=lambda x: x["probability"],
        reverse=True,
    )[:12]
    high_return_picks = sorted(
        [p for p in active_picks if 1.45 <= p["odds"] <= 4.50],
        key=lambda x: x["odds"],
        reverse=True,
    )[:10]
    settled_outcomes = [p for p in all_picks if p["status"] == "FINISHED"]
    won_count = sum(1 for p in settled_outcomes if p["outcome_status"] == "WON")
    settled_total = len(settled_outcomes)
    win_rate = round((won_count / settled_total) * 100.0, 1) if settled_total else 0.0

    # Build curated slips
    slips: List[Dict[str, Any]] = []

    banker_legs = sorted(active_picks, key=lambda x: x["probability"], reverse=True)[:3]
    s_banker = _build_slip(
        "cricket-banker-slip",
        "High-Probability Banker Treble",
        "High Possible Outcome",
        "Highest statistical & live-chase win probabilities across active cricket fixtures.",
        banker_legs,
        "2.5u",
    )
    if s_banker:
        slips.append(s_banker)

    # High Return Invest slip (targets higher combined multiplier)
    hr_candidates = sorted(
        [p for p in active_picks if p["odds"] >= 1.35],
        key=lambda x: x["odds"],
        reverse=True,
    )[:4]
    if len(hr_candidates) < 2:
        hr_candidates = active_picks[:4]
    s_high_return = _build_slip(
        "cricket-high-return-slip",
        "High-Return Value Accumulator",
        "High Return Invest",
        "Multi-leg accumulator targeting elevated payout multipliers across competitive matchups.",
        hr_candidates,
        "0.75u",
    )
    if s_high_return:
        slips.append(s_high_return)

    if live_picks:
        s_live = _build_slip(
            "cricket-live-edge-slip",
            "Live In-Play Momentum Slip",
            "Live In-Play Edge",
            "Real-time selections driven by live chase required run rate & wickets in hand.",
            live_picks[:3],
            "1.5u",
        )
        if s_live:
            slips.append(s_live)

    intl_legs = sorted(
        [p for p in active_picks if p["scope"] == "international"],
        key=lambda x: x["probability"],
        reverse=True,
    )[:3]
    if intl_legs:
        s_intl = _build_slip(
            "cricket-intl-slip",
            "International Formats Combo (Test / ODI / T20I)",
            "International",
            "Curated international selections across ICC qualifiers, bilateral tours & T20Is.",
            intl_legs,
            "1.5u",
        )
        if s_intl:
            slips.append(s_intl)

    return {
        "sport": "cricket",
        "summary": {
            "active_picks": len(active_picks),
            "live_edges": len(live_picks),
            "slips_count": len(slips),
            "settled_count": settled_total,
            "won_count": won_count,
            "win_rate_pct": win_rate,
        },
        "live_picks": live_picks,
        "high_probability_picks": high_prob_picks,
        "high_return_picks": high_return_picks,
        "curated_slips": slips,
        "settled_outcomes": settled_outcomes,
    }


_TOURNAMENT_TEAM_POOLS: Dict[str, List[Tuple[str, float]]] = {
    "icc_tests": [
        ("India", 1735), ("Australia", 1725), ("South Africa", 1685), ("England", 1675),
        ("New Zealand", 1665), ("Sri Lanka", 1615), ("Pakistan", 1595), ("West Indies", 1560),
        ("Bangladesh", 1545),
    ],
    "icc_odi": [
        ("India", 1740), ("Australia", 1715), ("South Africa", 1680), ("New Zealand", 1670),
        ("England", 1655), ("Pakistan", 1630), ("Sri Lanka", 1615), ("Afghanistan", 1605),
        ("Bangladesh", 1580), ("West Indies", 1575),
    ],
    "icc_t20i": [
        ("India", 1745), ("Australia", 1705), ("England", 1695), ("South Africa", 1680),
        ("West Indies", 1660), ("New Zealand", 1655), ("Afghanistan", 1635), ("Pakistan", 1620),
        ("Sri Lanka", 1605), ("Bangladesh", 1575),
    ],
    "ipl": [
        ("Mumbai Indians", 1685), ("Chennai Super Kings", 1680), ("Kolkata Knight Riders", 1690),
        ("Royal Challengers Bengaluru", 1665), ("Sunrisers Hyderabad", 1675), ("Rajasthan Royals", 1660),
        ("Gujarat Titans", 1650), ("Delhi Capitals", 1640), ("Lucknow Super Giants", 1635),
        ("Punjab Kings", 1625),
    ],
    "bbl": [
        ("Perth Scorchers", 1675), ("Brisbane Heat", 1660), ("Sydney Sixers", 1665),
        ("Adelaide Strikers", 1630), ("Hobart Hurricanes", 1635), ("Melbourne Stars", 1620),
        ("Sydney Thunder", 1615), ("Melbourne Renegades", 1605),
    ],
    "psl": [
        ("Islamabad United", 1665), ("Lahore Qalandars", 1655), ("Multan Sultans", 1660),
        ("Peshawar Zalmi", 1645), ("Quetta Gladiators", 1625), ("Karachi Kings", 1615),
    ],
    "sa20": [
        ("Sunrisers Eastern Cape", 1675), ("MI Cape Town", 1655), ("Paarl Royals", 1645),
        ("Durban's Super Giants", 1650), ("Joburg Super Kings", 1635), ("Pretoria Capitals", 1625),
    ],
    "ilt20": [
        ("MI Emirates", 1670), ("Desert Vipers", 1655), ("Dubai Capitals", 1645),
        ("Abu Dhabi Knight Riders", 1630), ("Sharjah Warriorz", 1625), ("Gulf Giants", 1640),
    ],
    "smat": [
        ("Mumbai", 1675), ("Baroda", 1660), ("Karnataka", 1655), ("Tamil Nadu", 1650),
        ("Punjab", 1645), ("Vidarbha", 1640), ("Delhi", 1630), ("Bengal", 1625),
    ],
    "sheffield_shield": [
        ("Western Australia", 1680), ("Victoria", 1655), ("New South Wales", 1645),
        ("Queensland", 1635), ("Tasmania", 1630), ("South Australia", 1615),
    ],
}


def simulate_cricket_tournament_futures(
    tournament_id: str = "ipl",
    n_sims: int = 400,
) -> Dict[str, Any]:
    """Monte Carlo Title Winner & Top-4 Playoff probabilities for Cricket tournaments."""
    import random

    tid = (tournament_id or "ipl").lower()
    tourney = next((t for t in CURATED_CRICKET_TOURNAMENTS if t.id == tid), None)
    if tourney is None:
        tourney = CURATED_CRICKET_TOURNAMENTS[4]  # IPL default
        tid = tourney.id

    # Gather recent live/finished match form from ESPN feed to adjust ratings dynamically
    recent_matches = fetch_cricket_matches()
    form_adj: Dict[str, float] = {}
    form_str: Dict[str, List[str]] = {}
    for m in recent_matches:
        for side in ("home_team", "away_team"):
            tname = m[side]["name"]
            if m["status"] == "FINISHED":
                won = bool(m[side]["winner"])
                form_adj[tname] = form_adj.get(tname, 0.0) + (22.0 if won else -14.0)
                form_str.setdefault(tname, []).append("W" if won else "L")

    pool = _TOURNAMENT_TEAM_POOLS.get(tid) or _TOURNAMENT_TEAM_POOLS["ipl"]
    # Also incorporate any live/recent teams discovered in that tournament's ESPN league_id
    discovered: Dict[str, float] = {name: rating for name, rating in pool}
    for m in recent_matches:
        if m["league"]["id"] == tourney.espn_league_id:
            for side in ("home_team", "away_team"):
                nm = m[side]["name"]
                if nm not in discovered:
                    discovered[nm] = _team_elo(nm)

    teams = []
    for name, base_r in discovered.items():
        adj = form_adj.get(name, 0.0)
        teams.append({
            "name": name,
            "rating": base_r + adj,
            "form_l5": "".join(form_str.get(name, [])[-5:]) or "—",
        })

    # Round-robin + playoffs Monte Carlo
    rng = random.Random(20261204 + sum(ord(c) for c in tid))
    n = len(teams)
    title_wins = {t["name"]: 0 for t in teams}
    top4_finishes = {t["name"]: 0 for t in teams}
    pts_accum = {t["name"]: 0.0 for t in teams}

    for _ in range(n_sims):
        sim_pts = {t["name"]: 0.0 for t in teams}
        for i in range(n):
            for j in range(i + 1, n):
                ta, tb = teams[i], teams[j]
                p_a = 1.0 / (1.0 + 10.0 ** ((tb["rating"] - ta["rating"]) / 400.0))
                if tourney.format == "TEST":
                    draw_p = 0.22
                    r = rng.random()
                    if r < p_a * (1.0 - draw_p):
                        sim_pts[ta["name"]] += 12.0
                    elif r < p_a * (1.0 - draw_p) + draw_p:
                        sim_pts[ta["name"]] += 4.0
                        sim_pts[tb["name"]] += 4.0
                    else:
                        sim_pts[tb["name"]] += 12.0
                else:
                    if rng.random() < p_a:
                        sim_pts[ta["name"]] += 2.0
                    else:
                        sim_pts[tb["name"]] += 2.0

        ordered = sorted(
            teams,
            key=lambda t: (sim_pts[t["name"]], t["rating"] + rng.uniform(-12, 12)),
            reverse=True,
        )
        for t in ordered[:4]:
            top4_finishes[t["name"]] += 1

        # Simulate Top-4 Knockout (1v4, 2v3, Final)
        if len(ordered) >= 4:
            sf1_p = 1.0 / (1.0 + 10.0 ** ((ordered[3]["rating"] - ordered[0]["rating"]) / 400.0))
            f1 = ordered[0] if rng.random() < sf1_p else ordered[3]
            sf2_p = 1.0 / (1.0 + 10.0 ** ((ordered[2]["rating"] - ordered[1]["rating"]) / 400.0))
            f2 = ordered[1] if rng.random() < sf2_p else ordered[2]
            fin_p = 1.0 / (1.0 + 10.0 ** ((f2["rating"] - f1["rating"]) / 400.0))
            champ = f1 if rng.random() < fin_p else f2
            title_wins[champ["name"]] += 1
        elif ordered:
            title_wins[ordered[0]["name"]] += 1

        for t in teams:
            pts_accum[t["name"]] += sim_pts[t["name"]]

    standings = []
    for t in teams:
        nm = t["name"]
        t_prob = round((title_wins[nm] / n_sims) * 100.0, 1)
        t4_prob = round((top4_finishes[nm] / n_sims) * 100.0, 1)
        proj_pts = round(pts_accum[nm] / n_sims, 1)
        if t_prob >= 18.0:
            best_out = f"Title Contender ({t_prob}%)"
        elif t4_prob >= 65.0:
            best_out = f"Playoff / Top-4 Lock ({t4_prob}%)"
        elif t4_prob >= 30.0:
            best_out = f"Top-4 Challenger ({t4_prob}%)"
        else:
            best_out = f"Outside Contention ({t4_prob}% Top-4)"

        standings.append({
            "team_name": nm,
            "title_prob": t_prob,
            "top4_prob": t4_prob,
            "projected_points": proj_pts,
            "strength_rating": round(t["rating"]),
            "form_l5": t["form_l5"],
            "best_outcome": best_out,
        })

    standings.sort(key=lambda x: (x["title_prob"], x["top4_prob"], x["projected_points"]), reverse=True)
    for idx, item in enumerate(standings, start=1):
        item["rank"] = idx

    available_tournaments = [
        {"id": t.id, "name": t.name, "short_name": t.short_name, "format": t.format, "scope": t.scope}
        for t in CURATED_CRICKET_TOURNAMENTS
        if t.id in _TOURNAMENT_TEAM_POOLS or t.scope == "international"
    ]

    return {
        "sport": "cricket",
        "tournament": {
            "id": tourney.id,
            "name": tourney.name,
            "format": tourney.format,
            "scope": tourney.scope,
        },
        "available_tournaments": available_tournaments,
        "simulations": n_sims,
        "champion_favorite": standings[0] if standings else None,
        "top4_locks": standings[:4],
        "standings": standings,
    }
