"""Authoritative ESPN Sync & Team Repair Script (Nov 24 – Dec 7, 2026).

Fetches live & upcoming fixtures and official full-time results directly from
ESPN's public scoreboard API across all 15 supported leagues & domestic cups,
repairs any mislinked teams (e.g. Inter Milan vs Inter Miami/Kashi/Internacional,
Atlético Madrid vs Tucumán, Athletic Club vs Athletico-PR, Racing Santander vs
Racing Club, New England vs England U17), and syncs backend/dev.db and
backend/scripts/november_matches_cache.json.
"""
import concurrent.futures
import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timedelta, timezone

from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus
from app.db.session import get_session_local
from app.services.match_progression import _teams_match

SLUGS = [
    ("EPL", "eng.1", 1, "Premier League", "England"),
    ("LA_LIGA", "esp.1", 2, "La Liga", "Spain"),
    ("SERIE_A", "ita.1", 3, "Serie A", "Italy"),
    ("BUNDESLIGA", "ger.1", 4, "Bundesliga", "Germany"),
    ("LIGUE_1", "fra.1", 5, "Ligue 1", "France"),
    ("UCL", "uefa.champions", 6, "UEFA Champions League", "Europe"),
    ("MLS", "usa.1", 9, "Major League Soccer", "USA"),
    ("LIGA_ARG", "arg.1", 10, "Liga Profesional Argentina", "Argentina"),
    ("BRA_SERIE_A", "bra.1", 11, "Brasileirão Série A", "Brazil"),
    ("ISL", "ind.1", 12, "Indian Super League", "India"),
    ("UEL", "uefa.europa", 13, "UEFA Europa League", "Europe"),
    ("UECL", "uefa.europa.conf", 14, "UEFA Conference League", "Europe"),
    ("COPA_DEL_REY", "esp.copa_del_rey", 16, "Copa del Rey", "Spain"),
    ("DFB_POKAL", "ger.dfb_pokal", 17, "DFB-Pokal", "Germany"),
    ("COPPA_ITALIA", "ita.coppa_italia", 18, "Coppa Italia", "Italy"),
]


def fetch_one(args):
    code, slug, dt_str = args
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard?dates={dt_str}"
    out = []
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=12, context=ctx) as resp:
            data = json.loads(resp.read().decode())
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
                    mapped_status, minute = MatchStatus.FINISHED.value, 90
                elif st_name == "STATUS_HALFTIME":
                    mapped_status, minute = MatchStatus.HALFTIME.value, 45
                elif st_name in ("STATUS_IN_PROGRESS", "STATUS_FIRST_HALF", "STATUS_SECOND_HALF", "STATUS_OVERTIME"):
                    mapped_status = MatchStatus.LIVE.value
                    mm = re.search(r"(\d+)", clock_str or "")
                    minute = int(mm.group(1)) if mm else 45
                elif st_name in ("STATUS_POSTPONED", "STATUS_ABANDONED", "STATUS_CANCELED"):
                    mapped_status, minute, hs, as_ = "POSTPONED", None, None, None
                else:
                    mapped_status, minute, hs, as_ = MatchStatus.SCHEDULED.value, None, None, None

                out.append({
                    "ev_id": str(ev["id"]),
                    "league_code": code,
                    "date_str": ev.get("date"),
                    "status": mapped_status,
                    "minute": minute,
                    "home_team": hc["team"].get("displayName") or hc["team"].get("name"),
                    "home_short": hc["team"].get("shortDisplayName") or hc["team"].get("name"),
                    "home_id": str(hc["team"].get("id") or ""),
                    "home_score": hs,
                    "away_team": ac["team"].get("displayName") or ac["team"].get("name"),
                    "away_short": ac["team"].get("shortDisplayName") or ac["team"].get("name"),
                    "away_id": str(ac["team"].get("id") or ""),
                    "away_score": as_,
                })
    except Exception:
        pass
    return out


def main():
    start_dt = datetime(2026, 11, 24, tzinfo=timezone.utc)
    dates = [(start_dt + timedelta(days=i)).strftime("%Y%m%d") for i in range(21)]  # Nov 24 -> Dec 14
    tasks = [(c, s, d) for c, s, _, _, _ in SLUGS for d in dates]
    print(f"Fetching {len(tasks)} ESPN scoreboard endpoints (Nov 24 - Dec 14)...")

    raw_events = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=24) as pool:
        for res in pool.map(fetch_one, tasks):
            raw_events.extend(res)

    by_eid = {}
    for ev in raw_events:
        by_eid[ev["ev_id"]] = ev
    events = sorted(by_eid.values(), key=lambda x: (x["date_str"] or "", x["league_code"]))
    print(f"Fetched {len(events)} unique official ESPN events.")

    Session = get_session_local()
    db = Session()

    # Ensure all leagues exist
    leagues_map = {l.code: l.id for l in db.query(League).all()}
    for code, _, lid_default, lname, lcountry in SLUGS:
        if code not in leagues_map:
            lg = League(id=lid_default, code=code, name=lname, country=lcountry, season="2026")
            db.add(lg)
            db.flush()
            leagues_map[code] = lg.id

    all_teams = db.query(Team).all()
    max_tid = max((t.id for t in all_teams), default=350)
    max_mid = max((m.id for m in db.query(Match.id).all()), default=3500)

    def resolve_team(t_name: str, t_short: str, espn_id: str, lg_id: int) -> Team:
        nonlocal max_tid
        pid = f"espn-{espn_id}" if espn_id else ""
        if pid:
            for t in all_teams:
                if t.provider_team_id == pid:
                    if not t.logo_url and espn_id:
                        t.logo_url = f"https://a.espncdn.com/i/teamlogos/soccer/500/{espn_id}.png"
                    return t
        # Prefer exact/strict match within same league first
        for same_league_only in (True, False):
            for t in all_teams:
                if same_league_only and t.league_id != lg_id:
                    continue
                if _teams_match(t.name, t_name) or _teams_match(t.short_name, t_short):
                    if not t.logo_url and espn_id:
                        t.logo_url = f"https://a.espncdn.com/i/teamlogos/soccer/500/{espn_id}.png"
                    if (not t.provider_team_id or str(t.provider_team_id).startswith("team_")) and pid:
                        # Only claim espn-{id} if no other team already owns it
                        if not any(x.provider_team_id == pid for x in all_teams):
                            t.provider_team_id = pid
                    return t
        max_tid += 1
        new_t = Team(
            id=max_tid,
            league_id=lg_id,
            name=t_name,
            short_name=(t_short or t_name)[:32],
            provider="espn",
            provider_team_id=pid,
            logo_url=f"https://a.espncdn.com/i/teamlogos/soccer/500/{espn_id}.png" if espn_id else None,
        )
        db.add(new_t)
        db.flush()
        all_teams.append(new_t)
        return new_t

    window_matches = (
        db.query(Match)
        .filter(Match.kickoff_at >= datetime(2026, 11, 24, tzinfo=timezone.utc),
                Match.kickoff_at <= datetime(2026, 12, 16, tzinfo=timezone.utc))
        .all()
    )
    team_name_map = {t.id: t.name for t in all_teams}
    by_pid = {m.provider_match_id: m for m in window_matches if m.provider_match_id}

    updated = 0
    repaired_teams = 0
    added = 0

    for ev in events:
        lg_id = leagues_map[ev["league_code"]]
        pid = f"espn_{ev['ev_id']}"
        ev_ko = datetime.fromisoformat(ev["date_str"].replace("Z", "+00:00")) if ev.get("date_str") else None

        m = by_pid.get(pid)
        if not m:
            for cand in window_matches:
                hn = team_name_map.get(cand.home_team_id, "")
                an = team_name_map.get(cand.away_team_id, "")
                if _teams_match(hn, ev["home_team"]) and _teams_match(an, ev["away_team"]):
                    if ev_ko and cand.kickoff_at:
                        ko = cand.kickoff_at.replace(tzinfo=timezone.utc) if cand.kickoff_at.tzinfo is None else cand.kickoff_at
                        if abs((ko - ev_ko).total_seconds()) <= 48 * 3600:
                            m = cand
                            break
                    else:
                        m = cand
                        break

        if m:
            ht = resolve_team(ev["home_team"], ev["home_short"], ev["home_id"], lg_id)
            at = resolve_team(ev["away_team"], ev["away_short"], ev["away_id"], lg_id)
            if m.home_team_id != ht.id and not _teams_match(team_name_map.get(m.home_team_id, ""), ev["home_team"]):
                print(f"  [REPAIR HOME] m={m.id}: {team_name_map.get(m.home_team_id)} -> {ht.name}")
                m.home_team_id = ht.id
                repaired_teams += 1
            if m.away_team_id != at.id and not _teams_match(team_name_map.get(m.away_team_id, ""), ev["away_team"]):
                print(f"  [REPAIR AWAY] m={m.id}: {team_name_map.get(m.away_team_id)} -> {at.name}")
                m.away_team_id = at.id
                repaired_teams += 1

            m.league_id = lg_id
            m.provider_match_id = pid
            m.provider = "espn"
            if ev_ko:
                m.kickoff_at = ev_ko
            m.status = ev["status"]
            m.minute = ev["minute"]
            m.home_score = ev["home_score"]
            m.away_score = ev["away_score"]
            updated += 1
        else:
            ht = resolve_team(ev["home_team"], ev["home_short"], ev["home_id"], lg_id)
            at = resolve_team(ev["away_team"], ev["away_short"], ev["away_id"], lg_id)
            max_mid += 1
            new_m = Match(
                id=max_mid,
                league_id=lg_id,
                home_team_id=ht.id,
                away_team_id=at.id,
                kickoff_at=ev_ko,
                status=ev["status"],
                minute=ev["minute"],
                home_score=ev["home_score"],
                away_score=ev["away_score"],
                provider="espn",
                provider_match_id=pid,
            )
            db.add(new_m)
            by_pid[pid] = new_m
            window_matches.append(new_m)
            added += 1

    db.commit()
    print(f"DB Sync Complete: {updated} updated, {repaired_teams} team links repaired, {added} new fixtures added.")

    # Export complete cache JSON
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cache_path = os.path.join(base_dir, "scripts", "november_matches_cache.json")
    all_matches = db.query(Match).all()
    all_teams_fresh = db.query(Team).all()
    all_leagues_fresh = db.query(League).all()

    cache_payload = {
        "leagues": [{"id": l.id, "code": l.code, "name": l.name, "country": l.country, "season": l.season} for l in all_leagues_fresh],
        "teams": [{"id": t.id, "provider_team_id": t.provider_team_id, "name": t.name, "short_name": t.short_name, "league_id": t.league_id} for t in all_teams_fresh],
        "matches": [
            {
                "id": m.id,
                "provider": m.provider,
                "provider_match_id": m.provider_match_id,
                "league_id": m.league_id,
                "home_team_id": m.home_team_id,
                "away_team_id": m.away_team_id,
                "kickoff_at": m.kickoff_at.isoformat() if m.kickoff_at else None,
                "status": m.status,
                "home_score": m.home_score,
                "away_score": m.away_score,
                "minute": m.minute,
            }
            for m in all_matches
        ],
    }
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(cache_payload, f, indent=2)
    print(f"Exported {len(all_matches)} matches and {len(all_teams_fresh)} teams to {cache_path}")


if __name__ == "__main__":
    main()
