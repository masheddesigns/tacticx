"""Cross-Competition Club Match History & Head-to-Head (H2H) Intelligence Service.

Combines authoritative local DB results across all tracked leagues & domestic cups
with live ESPN multi-season schedules (`leagues + cups + UCL/UEL/Supercopa + Friendlies`)
so every club and fixture shows complete all-competitions match history and H2H records.
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import re
import ssl
import threading
import time
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.db.models.core import League, Match, MatchStatistic, Team
from app.db.models.enums import MatchStatus
from app.services.features.prophitbet import _as_utc
from app.services.match_progression import _norm_team, _teams_match

_HIST_CACHE_LOCK = threading.Lock()
_HIST_CACHE: Dict[str, Tuple[float, Any]] = {}
_CACHE_TTL_SECONDS = 1800.0  # 30m cache for ESPN historical schedules


def _get_cached(key: str) -> Optional[Any]:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return None
    now = time.monotonic()
    with _HIST_CACHE_LOCK:
        hit = _HIST_CACHE.get(key)
        if hit and (now - hit[0]) < _CACHE_TTL_SECONDS:
            return hit[1]
    return None


def _set_cached(key: str, val: Any) -> Any:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return val
    with _HIST_CACHE_LOCK:
        _HIST_CACHE[key] = (time.monotonic(), val)
    return val


def _extract_espn_team_id(team: Team) -> Optional[str]:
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
    if m:
        return m.group(1)
    return None


_COMP_ALIAS_MAP: Dict[str, str] = {
    "english premier league": "Premier League",
    "spanish laliga": "La Liga",
    "spanish primera división": "La Liga",
    "italian serie a": "Serie A",
    "german bundesliga": "Bundesliga",
    "french ligue 1": "Ligue 1",
    "spanish copa del rey": "Copa del Rey",
    "german dfb-pokal": "DFB-Pokal",
    "italian coppa italia": "Coppa Italia",
    "copa do brasil": "Copa do Brasil",
    "brazilian serie a": "Brasileirão Série A",
    "argentine liga profesional": "Liga Profesional Argentina",
    "saudi pro league": "Saudi Pro League",
    "roshn saudi league": "Saudi Pro League",
    "afc champions league elite": "AFC Champions League Elite",
    "afc champions league": "AFC Champions League Elite",
    "afc champions league two": "AFC Champions League Two",
    "afc cup": "AFC Champions League Two",
    "japanese j.league": "Japanese J.League",
    "j1 league": "Japanese J.League",
    "j.league": "Japanese J.League",
}


def _canonical_comp_name(name: str) -> str:
    low = (name or "").strip().lower()
    return _COMP_ALIAS_MAP.get(low, (name or "Competition").strip())


def _classify_competition_group(name: str, slug: str = "") -> str:
    txt = f"{name} {slug}".lower()
    if any(k in txt for k in ("champions league", "europa", "conference", "libertadores", "sudamericana", "uefa.", "concacaf", "acl_", "afc.")):
        return "CONTINENTAL"
    if any(k in txt for k in ("cup", "copa", "pokal", "coppa", "coupe", "shield", "supercopa", "trofeo", "trophy", "fa ", "efl")):
        return "CUP"
    if any(k in txt for k in ("friendly", "friendlies", "club.friendly", "pre-season")):
        return "FRIENDLY"
    return "LEAGUE"


def _fetch_espn_schedule_season(espn_id: str, season: Optional[int] = None) -> List[Dict[str, Any]]:
    suffix = f"?season={season}" if season else ""
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/{espn_id}/schedule{suffix}"
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=7, context=ctx) as resp:
            data = json.loads(resp.read().decode())
            return data.get("events") or []
    except Exception:
        return []


def _fetch_espn_team_all_schedules(espn_id: str) -> List[Dict[str, Any]]:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return []
    ck = f"espn_sched_{espn_id}"
    cached = _get_cached(ck)
    if cached is not None:
        return cached

    raw_events: List[Dict[str, Any]] = []
    cur_year = datetime.now(timezone.utc).year
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        futs = [
            pool.submit(_fetch_espn_schedule_season, espn_id, None),
            pool.submit(_fetch_espn_schedule_season, espn_id, cur_year - 1),
        ]
        for f in concurrent.futures.as_completed(futs, timeout=9):
            try:
                raw_events.extend(f.result())
            except Exception:
                pass

    parsed: List[Dict[str, Any]] = []
    seen_eids: set[str] = set()
    for ev in raw_events:
        eid = str(ev.get("id") or "")
        if not eid or eid in seen_eids:
            continue
        seen_eids.add(eid)
        comps = ev.get("competitions") or []
        if not comps:
            continue
        comp = comps[0]
        st = (comp.get("status") or {}).get("type") or {}
        completed = bool(st.get("completed")) or st.get("name") in ("STATUS_FULL_TIME", "STATUS_FINAL_AET", "STATUS_FINAL_PEN")
        if not completed:
            continue

        cs = comp.get("competitors") or []
        if len(cs) != 2:
            continue
        hc = next((c for c in cs if c.get("homeAway") == "home"), cs[0])
        ac = next((c for c in cs if c.get("homeAway") == "away"), cs[1])
        ht_info = hc.get("team") or {}
        at_info = ac.get("team") or {}
        h_name = ht_info.get("displayName") or ht_info.get("name") or "Home"
        a_name = at_info.get("displayName") or at_info.get("name") or "Away"
        try:
            hs = int(float((hc.get("score") or {}).get("value")))
            as_ = int(float((ac.get("score") or {}).get("value")))
        except (TypeError, ValueError):
            continue

        lg = ev.get("league") or {}
        comp_name = _canonical_comp_name(lg.get("name") or lg.get("shortName") or "Competition")
        comp_slug = lg.get("slug") or lg.get("midsizeName") or ""
        h_logo = (ht_info.get("logos") or [{}])[0].get("href") or ht_info.get("logo") or ""
        a_logo = (at_info.get("logos") or [{}])[0].get("href") or at_info.get("logo") or ""

        parsed.append({
            "source": "espn",
            "espn_event_id": eid,
            "date": str(ev.get("date") or ""),
            "competition": comp_name,
            "competition_code": (comp_slug or comp_name).upper(),
            "competition_group": _classify_competition_group(comp_name, comp_slug),
            "home_team": h_name,
            "away_team": a_name,
            "home_espn_id": str(ht_info.get("id") or ""),
            "away_espn_id": str(at_info.get("id") or ""),
            "home_logo": h_logo,
            "away_logo": a_logo,
            "home_score": hs,
            "away_score": as_,
        })

    parsed.sort(key=lambda x: x["date"], reverse=True)
    return _set_cached(ck, parsed)


def cache_espn_summary_h2h_payload(espn_event_id: str, payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Parse ESPN event summary headToHeadGames block and warm H2H cache to prevent duplicate fetches."""
    out: List[Dict[str, Any]] = []
    for blk in payload.get("headToHeadGames") or []:
        for g in blk.get("events") or []:
            at_vs = g.get("atVs") or ""
            opp_name = ((g.get("opponent") or {}).get("displayName") or "").strip()
            score_txt = str(g.get("score") or "").strip()
            m_sc = re.search(r"(\d+)\s*[-:]\s*(\d+)", score_txt)
            if not m_sc or not opp_name:
                continue
            out.append({
                "espn_event_id": str(g.get("id") or ""),
                "date": str(g.get("gameDate") or ""),
                "competition": str(g.get("leagueName") or g.get("competitionName") or "Official Clash"),
                "score_txt": score_txt,
                "s1": int(m_sc.group(1)),
                "s2": int(m_sc.group(2)),
                "team_name": ((blk.get("team") or {}).get("displayName") or "").strip(),
                "opp_name": opp_name,
                "at_vs": at_vs,
            })
    if espn_event_id:
        _set_cached(f"espn_h2h_{espn_event_id}", out)
    return out


def _fetch_espn_summary_h2h(espn_event_id: str) -> List[Dict[str, Any]]:
    if not espn_event_id or "PYTEST_CURRENT_TEST" in os.environ:
        return []
    ck = f"espn_h2h_{espn_event_id}"
    cached = _get_cached(ck)
    if cached is not None:
        return cached

    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={espn_event_id}"
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=7, context=ctx) as resp:
            d = json.loads(resp.read().decode())
            return cache_espn_summary_h2h_payload(espn_event_id, d)
    except Exception:
        return _set_cached(ck, [])


def _aggregate_matches_for_team(
    team_name: str,
    team_espn_id: Optional[str],
    records: List[Dict[str, Any]],
) -> Dict[str, Any]:
    comp_buckets: Dict[str, Dict[str, Any]] = {}
    items: List[Dict[str, Any]] = []
    wins = draws = losses = gf = ga = btts = o15 = o25 = cs = 0

    for r in records:
        hs = r.get("home_score")
        as_ = r.get("away_score")
        if hs is None or as_ is None:
            continue

        is_home = False
        if team_espn_id and r.get("home_espn_id") == team_espn_id:
            is_home = True
        elif team_espn_id and r.get("away_espn_id") == team_espn_id:
            is_home = False
        elif _teams_match(r.get("home_team", ""), team_name):
            is_home = True
        elif _teams_match(r.get("away_team", ""), team_name):
            is_home = False
        else:
            continue

        tg = int(hs if is_home else as_)
        og = int(as_ if is_home else hs)
        opp_name = r["away_team"] if is_home else r["home_team"]
        opp_logo = r.get("away_logo") if is_home else r.get("home_logo")
        res = "W" if tg > og else ("D" if tg == og else "L")

        wins += 1 if res == "W" else 0
        draws += 1 if res == "D" else 0
        losses += 1 if res == "L" else 0
        gf += tg
        ga += og
        if tg > 0 and og > 0:
            btts += 1
        if (tg + og) >= 2:
            o15 += 1
        if (tg + og) >= 3:
            o25 += 1
        if og == 0:
            cs += 1

        cname = r.get("competition") or "Competition"
        cgroup = r.get("competition_group") or "LEAGUE"
        cb = comp_buckets.setdefault(cname, {
            "name": cname,
            "code": r.get("competition_code") or cname,
            "group": cgroup,
            "played": 0,
            "wins": 0,
            "draws": 0,
            "losses": 0,
            "gf": 0,
            "ga": 0,
            "btts": 0,
            "o25": 0,
        })
        cb["played"] += 1
        cb["wins"] += 1 if res == "W" else 0
        cb["draws"] += 1 if res == "D" else 0
        cb["losses"] += 1 if res == "L" else 0
        cb["gf"] += tg
        cb["ga"] += og
        cb["btts"] += 1 if (tg > 0 and og > 0) else 0
        cb["o25"] += 1 if (tg + og) >= 3 else 0

        items.append({
            "match_id": r.get("match_id"),
            "espn_event_id": r.get("espn_event_id"),
            "date": r.get("date", ""),
            "competition": cname,
            "competition_group": cgroup,
            "venue": "HOME" if is_home else "AWAY",
            "opponent_name": opp_name,
            "opponent_logo": opp_logo or None,
            "score": f"{tg} - {og}",
            "team_goals": tg,
            "opponent_goals": og,
            "result": res,
            "corners_for": r.get("corners_for"),
            "corners_against": r.get("corners_against"),
        })

    played = wins + draws + losses
    competitions_list = []
    for cb in comp_buckets.values():
        n = cb["played"]
        pts = cb["wins"] * 3 + cb["draws"]
        competitions_list.append({
            "name": cb["name"],
            "code": cb["code"],
            "group": cb["group"],
            "played": n,
            "wins": cb["wins"],
            "draws": cb["draws"],
            "losses": cb["losses"],
            "gf": cb["gf"],
            "ga": cb["ga"],
            "ppg": round(pts / n, 2) if n else 0.0,
            "btts_pct": round((cb["btts"] / n) * 100.0, 1) if n else 0.0,
            "over_25_pct": round((cb["o25"] / n) * 100.0, 1) if n else 0.0,
        })
    competitions_list.sort(key=lambda x: (x["played"], x["wins"]), reverse=True)

    return {
        "summary": {
            "played": played,
            "wins": wins,
            "draws": draws,
            "losses": losses,
            "gf": gf,
            "ga": ga,
            "ppg": round((wins * 3 + draws) / played, 2) if played else 0.0,
            "win_rate_pct": round((wins / played) * 100.0, 1) if played else 0.0,
            "btts_pct": round((btts / played) * 100.0, 1) if played else 0.0,
            "over_15_pct": round((o15 / played) * 100.0, 1) if played else 0.0,
            "over_25_pct": round((o25 / played) * 100.0, 1) if played else 0.0,
            "clean_sheet_pct": round((cs / played) * 100.0, 1) if played else 0.0,
            "form": [it["result"] for it in items[:8]],
        },
        "competitions": competitions_list,
        "matches": items,
    }


def _collect_combined_records_for_team(
    db: Session,
    team: Team,
    espn_records: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """Merge local DB matches across all leagues/cups with ESPN multi-season schedules."""
    espn_id = _extract_espn_team_id(team)

    # Find matching local clubs sharing the same normalized club identity across competitions
    all_teams = db.query(Team.id, Team.name, Team.logo_url, Team.provider, Team.provider_team_id).all()
    team_ids = [team.id]
    t_map: Dict[int, Tuple[str, Optional[str]]] = {}
    for tid, tnm, tlogo, _tprov, _tpid in all_teams:
        t_map[tid] = (tnm, tlogo)
        if tid != team.id and _teams_match(tnm, team.name):
            team_ids.append(tid)

    leagues_map = {l.id: l for l in db.query(League).all()}
    db_matches = (
        db.query(Match)
        .filter((Match.home_team_id.in_(team_ids)) | (Match.away_team_id.in_(team_ids)))
        .filter(Match.status == MatchStatus.FINISHED.value)
        .filter(Match.home_score.isnot(None), Match.away_score.isnot(None))
        .order_by(Match.kickoff_at.desc())
        .limit(80)
        .all()
    )

    m_ids = [m.id for m in db_matches]
    corners_map: Dict[int, Dict[str, int]] = {}
    if m_ids:
        for st in db.query(MatchStatistic).filter(MatchStatistic.match_id.in_(m_ids), MatchStatistic.stat_name == "corners").all():
            try:
                corners_map.setdefault(st.match_id, {})[st.team] = int(float(st.stat_value))
            except (TypeError, ValueError):
                pass

    merged: List[Dict[str, Any]] = []
    seen_keys: set[Tuple[str, str]] = set()
    seen_eids: set[str] = set()

    for m in db_matches:
        hn, hlogo = t_map.get(m.home_team_id, ("Home", None))
        an, alogo = t_map.get(m.away_team_id, ("Away", None))
        lg = leagues_map.get(m.league_id)
        lg_name = _canonical_comp_name(lg.name if lg else "League")
        lg_code = lg.code if lg else "LEAGUE"
        dt_iso = _as_utc(m.kickoff_at).isoformat() if m.kickoff_at else ""
        day = dt_iso[:10]
        eid = (m.provider_match_id or "").replace("espn_", "") if (m.provider_match_id or "").startswith("espn_") else ""
        if eid:
            seen_eids.add(eid)
        pair_k = (day, "|".join(sorted([_norm_team(hn), _norm_team(an)])))
        seen_keys.add(pair_k)

        is_h = m.home_team_id in team_ids
        c_dict = corners_map.get(m.id, {})
        cf = c_dict.get("home" if is_h else "away")
        ca = c_dict.get("away" if is_h else "home")

        merged.append({
            "source": "db",
            "match_id": m.id,
            "espn_event_id": eid or None,
            "date": dt_iso,
            "competition": lg_name,
            "competition_code": lg_code,
            "competition_group": _classify_competition_group(lg_name, lg_code),
            "home_team": hn,
            "away_team": an,
            "home_espn_id": espn_id if is_h else None,
            "away_espn_id": espn_id if not is_h else None,
            "home_logo": hlogo,
            "away_logo": alogo,
            "home_score": m.home_score,
            "away_score": m.away_score,
            "corners_for": cf,
            "corners_against": ca,
        })

    sched_rows = espn_records if espn_records is not None else (_fetch_espn_team_all_schedules(espn_id) if espn_id else [])
    for er in sched_rows:
        eid = str(er.get("espn_event_id") or "")
        day = str(er.get("date") or "")[:10]
        pair_k = (day, "|".join(sorted([_norm_team(er["home_team"]), _norm_team(er["away_team"])])))
        if (eid and eid in seen_eids) or pair_k in seen_keys:
            continue
        seen_keys.add(pair_k)
        if eid:
            seen_eids.add(eid)
        merged.append(er)

    merged.sort(key=lambda x: x.get("date", ""), reverse=True)
    return merged


def get_team_all_competitions_history(
    db: Session,
    team_id: int,
    competition: Optional[str] = None,
    group: Optional[str] = None,
) -> Dict[str, Any]:
    team = db.get(Team, team_id)
    if not team:
        return {}
    lg = db.get(League, team.league_id) if team.league_id else None
    espn_id = _extract_espn_team_id(team)
    records = _collect_combined_records_for_team(db, team)
    agg = _aggregate_matches_for_team(team.name, espn_id, records)

    filtered_matches = agg["matches"]
    if group and group != "ALL":
        filtered_matches = [m for m in filtered_matches if m["competition_group"] == group.upper()]
    if competition and competition != "ALL":
        filtered_matches = [m for m in filtered_matches if m["competition"].lower() == competition.lower()]

    return {
        "team": {
            "id": team.id,
            "name": team.name,
            "logo_url": team.logo_url,
            "league_code": lg.code if lg else "",
            "league_name": lg.name if lg else "",
            "espn_team_id": espn_id,
        },
        "summary": agg["summary"],
        "competitions": agg["competitions"],
        "matches": filtered_matches[:60],
    }


def get_head_to_head_history(
    db: Session,
    home_team_id: int,
    away_team_id: int,
    espn_match_event_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Compute cross-competition H2H meetings + all-competitions history for both clubs."""
    home_t = db.get(Team, home_team_id)
    away_t = db.get(Team, away_team_id)
    if not home_t or not away_t:
        return {}

    h_espn = _extract_espn_team_id(home_t)
    a_espn = _extract_espn_team_id(away_t)

    # Fetch only pure-HTTP ESPN schedules & H2H summary in parallel (never share SQLAlchemy Session across threads!)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        f_h_espn = pool.submit(_fetch_espn_team_all_schedules, h_espn) if h_espn else None
        f_a_espn = pool.submit(_fetch_espn_team_all_schedules, a_espn) if a_espn else None
        f_extra = pool.submit(_fetch_espn_summary_h2h, espn_match_event_id or "")
        h_espn_rows = f_h_espn.result() if f_h_espn else []
        a_espn_rows = f_a_espn.result() if f_a_espn else []
        extra_h2h = f_extra.result()

    # Run SQLAlchemy reads sequentially on the safe request thread
    h_records = _collect_combined_records_for_team(db, home_t, espn_records=h_espn_rows)
    a_records = _collect_combined_records_for_team(db, away_t, espn_records=a_espn_rows)

    h_agg = _aggregate_matches_for_team(home_t.name, h_espn, h_records)
    a_agg = _aggregate_matches_for_team(away_t.name, a_espn, a_records)

    # Build unified H2H meetings list across all competitions
    h2h_list: List[Dict[str, Any]] = []
    seen_h2h: set[str] = set()

    def _matches_club(cand_name: str, cand_eid: Optional[str], target_name: str, target_eid: Optional[str]) -> bool:
        if target_eid and cand_eid and cand_eid == target_eid:
            return True
        return _teams_match(cand_name, target_name)

    for r in h_records + a_records:
        hs, as_ = r.get("home_score"), r.get("away_score")
        if hs is None or as_ is None:
            continue
        is_ha = _matches_club(r["home_team"], r.get("home_espn_id"), home_t.name, h_espn) and _matches_club(
            r["away_team"], r.get("away_espn_id"), away_t.name, a_espn
        )
        is_ah = _matches_club(r["home_team"], r.get("home_espn_id"), away_t.name, a_espn) and _matches_club(
            r["away_team"], r.get("away_espn_id"), home_t.name, h_espn
        )
        if not (is_ha or is_ah):
            continue

        day = str(r.get("date") or "")[:10]
        dedup_k = f"{day}:{hs}-{as_}"
        if dedup_k in seen_h2h:
            continue
        seen_h2h.add(dedup_k)

        winner = "DRAW"
        if hs > as_:
            winner = "HOME_CLUB" if is_ha else "AWAY_CLUB"
        elif as_ > hs:
            winner = "AWAY_CLUB" if is_ha else "HOME_CLUB"

        h2h_list.append({
            "match_id": r.get("match_id"),
            "date": r.get("date") or "",
            "competition": r.get("competition") or "Competition",
            "competition_group": r.get("competition_group") or "LEAGUE",
            "home_team": r["home_team"],
            "away_team": r["away_team"],
            "home_score": int(hs),
            "away_score": int(as_),
            "winner": winner,
        })

    # Include any extra historical meetings from ESPN summary headToHeadGames
    for ex in extra_h2h:
        day = ex["date"][:10]
        if any(day and m["date"][:10] == day for m in h2h_list):
            continue
        if not (_teams_match(ex["opp_name"], away_t.name) or _teams_match(ex["opp_name"], home_t.name)):
            continue
        is_vs = ex["at_vs"].lower().startswith("vs")
        t_home = ex["team_name"] if is_vs else ex["opp_name"]
        t_away = ex["opp_name"] if is_vs else ex["team_name"]
        hs, as_ = (ex["s1"], ex["s2"]) if is_vs else (ex["s2"], ex["s1"])
        is_ha = _teams_match(t_home, home_t.name)
        winner = "DRAW"
        if hs > as_:
            winner = "HOME_CLUB" if is_ha else "AWAY_CLUB"
        elif as_ > hs:
            winner = "AWAY_CLUB" if is_ha else "HOME_CLUB"
        h2h_list.append({
            "match_id": None,
            "date": ex["date"],
            "competition": ex["competition"],
            "competition_group": _classify_competition_group(ex["competition"]),
            "home_team": t_home,
            "away_team": t_away,
            "home_score": hs,
            "away_score": as_,
            "winner": winner,
        })

    h2h_list.sort(key=lambda x: x["date"], reverse=True)

    tot = len(h2h_list)
    hw = sum(1 for m in h2h_list if m["winner"] == "HOME_CLUB")
    dr = sum(1 for m in h2h_list if m["winner"] == "DRAW")
    aw = sum(1 for m in h2h_list if m["winner"] == "AWAY_CLUB")
    hg_tot = sum(m["home_score"] if _teams_match(m["home_team"], home_t.name) else m["away_score"] for m in h2h_list)
    ag_tot = sum(m["away_score"] if _teams_match(m["home_team"], home_t.name) else m["home_score"] for m in h2h_list)
    btts_h2h = sum(1 for m in h2h_list if m["home_score"] > 0 and m["away_score"] > 0)
    o15_h2h = sum(1 for m in h2h_list if (m["home_score"] + m["away_score"]) >= 2)
    o25_h2h = sum(1 for m in h2h_list if (m["home_score"] + m["away_score"]) >= 3)

    comp_h2h: Dict[str, Dict[str, Any]] = {}
    for m in h2h_list:
        c = comp_h2h.setdefault(m["competition"], {
            "competition": m["competition"],
            "group": m["competition_group"],
            "played": 0,
            "home_wins": 0,
            "draws": 0,
            "away_wins": 0,
        })
        c["played"] += 1
        if m["winner"] == "HOME_CLUB":
            c["home_wins"] += 1
        elif m["winner"] == "DRAW":
            c["draws"] += 1
        else:
            c["away_wins"] += 1

    return {
        "home_club": {"id": home_t.id, "name": home_t.name, "logo_url": home_t.logo_url},
        "away_club": {"id": away_t.id, "name": away_t.name, "logo_url": away_t.logo_url},
        "summary": {
            "total_meetings": tot,
            "home_wins": hw,
            "draws": dr,
            "away_wins": aw,
            "home_goals": hg_tot,
            "away_goals": ag_tot,
            "avg_total_goals": round((hg_tot + ag_tot) / tot, 2) if tot else 0.0,
            "btts_pct": round((btts_h2h / tot) * 100.0, 1) if tot else 0.0,
            "over_15_pct": round((o15_h2h / tot) * 100.0, 1) if tot else 0.0,
            "over_25_pct": round((o25_h2h / tot) * 100.0, 1) if tot else 0.0,
        },
        "competitions_breakdown": sorted(comp_h2h.values(), key=lambda x: x["played"], reverse=True),
        "h2h_matches": h2h_list,
        "home_history": h_agg,
        "away_history": a_agg,
    }
