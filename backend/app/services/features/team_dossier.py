"""Team-Wise Game Analysis, Tactical Splits & Materialized Profile Service.

Computes per-club home/away splits, goal timing (1st half vs 2nd half vs 75'+),
clean sheet / BTTS / Over-Under frequencies, real corner/card/shot averages from
MatchStatistic + MatchEvent, and materializes TeamStatistic + Standing rows.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models.core import (
    League,
    Match,
    MatchEvent,
    MatchStatistic,
    Standing,
    Team,
    TeamStatistic,
)
from app.db.models.enums import MatchStatus


def _safe_float(val: Any, default: Optional[float] = None) -> Optional[float]:
    if val is None:
        return default
    try:
        return float(str(val).replace("%", "").strip())
    except (ValueError, TypeError):
        return default


def compute_team_profile(
    db: Session,
    team_id: int,
    max_recent: int = 15,
    cutoff: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Compute comprehensive team-wise statistics, splits, and game-by-game log."""
    team = db.get(Team, team_id)
    if not team:
        return {}

    league = db.get(League, team.league_id) if team.league_id else None
    cutoff = cutoff or datetime.now(timezone.utc)

    finished_q = (
        db.query(Match)
        .filter((Match.home_team_id == team_id) | (Match.away_team_id == team_id))
        .filter(Match.status == MatchStatus.FINISHED.value)
        .filter(Match.kickoff_at <= cutoff)
        .order_by(Match.kickoff_at.desc())
    )
    finished = finished_q.limit(max_recent).all()

    upcoming = (
        db.query(Match)
        .filter((Match.home_team_id == team_id) | (Match.away_team_id == team_id))
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value, MatchStatus.LIVE.value, MatchStatus.HALFTIME.value]))
        .filter(Match.kickoff_at >= cutoff - timedelta(hours=3))
        .order_by(Match.kickoff_at.asc())
        .limit(8)
        .all()
    )

    m_ids = [m.id for m in finished]
    stats_by_match: Dict[int, Dict[str, Dict[str, float]]] = {}
    if m_ids:
        for s in db.query(MatchStatistic).filter(MatchStatistic.match_id.in_(m_ids)).all():
            v = _safe_float(s.stat_value)
            if v is not None:
                stats_by_match.setdefault(s.match_id, {}).setdefault(s.team, {})[s.stat_name] = v

    events_by_match: Dict[int, List[MatchEvent]] = {}
    if m_ids:
        for ev in db.query(MatchEvent).filter(MatchEvent.match_id.in_(m_ids)).all():
            events_by_match.setdefault(ev.match_id, []).append(ev)

    other_ids = set()
    for m in finished + upcoming:
        if m.home_team_id:
            other_ids.add(m.home_team_id)
        if m.away_team_id:
            other_ids.add(m.away_team_id)
    teams_map = {t.id: t for t in db.query(Team).filter(Team.id.in_(list(other_ids))).all()} if other_ids else {}
    leagues_map = {l.id: l for l in db.query(League).all()}

    played = wins = draws = losses = 0
    gf = ga = 0
    home_played = home_wins = home_gf = home_ga = 0
    away_played = away_wins = away_gf = away_ga = 0
    clean_sheets = fts = btts_cnt = o15_cnt = o25_cnt = u25_cnt = 0
    first_half_goal_matches = second_half_goal_matches = late_goal_matches = 0
    events_sampled_matches = 0

    corners_for, corners_against = [], []
    shots_for, sot_for, poss_list, ycards_for, fouls_for = [], [], [], [], []
    form_badges: List[str] = []
    recent_log: List[Dict[str, Any]] = []

    for m in finished:
        if m.home_score is None or m.away_score is None:
            continue
        is_home = (m.home_team_id == team_id)
        role = "home" if is_home else "away"
        opp_role = "away" if is_home else "home"
        opp = teams_map.get(m.away_team_id if is_home else m.home_team_id)
        lg = leagues_map.get(m.league_id)

        team_g = m.home_score
        opp_g = m.away_score
        if not is_home:
            team_g, opp_g = opp_g, team_g

        played += 1
        gf += team_g
        ga += opp_g
        tot_g = team_g + opp_g

        if team_g > opp_g:
            res_char = "W"
            wins += 1
        elif team_g == opp_g:
            res_char = "D"
            draws += 1
        else:
            res_char = "L"
            losses += 1
        if len(form_badges) < 6:
            form_badges.append(res_char)

        if is_home:
            home_played += 1
            home_gf += team_g
            home_ga += opp_g
            if team_g > opp_g:
                home_wins += 1
        else:
            away_played += 1
            away_gf += team_g
            away_ga += opp_g
            if team_g > opp_g:
                away_wins += 1

        if opp_g == 0:
            clean_sheets += 1
        if team_g == 0:
            fts += 1
        if team_g > 0 and opp_g > 0:
            btts_cnt += 1
        if tot_g >= 2:
            o15_cnt += 1
        if tot_g >= 3:
            o25_cnt += 1
        else:
            u25_cnt += 1

        m_stats = stats_by_match.get(m.id, {})
        t_st = m_stats.get(role, {})
        o_st = m_stats.get(opp_role, {})
        if "corners" in t_st:
            corners_for.append(t_st["corners"])
        if "corners" in o_st:
            corners_against.append(o_st["corners"])
        if "shots_total" in t_st:
            shots_for.append(t_st["shots_total"])
        if "shots_on_target" in t_st:
            sot_for.append(t_st["shots_on_target"])
        if "possession" in t_st:
            poss_list.append(t_st["possession"])
        if "yellow_cards" in t_st:
            ycards_for.append(t_st["yellow_cards"])
        if "fouls" in t_st:
            fouls_for.append(t_st["fouls"])

        m_evs = events_by_match.get(m.id, [])
        goal_evs = [e for e in m_evs if e.event_type == "goal"]
        if m_evs:
            events_sampled_matches += 1
            if any((e.minute or 0) <= 45 for e in goal_evs):
                first_half_goal_matches += 1
            if any((e.minute or 0) > 45 for e in goal_evs):
                second_half_goal_matches += 1
            if any((e.minute or 0) >= 75 for e in goal_evs):
                late_goal_matches += 1

        recent_log.append({
            "match_id": m.id,
            "kickoff_at": (m.kickoff_at.replace(tzinfo=timezone.utc) if m.kickoff_at.tzinfo is None else m.kickoff_at.astimezone(timezone.utc)).isoformat().replace("+00:00", "Z") if m.kickoff_at else None,
            "league_code": lg.code if lg else "LEAGUE",
            "league_name": lg.name if lg else "Football",
            "venue": "HOME" if is_home else "AWAY",
            "opponent_id": opp.id if opp else None,
            "opponent_name": opp.name if opp else "Opponent",
            "opponent_logo": opp.logo_url if opp else None,
            "team_goals": team_g,
            "opponent_goals": opp_g,
            "scoreline": f"{m.home_score}-{m.away_score}",
            "result": res_char,
            "corners_for": t_st.get("corners"),
            "corners_against": o_st.get("corners"),
            "shots_total": t_st.get("shots_total"),
            "shots_on_target": t_st.get("shots_on_target"),
            "possession": t_st.get("possession"),
            "yellow_cards": t_st.get("yellow_cards"),
        })

    def _pct(cnt: int, denom: int) -> float:
        return round((cnt / denom) * 100.0, 1) if denom > 0 else 0.0

    def _avg(vals: List[float], default: Optional[float] = None) -> Optional[float]:
        return round(sum(vals) / len(vals), 2) if vals else default

    upcoming_list = []
    for um in upcoming:
        is_h = (um.home_team_id == team_id)
        opp = teams_map.get(um.away_team_id if is_h else um.home_team_id)
        lg = leagues_map.get(um.league_id)
        upcoming_list.append({
            "match_id": um.id,
            "kickoff_at": (um.kickoff_at.replace(tzinfo=timezone.utc) if um.kickoff_at.tzinfo is None else um.kickoff_at.astimezone(timezone.utc)).isoformat().replace("+00:00", "Z") if um.kickoff_at else None,
            "league_code": lg.code if lg else "LEAGUE",
            "league_name": lg.name if lg else "Football",
            "venue": "HOME" if is_h else "AWAY",
            "opponent_id": opp.id if opp else None,
            "opponent_name": opp.name if opp else "Opponent",
            "opponent_logo": opp.logo_url if opp else None,
            "status": um.status,
        })

    n_ev = max(1, events_sampled_matches) if events_sampled_matches > 0 else 0
    return {
        "team": {
            "id": team.id,
            "name": team.name,
            "short_name": team.short_name,
            "logo_url": team.logo_url,
            "league_code": league.code if league else "LEAGUE",
            "league_name": league.name if league else "Football",
        },
        "summary": {
            "played": played,
            "wins": wins,
            "draws": draws,
            "losses": losses,
            "points": wins * 3 + draws,
            "ppg": round((wins * 3 + draws) / played, 2) if played else 0.0,
            "goals_for": gf,
            "goals_against": ga,
            "avg_scored": round(gf / played, 2) if played else 0.0,
            "avg_conceded": round(ga / played, 2) if played else 0.0,
            "form": form_badges,
        },
        "splits": {
            "home": {
                "played": home_played,
                "wins": home_wins,
                "avg_scored": round(home_gf / home_played, 2) if home_played else 0.0,
                "avg_conceded": round(home_ga / home_played, 2) if home_played else 0.0,
            },
            "away": {
                "played": away_played,
                "wins": away_wins,
                "avg_scored": round(away_gf / away_played, 2) if away_played else 0.0,
                "avg_conceded": round(away_ga / away_played, 2) if away_played else 0.0,
            },
        },
        "probabilities_and_trends": {
            "clean_sheet_pct": _pct(clean_sheets, played),
            "failed_to_score_pct": _pct(fts, played),
            "btts_pct": _pct(btts_cnt, played),
            "over_1_5_pct": _pct(o15_cnt, played),
            "over_2_5_pct": _pct(o25_cnt, played),
            "under_2_5_pct": _pct(u25_cnt, played),
            "first_half_goal_pct": _pct(first_half_goal_matches, events_sampled_matches) if n_ev else None,
            "second_half_goal_pct": _pct(second_half_goal_matches, events_sampled_matches) if n_ev else None,
            "late_goal_75_pct": _pct(late_goal_matches, events_sampled_matches) if n_ev else None,
        },
        "situational_stats": {
            "avg_corners_for": _avg(corners_for),
            "avg_corners_against": _avg(corners_against),
            "avg_shots": _avg(shots_for),
            "avg_shots_on_target": _avg(sot_for),
            "avg_possession": _avg(poss_list),
            "avg_yellow_cards": _avg(ycards_for),
            "avg_fouls": _avg(fouls_for),
            "stats_sample_size": len(corners_for) or len(shots_for),
        },
        "recent_matches": recent_log,
        "upcoming_matches": upcoming_list,
    }


def materialize_team_statistics_and_standings(db: Session) -> Dict[str, int]:
    """Persist computed team_statistics & standings tables from all finished matches."""
    teams = db.query(Team).all()
    stat_count = 0
    standings_count = 0

    for t in teams:
        prof = compute_team_profile(db, t.id, max_recent=30)
        s = prof.get("summary") or {}
        if (s.get("played") or 0) == 0:
            continue

        # Upsert Standing for primary league
        if t.league_id:
            st_row = db.query(Standing).filter_by(league_id=t.league_id, team_id=t.id, season="2026").first()
            if not st_row:
                st_row = Standing(league_id=t.league_id, team_id=t.id, season="2026", source="tacticx_local")
                db.add(st_row)
            st_row.played = s["played"]
            st_row.won = s["wins"]
            st_row.drawn = s["draws"]
            st_row.lost = s["losses"]
            st_row.points = s["points"]
            standings_count += 1

        # Upsert key TeamStatistic rows
        tr = prof.get("probabilities_and_trends") or {}
        sit = prof.get("situational_stats") or {}
        kv_pairs = {
            "avg_scored": s.get("avg_scored"),
            "avg_conceded": s.get("avg_conceded"),
            "ppg": s.get("ppg"),
            "btts_pct": tr.get("btts_pct"),
            "over_2_5_pct": tr.get("over_2_5_pct"),
            "clean_sheet_pct": tr.get("clean_sheet_pct"),
            "avg_corners_for": sit.get("avg_corners_for"),
            "avg_corners_against": sit.get("avg_corners_against"),
            "avg_shots_on_target": sit.get("avg_shots_on_target"),
            "avg_yellow_cards": sit.get("avg_yellow_cards"),
        }
        for k, v in kv_pairs.items():
            if v is None:
                continue
            ts_row = db.query(TeamStatistic).filter_by(team_id=t.id, league_id=t.league_id, season="2026", stat_name=k).first()
            if not ts_row:
                ts_row = TeamStatistic(
                    team_id=t.id,
                    league_id=t.league_id,
                    season="2026",
                    stat_name=k,
                    source="tacticx_local",
                )
                db.add(ts_row)
            ts_row.stat_value = str(v)
            stat_count += 1

    # Rank positions per league
    by_league: Dict[int, List[Standing]] = {}
    for st in db.query(Standing).filter_by(season="2026").all():
        by_league.setdefault(st.league_id, []).append(st)
    for lid, rows in by_league.items():
        rows.sort(key=lambda r: (r.points, r.won, r.played), reverse=True)
        for pos, r in enumerate(rows, start=1):
            r.position = pos

    db.commit()
    return {"team_statistics": stat_count, "standings": standings_count}
