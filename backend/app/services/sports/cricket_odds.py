"""Live Cricket bookmaker odds fetcher & Shin-stripped market consensus (The Odds API)."""
from __future__ import annotations

import json
import logging
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from app.config import get_settings
from app.services.predictions.unified_engine import shin_implied_probabilities

logger = logging.getLogger(__name__)

_CRICKET_ODDS_SPORTS = (
    "cricket_odi",
    "cricket_test_match",
    "cricket_big_bash",
    "cricket_ipl",
    "cricket_international_t20",
)

_ODDS_CACHE_TTL = 300  # 5 minutes to preserve API quota
_ODDS_CACHE: Dict[str, Any] = {"ts": 0.0, "by_pair": {}}


def _norm_team(name: str) -> str:
    return "".join(ch for ch in (name or "").lower() if ch.isalnum())


def fetch_cricket_market_odds(force_refresh: bool = False) -> Dict[Tuple[str, str], Dict[str, Any]]:
    """Fetch live bookmaker h2h odds for active cricket sports and return Shin-stripped consensus."""
    now = time.time()
    if not force_refresh and _ODDS_CACHE["by_pair"] and (now - _ODDS_CACHE["ts"] < _ODDS_CACHE_TTL):
        return _ODDS_CACHE["by_pair"]

    settings = get_settings()
    api_key = getattr(settings, "ODDS_API_KEY", "") or ""
    if not api_key:
        return _ODDS_CACHE["by_pair"]

    by_pair: Dict[Tuple[str, str], Dict[str, Any]] = {}
    from concurrent.futures import ThreadPoolExecutor

    def _fetch_one(sport_key: str):
        url = (
            f"https://api.the-odds-api.com/v4/sports/{sport_key}/odds/"
            f"?apiKey={api_key}&regions=uk,eu,au&markets=h2h"
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TacticX-Odds/1.0"})
            with urllib.request.urlopen(req, timeout=5) as resp:
                if resp.status == 200:
                    return sport_key, json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            logger.debug("Cricket odds fetch skipped for %s: %s", sport_key, exc)
        return sport_key, []

    with ThreadPoolExecutor(max_workers=5) as pool:
        fetched = list(pool.map(_fetch_one, _CRICKET_ODDS_SPORTS))

    for sport_key, events in fetched:

        for ev in events or []:
            ht = ev.get("home_team", "")
            at = ev.get("away_team", "")
            bookmakers = ev.get("bookmakers") or []
            if not ht or not at or not bookmakers:
                continue

            home_prices: List[float] = []
            away_prices: List[float] = []
            draw_prices: List[float] = []
            bm_names: List[str] = []

            for bm in bookmakers:
                bm_names.append(bm.get("title", bm.get("key", "")))
                for mkt in bm.get("markets", []):
                    if mkt.get("key") != "h2h":
                        continue
                    for out in mkt.get("outcomes", []):
                        nm = out.get("name", "")
                        pr = float(out.get("price") or 0.0)
                        if pr <= 1.01:
                            continue
                        if _norm_team(nm) == _norm_team(ht):
                            home_prices.append(pr)
                        elif _norm_team(nm) == _norm_team(at):
                            away_prices.append(pr)
                        elif "draw" in nm.lower() or "tie" in nm.lower():
                            draw_prices.append(pr)

            if not home_prices or not away_prices:
                continue

            avg_h = round(sum(home_prices) / len(home_prices), 2)
            avg_a = round(sum(away_prices) / len(away_prices), 2)
            avg_d = round(sum(draw_prices) / len(draw_prices), 2) if draw_prices else None

            if avg_d and avg_d > 1.01:
                sh, sd, sa = shin_implied_probabilities((avg_h, avg_d, avg_a))
            else:
                # 2-way Shin / normalized implied prob
                inv_h, inv_a = 1.0 / avg_h, 1.0 / avg_a
                tot = inv_h + inv_a
                sh, sd, sa = inv_h / tot, 0.0, inv_a / tot

            key = tuple(sorted((_norm_team(ht), _norm_team(at))))
            by_pair[key] = {
                "home_team": ht,
                "away_team": at,
                "home_odds": avg_h,
                "away_odds": avg_a,
                "draw_odds": avg_d,
                "shin_home_prob": round(sh * 100.0, 1),
                "shin_away_prob": round(sa * 100.0, 1),
                "shin_draw_prob": round(sd * 100.0, 1),
                "bookmakers_count": len(bm_names),
                "bookmakers_sample": bm_names[:4],
                "sport_key": sport_key,
            }

    if by_pair:
        _ODDS_CACHE["by_pair"] = by_pair
        _ODDS_CACHE["ts"] = now
    return by_pair or _ODDS_CACHE["by_pair"]


def lookup_match_odds(home_team: str, away_team: str) -> Optional[Dict[str, Any]]:
    by_pair = fetch_cricket_market_odds()
    if not by_pair:
        return None
    nh, na = _norm_team(home_team), _norm_team(away_team)
    key = tuple(sorted((nh, na)))
    entry = by_pair.get(key)
    if not entry:
        return None
    # Align home/away orientation if bookmaker listed teams in reverse order
    if _norm_team(entry["home_team"]) == nh:
        return entry
    return {
        **entry,
        "home_team": home_team,
        "away_team": away_team,
        "home_odds": entry["away_odds"],
        "away_odds": entry["home_odds"],
        "shin_home_prob": entry["shin_away_prob"],
        "shin_away_prob": entry["shin_home_prob"],
    }
