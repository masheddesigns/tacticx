"""Fast Parallel ESPN Summary Backfill (Stats, Key Events, Lineups & Real Odds).

Fetches https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={eid}
across finished matches (missing MatchStatistic rows) and upcoming matches
(for real DraftKings/ESPN pickcenter odds), populating:
- match_statistics (shots_total, shots_on_target, corners, possession, yellow_cards, red_cards, fouls, saves, offsides)
- match_events (goals with minute + scorer + assist, yellow/red cards)
- lineups (starting XI, formation, jersey numbers)
- odds_snapshots & odds_selections (h2h + over/under 2.5 decimal odds converted from American moneyline)
"""
from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import re
import ssl
import urllib.request
from datetime import datetime, timezone

from app.db.models.core import Lineup, Match, MatchEvent, MatchStatistic, Team
from app.db.models.odds import Bookmaker, Market, OddsSelection, OddsSnapshot
from app.db.session import get_session_local
from app.services.match_progression import _teams_match

STAT_MAP = {
    "totalShots": "shots_total",
    "shotsOnTarget": "shots_on_target",
    "wonCorners": "corners",
    "possessionPct": "possession",
    "yellowCards": "yellow_cards",
    "redCards": "red_cards",
    "foulsCommitted": "fouls",
    "saves": "saves",
    "offsides": "offsides",
}


def american_to_decimal(us_odds) -> float | None:
    if us_odds is None:
        return None
    try:
        val = float(us_odds)
    except (ValueError, TypeError):
        return None
    if val == 0:
        return None
    if val > 0:
        return round(1.0 + (val / 100.0), 3)
    return round(1.0 + (100.0 / abs(val)), 3)


def fetch_summary(args):
    match_id, eid = args
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={eid}"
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
            return match_id, eid, data
    except Exception:
        return match_id, eid, None


def main():
    Session = get_session_local()
    db = Session()

    # Ensure DraftKings / ESPN bookmaker & markets exist
    bk = db.query(Bookmaker).filter_by(provider="espn", provider_bookmaker_id="draftkings").first()
    if not bk:
        bk = Bookmaker(name="DraftKings (ESPN)", provider="espn", provider_bookmaker_id="draftkings")
        db.add(bk)
        db.flush()

    for mkey, mdesc in [("h2h", "Match Winner 1X2"), ("totals", "Total Goals Over/Under")]:
        if not db.query(Market).filter_by(market_key=mkey).first():
            db.add(Market(market_key=mkey, description=mdesc))
    db.flush()

    already_stats_mids = {r[0] for r in db.query(MatchStatistic.match_id).distinct().all()}
    already_odds_mids = {r[0] for r in db.query(OddsSnapshot.match_id).distinct().all()}

    all_espn_matches = [
        m for m in db.query(Match).filter(Match.provider_match_id.like("espn_%")).all()
        if m.provider_match_id.replace("espn_", "").isdigit()
    ]

    targets = []
    for m in all_espn_matches:
        is_fin = (m.status == "FINISHED")
        if is_fin and m.id not in already_stats_mids:
            targets.append((m.id, m.provider_match_id.replace("espn_", "")))
        elif (not is_fin) and m.id not in already_odds_mids:
            targets.append((m.id, m.provider_match_id.replace("espn_", "")))

    print(f"Fetching ESPN deep summaries for {len(targets)} matches (24 workers)...")
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=24) as pool:
        for res in pool.map(fetch_summary, targets):
            if res[2] is not None:
                results.append(res)

    print(f"Successfully downloaded {len(results)} ESPN summary payloads.")

    match_by_id = {m.id: m for m in all_espn_matches}
    teams_by_id = {t.id: t for t in db.query(Team).all()}

    stat_rows = 0
    event_rows = 0
    lineup_rows = 0
    odds_rows = 0
    seen_event_pids = set()

    for mid, eid, data in results:
        m = match_by_id.get(mid)
        if not m:
            continue
        ht_name = teams_by_id.get(m.home_team_id).name if m.home_team_id in teams_by_id else ""
        at_name = teams_by_id.get(m.away_team_id).name if m.away_team_id in teams_by_id else ""

        # Identify which ESPN team in boxscore/header is home vs away
        home_espn_name = ht_name
        away_espn_name = at_name
        comps = (data.get("header") or {}).get("competitions") or []
        if comps:
            for c in comps[0].get("competitors", []):
                dn = c.get("team", {}).get("displayName", "")
                if c.get("homeAway") == "home":
                    home_espn_name = dn
                elif c.get("homeAway") == "away":
                    away_espn_name = dn

        def resolve_role(team_display: str) -> str:
            if not team_display:
                return ""
            if team_display == home_espn_name or _teams_match(team_display, ht_name):
                return "home"
            if team_display == away_espn_name or _teams_match(team_display, at_name):
                return "away"
            return ""

        # 1. Boxscore statistics
        if mid not in already_stats_mids:
            bs_teams = (data.get("boxscore") or {}).get("teams") or []
            seen_stat_keys = set()
            for idx, bt in enumerate(bs_teams[:2]):
                tname = bt.get("team", {}).get("displayName", "")
                role = resolve_role(tname) or ("home" if idx == 0 else "away")
                for st in bt.get("statistics", []):
                    espn_key = st.get("name")
                    val = st.get("displayValue")
                    if espn_key in STAT_MAP and val is not None:
                        canon_name = STAT_MAP[espn_key]
                        k = (mid, role, canon_name)
                        if k in seen_stat_keys:
                            continue
                        seen_stat_keys.add(k)
                        db.add(MatchStatistic(
                            match_id=mid,
                            team=role,
                            stat_name=canon_name,
                            stat_value=str(val).replace("%", "").strip(),
                            period="full",
                            source="espn",
                            source_record_id=f"espn_{eid}_{role}_{canon_name}",
                            effective_at=m.kickoff_at,
                        ))
                        stat_rows += 1

        # 2. Key events (goals + yellow/red cards)
        for idx, ev in enumerate(data.get("keyEvents") or []):
            ttext = (ev.get("type") or {}).get("text", "")
            is_goal = bool(ev.get("scoringPlay")) or ("Goal" in ttext)
            is_card = ("Card" in ttext)
            if not (is_goal or is_card):
                continue
            ev_type = "goal" if is_goal else ("red_card" if "Red" in ttext else "yellow_card")
            clock_disp = (ev.get("clock") or {}).get("displayValue", "")
            m_min = re.search(r"(\d+)", clock_disp)
            minute = int(m_min.group(1)) if m_min else None
            added = None
            m_add = re.search(r"\+(\d+)", clock_disp)
            if m_add:
                added = int(m_add.group(1))
            parts = [p.get("athlete", {}).get("displayName", "") for p in (ev.get("participants") or []) if p.get("athlete")]
            scorer = parts[0] if parts else ""
            assist = parts[1] if len(parts) > 1 and is_goal else ""
            role = resolve_role((ev.get("team") or {}).get("displayName", ""))
            peid = f"espn_{eid}_{ev_type}_{idx}_{minute}_{scorer[:20]}"
            if peid in seen_event_pids:
                continue
            seen_event_pids.add(peid)
            if not db.query(MatchEvent).filter_by(provider="espn", provider_event_id=peid).first():
                db.add(MatchEvent(
                    match_id=mid,
                    minute=minute,
                    minute_added=added,
                    event_type=ev_type,
                    detail=ttext[:250],
                    team=role,
                    player_name=scorer[:120],
                    assist_player=assist[:120],
                    provider="espn",
                    provider_event_id=peid,
                    source="espn",
                    effective_at=m.kickoff_at,
                ))
                event_rows += 1

        # 3. Lineups (starters + formation)
        seen_lineup_keys = set()
        for r_idx, roster_team in enumerate(data.get("rosters") or []):
            tname = roster_team.get("team", {}).get("displayName", "")
            role = resolve_role(tname) or ("home" if r_idx == 0 else "away")
            team_obj_id = m.home_team_id if role == "home" else m.away_team_id
            formation = str(roster_team.get("formation") or "")[:16]
            for pl in roster_team.get("roster") or []:
                ath = pl.get("athlete") or {}
                pname = (ath.get("displayName") or "").strip()[:120]
                if not pname:
                    continue
                lk = (mid, role, pname)
                if lk in seen_lineup_keys:
                    continue
                seen_lineup_keys.add(lk)
                if not db.query(Lineup).filter_by(match_id=mid, team=role, player_name=pname).first():
                    jersey = None
                    try:
                        jersey = int(pl.get("jersey")) if pl.get("jersey") else None
                    except (ValueError, TypeError):
                        pass
                    db.add(Lineup(
                        match_id=mid,
                        team_id=team_obj_id,
                        team=role,
                        player_name=pname,
                        position=((pl.get("position") or {}).get("abbreviation") or "")[:32],
                        is_starting=1 if pl.get("starter") else 0,
                        formation=formation,
                        jersey_number=jersey,
                        source="espn",
                        player_provider_id=str(ath.get("id") or "")[:64],
                        effective_at=m.kickoff_at,
                    ))
                    lineup_rows += 1

        # 4. Real Market Odds from pickcenter
        if mid not in already_odds_mids:
            picks = data.get("pickcenter") or []
            if picks:
                p0 = picks[0]
                # h2h snapshot
                h_ml = american_to_decimal((p0.get("homeTeamOdds") or {}).get("moneyLine"))
                a_ml = american_to_decimal((p0.get("awayTeamOdds") or {}).get("moneyLine"))
                d_ml = american_to_decimal((p0.get("drawOdds") or {}).get("moneyLine"))
                if h_ml and a_ml:
                    snap = OddsSnapshot(
                        match_id=mid,
                        bookmaker_id=bk.id,
                        market_type="h2h",
                        timestamp=datetime.now(timezone.utc),
                        source="espn_draftkings",
                        source_event_id=str(eid),
                    )
                    db.add(snap)
                    db.flush()
                    sels = [("home", h_ml), ("away", a_ml)]
                    if d_ml:
                        sels.append(("draw", d_ml))
                    for sel_name, dec_o in sels:
                        dhash = hashlib.sha256(f"{mid}:h2h:{eid}:{sel_name}".encode()).hexdigest()[:32]
                        if not db.query(OddsSelection).filter_by(dedup_hash=dhash).first():
                            db.add(OddsSelection(snapshot_id=snap.id, selection=sel_name, odds=dec_o, dedup_hash=dhash))
                            odds_rows += 1
                # totals snapshot
                ou_line = p0.get("overUnder")
                over_dec = american_to_decimal(p0.get("overOdds"))
                under_dec = american_to_decimal(p0.get("underOdds"))
                if ou_line is not None and over_dec and under_dec:
                    snap_t = OddsSnapshot(
                        match_id=mid,
                        bookmaker_id=bk.id,
                        market_type="totals",
                        timestamp=datetime.now(timezone.utc),
                        source="espn_draftkings",
                        source_event_id=str(eid),
                    )
                    db.add(snap_t)
                    db.flush()
                    for sel_name, dec_o in [(f"over_{ou_line}", over_dec), (f"under_{ou_line}", under_dec)]:
                        dhash = hashlib.sha256(f"{mid}:totals:{eid}:{sel_name}".encode()).hexdigest()[:32]
                        if not db.query(OddsSelection).filter_by(dedup_hash=dhash).first():
                            db.add(OddsSelection(snapshot_id=snap_t.id, selection=sel_name, odds=dec_o, point=float(ou_line), dedup_hash=dhash))
                            odds_rows += 1

    db.commit()
    print(f"Deep Backfill Complete -> +{stat_rows} match_statistics, +{event_rows} match_events, +{lineup_rows} lineups, +{odds_rows} odds_selections.")


if __name__ == "__main__":
    main()
