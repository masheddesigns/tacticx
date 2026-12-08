"""Live & scheduled Tennis (ATP & WTA) ingestion, detail & ledger recording."""
from __future__ import annotations

import json
import logging
import os
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.services.sports.registry import CURATED_TENNIS_TOURNAMENTS
from app.services.sports.tennis_ml import compute_tennis_prediction

logger = logging.getLogger(__name__)

_CACHE: Dict[str, Dict[str, Any]] = {}
_TTL = 90
_HEADERS = {"User-Agent": "TacticX-Tennis/1.0"}


def _fetch_json(url: str, timeout: float = 5.0) -> Optional[Dict[str, Any]]:
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return None
    try:
        req = urllib.request.Request(url, headers=_HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        logger.debug("Tennis ESPN fetch skipped (%s): %s", url, exc)
    return None


def _map_status(state: str) -> str:
    s = str(state or "").lower()
    if s == "in":
        return "LIVE"
    if s == "post":
        return "FINISHED"
    return "UPCOMING"


def _resolve_tz(tz_name: Optional[str]) -> timezone | ZoneInfo:
    if not tz_name or tz_name.upper() == "IST":
        return timezone(timedelta(hours=5, minutes=30))
    if tz_name.upper() == "UTC":
        return timezone.utc
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return timezone(timedelta(hours=5, minutes=30))


def fetch_tennis_matches(
    tour: Optional[str] = "all",
    status: Optional[str] = "all",
    date: Optional[str] = None,
    tz: Optional[str] = "IST",
) -> Dict[str, Any]:
    """Fetch live & upcoming ATP/WTA tennis matches from ESPN Tennis Scoreboard."""
    tzinfo = _resolve_tz(tz)
    date_param = f"?dates={date.replace('-', '')}" if date else ""
    cache_key = f"tn:{tour or 'all'}:{date or 'today'}"
    now = time.time()
    cached = _CACHE.get(cache_key)
    if cached and (now - cached["ts"] < _TTL):
        all_matches = cached["matches"]
    else:
        all_matches = []
        for t in CURATED_TENNIS_TOURNAMENTS:
            if tour and tour.lower() not in ("all", t.key, t.espn_slug):
                continue
            raw = _fetch_json(f"https://site.api.espn.com/apis/site/v2/sports/tennis/{t.espn_slug}/scoreboard{date_param}")
            if not raw:
                continue
            for ev in raw.get("events") or []:
                t_name = ev.get("name") or t.name
                for grp in ev.get("groupings") or []:
                    g_label = ((grp.get("grouping") or {}).get("displayName")) or "Singles"
                    if "doubles" in g_label.lower():
                        continue  # Focus on Singles matches cleanly
                    for comp in grp.get("competitions") or []:
                        cid = str(comp.get("id") or "")
                        comps = comp.get("competitors") or []
                        if not cid or len(comps) < 2:
                            continue
                        c_a, c_b = comps[0], comps[1]
                        ath_a = c_a.get("athlete") or {}
                        ath_b = c_b.get("athlete") or {}
                        pa_name = ath_a.get("displayName") or "Player 1"
                        pb_name = ath_b.get("displayName") or "Player 2"
                        if pa_name == "TBD" and pb_name == "TBD":
                            continue

                        st_obj = comp.get("status") or {}
                        st_type = st_obj.get("type") or {}
                        m_status = _map_status(st_type.get("state", "pre"))
                        st_detail = st_type.get("shortDetail") or st_type.get("detail") or ""

                        sets_a = [int(ls.get("value") or 0) for ls in (c_a.get("linescores") or [])]
                        sets_b = [int(ls.get("value") or 0) for ls in (c_b.get("linescores") or [])]
                        win_side = "home" if c_a.get("winner") else ("away" if c_b.get("winner") else None)

                        pred = compute_tennis_prediction(
                            tour=t_name,
                            surface="Hard",
                            status=m_status,
                            player_a=pa_name,
                            player_b=pb_name,
                            sets_a=sets_a,
                            sets_b=sets_b,
                            winner_side=win_side,
                        )

                        all_matches.append({
                            "event_id": cid,
                            "name": f"{pa_name} vs {pb_name}",
                            "tournament": t_name,
                            "round": g_label,
                            "start_time_utc": comp.get("date") or ev.get("date") or "",
                            "status": m_status,
                            "status_detail": st_detail,
                            "league": {
                                "key": t.key,
                                "slug": t.espn_slug,
                                "name": t_name,
                                "short_name": t.short_name,
                            },
                            "home_team": {
                                "name": pa_name,
                                "short_name": (ath_a.get("shortName") or pa_name[:3].upper()),
                                "logo": ((ath_a.get("flag") or {}).get("href")) or "",
                                "sets": sets_a,
                                "winner": bool(c_a.get("winner")),
                            },
                            "away_team": {
                                "name": pb_name,
                                "short_name": (ath_b.get("shortName") or pb_name[:3].upper()),
                                "logo": ((ath_b.get("flag") or {}).get("href")) or "",
                                "sets": sets_b,
                                "winner": bool(c_b.get("winner")),
                            },
                            "prediction": pred,
                        })
        _CACHE[cache_key] = {"ts": now, "matches": all_matches}

    filtered = list(all_matches)
    if date:
        date_filtered = []
        for m in filtered:
            st = m.get("start_time_utc") or ""
            if not st:
                continue
            try:
                dt = datetime.fromisoformat(st.replace("Z", "+00:00")).astimezone(tzinfo)
                if dt.strftime("%Y-%m-%d") == date:
                    date_filtered.append(m)
            except Exception:
                pass
        filtered = date_filtered

    if status and status.upper() != "ALL":
        st_u = status.upper()
        filtered = [m for m in filtered if m["status"] == st_u]

    order_map = {"LIVE": 0, "UPCOMING": 1, "FINISHED": 2}
    filtered.sort(key=lambda x: (order_map.get(x["status"], 3), x.get("start_time_utc") or ""))

    if filtered:
        try:
            from app.services.sports.multisport_ledger import record_multisport_matches
            ledger_rows = []
            for m in filtered:
                w = (m.get("prediction") or {}).get("winner") or {}
                ht = m["home_team"]["name"]
                at = m["away_team"]["name"]
                ph = float(w.get("home_prob") or 50.0)
                pa = float(w.get("away_prob") or 50.0)
                side = "home" if ph >= pa else "away"
                winner_name = ht if m["home_team"].get("winner") else (at if m["away_team"].get("winner") else "")
                ledger_rows.append({
                    "event_id": m["event_id"],
                    "league": m["tournament"],
                    "fixture": m["name"],
                    "home_team": ht,
                    "away_team": at,
                    "start_time_utc": m.get("start_time_utc", ""),
                    "status": m["status"],
                    "home_score": " ".join(str(x) for x in m["home_team"]["sets"]) if m["home_team"]["sets"] else None,
                    "away_score": " ".join(str(x) for x in m["away_team"]["sets"]) if m["away_team"]["sets"] else None,
                    "winner_name": winner_name,
                    "predicted_side": side,
                    "predicted_pick": f"{ht if side == 'home' else at} Win",
                    "predicted_prob": max(ph, pa),
                    "predicted_odds": w.get("home_odds") if side == "home" else w.get("away_odds"),
                })
            record_multisport_matches("tennis", ledger_rows)
        except Exception:
            pass

    return {
        "sport": "tennis",
        "count": len(filtered),
        "live_count": sum(1 for m in filtered if m["status"] == "LIVE"),
        "matches": filtered,
    }


def get_tennis_match_detail(event_id: str) -> Optional[Dict[str, Any]]:
    for c in _CACHE.values():
        for m in c.get("matches") or []:
            if m["event_id"] == event_id:
                return m
    res = fetch_tennis_matches()
    for m in res.get("matches") or []:
        if m["event_id"] == event_id:
            return m
    return None
