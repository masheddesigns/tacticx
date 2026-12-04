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

from app.services.sports.registry import CURATED_CRICKET_TOURNAMENTS, get_cricket_tournaments

logger = logging.getLogger(__name__)

_ESPN_SCOREPANEL_URL = "https://site.api.espn.com/apis/site/v2/sports/cricket/scorepanel"
_ESPN_LEAGUE_SCOREBOARD_URL = "https://site.api.espn.com/apis/site/v2/sports/cricket/{league_id}/scoreboard"

# Major leagues to poll in addition to the global scorepanel so key tournaments stay visible
_POLL_LEAGUE_IDS = ("8048", "8044", "8679", "21258", "20921", "8661", "8043", "21185", "21320")

_CACHE_TTL_SECONDS = 45
_CACHE: Dict[str, Any] = {"ts": 0.0, "matches": []}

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


def _load_recent_form_elo() -> Dict[str, float]:
    if os.environ.get("PYTEST_CURRENT_TEST") or not os.path.exists(_CRICKET_DB_PATH):
        return {}
    try:
        conn = sqlite3.connect(_CRICKET_DB_PATH, timeout=2)
        rows = conn.execute(
            "SELECT home_team, away_team, winner_name FROM cricket_match_history WHERE status='FINISHED' ORDER BY updated_at DESC LIMIT 200"
        ).fetchall()
        conn.close()
        adj: Dict[str, float] = {}
        for ht, at, w in rows:
            if w == ht:
                adj[ht] = adj.get(ht, 0.0) + 12.0
                adj[at] = adj.get(at, 0.0) - 8.0
            elif w == at:
                adj[at] = adj.get(at, 0.0) + 12.0
                adj[ht] = adj.get(ht, 0.0) - 8.0
        return {k: max(-45.0, min(45.0, v)) for k, v in adj.items()}
    except Exception:
        return {}


def _venue_context(venue_name: str) -> Tuple[str, int]:
    low = (venue_name or "").lower()
    for key, (pitch_label, par_delta) in _VENUE_PROFILES.items():
        if key in low:
            return pitch_label, par_delta
    return "Balanced Pitch", 0


def _team_elo(name: str, form_adj: Optional[Dict[str, float]] = None) -> float:
    low = name.lower().strip()
    base = None
    for key, val in _TEAM_PRIOR_ELO.items():
        if key in low:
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
) -> Dict[str, Any]:
    """Compute multi-factor quantitative win/draw probabilities and projected totals."""
    pitch_label, par_delta = _venue_context(venue_name)
    elo_h = _team_elo(home_team, form_adj) + 18.0  # slight home/venue familiarity
    elo_a = _team_elo(away_team, form_adj)
    diff = (elo_h - elo_a) / 400.0
    prior_h = 1.0 / (1.0 + 10.0 ** (-diff))

    draw_prob = 0.0
    if fmt_family == "TEST":
        draw_prob = 0.24
        home_prob = prior_h * (1.0 - draw_prob)
        away_prob = (1.0 - prior_h) * (1.0 - draw_prob)
    else:
        home_prob = prior_h
        away_prob = 1.0 - prior_h

    tactical_edge = (
        f"{home_team} edge ({pitch_label})"
        if home_prob >= away_prob
        else f"{away_team} edge ({pitch_label})"
    )
    if fmt_family == "T20":
        lo, hi = 166 + par_delta, 180 + par_delta
        projected_total = f"{lo}-{hi} ({pitch_label})"
    elif fmt_family == "ODI":
        lo, hi = 272 + par_delta, 292 + par_delta
        projected_total = f"{lo}-{hi} ({pitch_label})"
    else:
        projected_total = f"340-390 ({pitch_label})"
    model_basis = f"{fmt_family} Multi-Factor Elo + Form + Pitch"

    if status_state == "post":
        if home_winner:
            home_prob, away_prob, draw_prob = 1.0, 0.0, 0.0
            tactical_edge = f"{home_team} verified winner"
        elif away_winner:
            home_prob, away_prob, draw_prob = 0.0, 1.0, 0.0
            tactical_edge = f"{away_team} verified winner"
        else:
            if fmt_family == "TEST":
                home_prob, away_prob, draw_prob = 0.0, 0.0, 1.0
                tactical_edge = "Match drawn / no result"
            else:
                home_prob, away_prob, draw_prob = 0.5, 0.5, 0.0
                tactical_edge = status_summary or "Match tied / no result"
        model_basis = "Verified Final Result"
    elif status_state == "in":
        parsed_h = _parse_score_numbers(home_score)
        parsed_a = _parse_score_numbers(away_score)
        max_overs = 20.0 if fmt_family == "T20" else (50.0 if fmt_family == "ODI" else 90.0)

        # Detect active chase (either side has a target)
        chaser = None
        if parsed_h and parsed_h[3]:
            chaser = ("home", parsed_h)
        elif parsed_a and parsed_a[3]:
            chaser = ("away", parsed_a)

        if chaser is not None:
            side, (runs, wkts, overs, target) = chaser
            need = max(0, target - runs)
            ov_used = overs if overs is not None else max_overs * 0.5
            balls_left = max(1, int(round((max_overs - ov_used) * 6)))
            rrr = (need * 6.0) / balls_left
            wkts_left = max(0, 10 - wkts)
            par_rrr = 8.4 if fmt_family == "T20" else (5.8 if fmt_family == "ODI" else 3.6)
            # Logistic chase win probability from RRR pressure & wickets in hand
            z = (par_rrr - rrr) * 0.48 + (wkts_left - 5) * 0.28 + (prior_h - 0.5 if side == "home" else 0.5 - prior_h) * 0.9
            p_chase = max(0.03, min(0.97, 1.0 / (1.0 + math.exp(-z))))
            if fmt_family == "TEST":
                draw_prob = max(0.05, min(0.35, 0.18 - (10 - wkts_left) * 0.015))
                if side == "home":
                    home_prob = p_chase * (1.0 - draw_prob)
                    away_prob = (1.0 - p_chase) * (1.0 - draw_prob)
                else:
                    away_prob = p_chase * (1.0 - draw_prob)
                    home_prob = (1.0 - p_chase) * (1.0 - draw_prob)
            else:
                if side == "home":
                    home_prob, away_prob = p_chase, 1.0 - p_chase
                else:
                    away_prob, home_prob = p_chase, 1.0 - p_chase
            chasing_name = home_team if side == "home" else away_team
            tactical_edge = f"{chasing_name} chase RRR {rrr:.2f} ({wkts_left} wkts left)"
            projected_total = f"Target {target}"
            model_basis = f"Live {fmt_family} Chase Win-Prob Model"
        elif parsed_h or parsed_a:
            # 1st innings live projection
            active_side = "home" if (parsed_h and not parsed_a) else ("away" if (parsed_a and not parsed_h) else "home")
            runs, wkts, overs, _ = parsed_h if active_side == "home" else parsed_a  # type: ignore[misc]
            ov = max(1.0, overs or 6.0)
            crr = runs / ov
            if fmt_family in ("T20", "ODI"):
                rem_ov = max(0.0, max_overs - ov)
                wkts_factor = max(0.55, 1.08 - wkts * 0.055)
                proj = int(round(runs + rem_ov * crr * wkts_factor))
                projected_total = f"Proj {proj} ({crr:.2f} RPO)"
            else:
                projected_total = f"{runs}/{wkts} ({crr:.2f} RPO)"
            model_basis = f"Live {fmt_family} Run-Rate & Wickets Model"
            tactical_edge = f"Live CRR {crr:.2f} · {10 - wkts} wkts in hand"

    return {
        "home_win_prob": round(home_prob * 100.0, 1),
        "away_win_prob": round(away_prob * 100.0, 1),
        "draw_prob": round(draw_prob * 100.0, 1),
        "projected_total": projected_total,
        "tactical_edge": tactical_edge,
        "model_basis": model_basis,
    }


def _parse_espn_event(
    ev: Dict[str, Any],
    league_obj: Dict[str, Any],
    form_adj: Optional[Dict[str, float]] = None,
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
    if not force_refresh and _CACHE["matches"] and (now - _CACHE["ts"] < _CACHE_TTL_SECONDS):
        return _CACHE["matches"]

    by_id: Dict[str, Dict[str, Any]] = {}
    form_adj = _load_recent_form_elo()

    panel = _fetch_json(_ESPN_SCOREPANEL_URL)
    if panel:
        for group in panel.get("scores", []) or []:
            league_obj = (group.get("leagues") or [{}])[0]
            for ev in group.get("events", []) or []:
                parsed = _parse_espn_event(ev, league_obj, form_adj=form_adj)
                if parsed and parsed["event_id"]:
                    by_id[parsed["event_id"]] = parsed

    for lid in _POLL_LEAGUE_IDS:
        board = _fetch_json(_ESPN_LEAGUE_SCOREBOARD_URL.format(league_id=lid), timeout=5)
        if not board:
            continue
        league_obj = (board.get("leagues") or [{}])[0]
        for ev in board.get("events", []) or []:
            parsed = _parse_espn_event(ev, league_obj, form_adj=form_adj)
            if parsed and parsed["event_id"] and parsed["event_id"] not in by_id:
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
    return matches or _CACHE["matches"]


def query_cricket_matches(
    scope: str = "all",
    fmt: str = "all",
    status: str = "all",
    search: str = "",
    force_refresh: bool = False,
) -> Dict[str, Any]:
    all_matches = fetch_cricket_matches(force_refresh=force_refresh)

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
    for m in matches:
        if m["event_id"] == str(event_id):
            return m
    return None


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


def get_cricket_predictions_and_slips(force_refresh: bool = False) -> Dict[str, Any]:
    matches = fetch_cricket_matches(force_refresh=force_refresh)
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
