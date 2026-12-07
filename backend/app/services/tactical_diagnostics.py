"""Post-Match Tactical & Weakness Diagnostics + Team Scenario Profile Service."""
from __future__ import annotations

from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models.core import Lineup, Match, MatchEvent, MatchStatistic, Standing, Team
from app.db.models.enums import MatchStatus


def _to_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    s = str(val).strip().replace("%", "")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _clamp_score(val: float) -> int:
    return max(15, min(98, int(round(val))))


def _extract_match_stats_map(
    db: Session, match_id: int
) -> Tuple[Dict[str, float], Dict[str, float]]:
    """Return (home_stats, away_stats) preferring 'full' period."""
    rows = db.query(MatchStatistic).filter(MatchStatistic.match_id == match_id).all()
    home: Dict[str, float] = {}
    away: Dict[str, float] = {}
    # Prefer full-match stats over partial/live rows
    for period_pref in ("live", "1h", "2h", "full"):
        for r in rows:
            if (r.period or "full").lower() != period_pref and period_pref != "live":
                continue
            v = _to_float(r.stat_value)
            if v is None:
                continue
            key = (r.stat_name or "").strip().lower()
            if r.team == "home":
                home[key] = v
            elif r.team == "away":
                away[key] = v
    # Second pass explicitly ensures 'full' overrides everything
    for r in rows:
        if (r.period or "full").lower() != "full":
            continue
        v = _to_float(r.stat_value)
        if v is None:
            continue
        key = (r.stat_name or "").strip().lower()
        if r.team == "home":
            home[key] = v
        elif r.team == "away":
            away[key] = v
    return home, away


def _stat(d: Dict[str, float], *keys: str) -> Optional[float]:
    for k in keys:
        if k in d:
            return d[k]
    return None


def _build_side_diagnostics(
    team_name: str,
    side: str,
    goals_for: int,
    goals_against: int,
    own_stats: Dict[str, float],
    opp_stats: Dict[str, float],
    events: List[MatchEvent],
    lineups: List[Lineup],
) -> Dict[str, Any]:
    """Build tactical grades, efficiency stats, weak windows, and improvement plan for one team."""
    xg = _stat(own_stats, "xg", "expected_goals")
    xga = _stat(opp_stats, "xg", "expected_goals")
    shots = _stat(own_stats, "shots_total", "total_shots", "shots")
    shots_against = _stat(opp_stats, "shots_total", "total_shots", "shots")
    sot = _stat(own_stats, "shots_on_target", "shots_on_goal")
    sot_against = _stat(opp_stats, "shots_on_target", "shots_on_goal")
    poss = _stat(own_stats, "possession", "ball_possession")
    corners = _stat(own_stats, "corners", "corner_kicks")
    corners_against = _stat(opp_stats, "corners", "corner_kicks")
    fouls = _stat(own_stats, "fouls")
    yellows = _stat(own_stats, "yellow_cards")
    reds = _stat(own_stats, "red_cards")
    saves = _stat(own_stats, "saves", "goalkeeper_saves")
    pass_acc = _stat(own_stats, "pass_accuracy", "passes_pct")

    # Minute windows from events
    windows = {
        "0-15'": {"scored": 0, "conceded": 0, "cards": 0},
        "16-45'": {"scored": 0, "conceded": 0, "cards": 0},
        "46-75'": {"scored": 0, "conceded": 0, "cards": 0},
        "76-90'+": {"scored": 0, "conceded": 0, "cards": 0},
    }
    early_subs: List[str] = []
    carded_players: List[str] = []
    first_goal_team: Optional[str] = None
    first_goal_min: Optional[int] = None

    for ev in sorted(events, key=lambda e: e.minute or 999):
        m = ev.minute or 0
        bucket = (
            "0-15'" if m <= 15 else
            "16-45'" if m <= 45 else
            "46-75'" if m <= 75 else
            "76-90'+"
        )
        et = (ev.event_type or "").lower()
        if "goal" in et and "own" not in (ev.detail or "").lower():
            if first_goal_team is None:
                first_goal_team = ev.team
                first_goal_min = m
            if ev.team == side:
                windows[bucket]["scored"] += 1
            elif ev.team in ("home", "away"):
                windows[bucket]["conceded"] += 1
        elif "card" in et:
            if ev.team == side:
                windows[bucket]["cards"] += 1
                if ev.player_name:
                    carded_players.append(f"{ev.player_name} ({m}')")
        elif "sub" in et and ev.team == side and 0 < m < 62:
            if ev.player_name:
                early_subs.append(f"{ev.player_name} ({m}')")

    # Derived efficiency metrics
    shot_acc = round((sot / shots) * 100, 1) if (shots and shots > 0 and sot is not None) else None
    xg_per_shot = round(xg / shots, 2) if (xg is not None and shots and shots > 0) else None
    conv_pct = round((goals_for / shots) * 100, 1) if (shots and shots > 0) else None
    goals_prevented = round(xga - goals_against, 2) if xga is not None else None

    # 5-Pillar Scores (0-100)
    attack_score = 52.0 + (goals_for - 1.1) * 14.0
    if xg is not None:
        attack_score += (xg - 1.2) * 12.0
    if shot_acc is not None:
        attack_score += (shot_acc - 35.0) * 0.4

    control_score = 55.0
    if poss is not None:
        control_score += (poss - 50.0) * 0.65
    if pass_acc is not None:
        control_score += (pass_acc - 78.0) * 0.8
    if shots is not None and shots_against is not None:
        control_score += (shots - shots_against) * 1.4

    defense_score = 72.0 - goals_against * 14.0
    if xga is not None:
        defense_score += (1.2 - xga) * 10.0
    if sot_against is not None:
        defense_score += (4.0 - sot_against) * 2.5

    y_count = yellows if yellows is not None else sum(w["cards"] for w in windows.values())
    r_count = reds or 0.0
    f_count = fouls if fouls is not None else 11.0
    discipline_score = 84.0 - y_count * 7.5 - r_count * 22.0 - max(0.0, f_count - 11.0) * 1.5

    set_piece_score = 60.0
    if corners is not None and corners_against is not None:
        set_piece_score += (corners - corners_against) * 3.5

    pillars = {
        "attack": _clamp_score(attack_score),
        "control": _clamp_score(control_score),
        "defense": _clamp_score(defense_score),
        "discipline": _clamp_score(discipline_score),
        "set_pieces": _clamp_score(set_piece_score),
    }

    weakest_key = min(pillars, key=lambda k: pillars[k])
    strongest_key = max(pillars, key=lambda k: pillars[k])

    lacks: List[str] = []
    improvements: List[Dict[str, str]] = []

    # Clinicality / Attack diagnostics
    if xg is not None and xg >= 1.5 and goals_for <= 1:
        lacks.append("Clinical Finisher")
        improvements.append({
            "area": "Finishing & Box Composure",
            "issue": f"Generated {xg:.2f} xG but scored only {goals_for} goal(s).",
            "action": "Prioritize higher-percentage cutbacks and composure inside the 18-yard box.",
        })
    elif shots is not None and shots <= 6:
        lacks.append("Shot Volume & Penetration")
        improvements.append({
            "area": "Final-Third Penetration",
            "issue": f"Limited to {int(shots)} total shots ({int(sot or 0)} on target).",
            "action": "Increase progressive passes between lines and early crosses into the box.",
        })
    elif poss is not None and poss >= 58 and (xg or 0) < 1.0:
        lacks.append("Vertical Incisiveness")
        improvements.append({
            "area": "Sterile Possession",
            "issue": f"Held {poss:.0f}% possession without translating it into high-value chances.",
            "action": "Speed up ball circulation in half-spaces to break low blocks earlier.",
        })

    # Defense & minute-window diagnostics
    late_conceded = windows["76-90'+"]["conceded"]
    early_conceded = windows["0-15'"]["conceded"]
    if late_conceded > 0:
        lacks.append("Late-Game Stamina (75'+)")
        improvements.append({
            "area": "Final-Quarter Game Management",
            "issue": f"Conceded {late_conceded} goal(s) after the 75th minute.",
            "action": "Use earlier midfield substitutions and tighten compact spacing in the final 15 minutes.",
        })
    if early_conceded > 0:
        lacks.append("Opening-15' Focus")
        improvements.append({
            "area": "Slow Defensive Start",
            "issue": f"Conceded {early_conceded} goal(s) inside the opening 15 minutes.",
            "action": "Tighten defensive line height and central compactness from kickoff.",
        })
    if goals_against >= 2 and late_conceded == 0 and early_conceded == 0:
        lacks.append("Defensive Compactness")
        improvements.append({
            "area": "Defensive Structure",
            "issue": f"Conceded {goals_against} goals (xGA: {xga:.2f})" if xga is not None else f"Conceded {goals_against} goals.",
            "action": "Reduce space between midfield and back four to limit central shots.",
        })

    # Set-pieces & Discipline
    if corners_against is not None and corners_against >= 6:
        lacks.append("Set-Piece & Flank Containment")
        improvements.append({
            "area": "Set-Piece & Wide Defense",
            "issue": f"Faced {int(corners_against)} corners against.",
            "action": "Press wide ball-carriers earlier to cut off repeated corner/cross volume.",
        })
    if y_count >= 3 or r_count > 0:
        lacks.append("Card & Transition Discipline")
        improvements.append({
            "area": "Tactical Fouling & Discipline",
            "issue": f"Collected {int(y_count)} yellow(s){' and ' + str(int(r_count)) + ' red' if r_count else ''}.",
            "action": "Improve rest-defense positioning to avoid emergency transition fouls.",
        })

    if not lacks:
        lacks.append("Minor Rotation Depth" if goals_for > goals_against else "Consistent Chance Margin")
    if not improvements:
        improvements.append({
            "area": "Sustaining Match Tempo",
            "issue": f"Balanced output ({goals_for}-{goals_against}) with no major structural breakdown.",
            "action": "Maintain pressing triggers and convert half-chances earlier to kill off games.",
        })

    # Narrative summary
    if goals_for > goals_against:
        result_phrase = f"won {goals_for}-{goals_against}"
    elif goals_for < goals_against:
        result_phrase = f"lost {goals_for}-{goals_against}"
    else:
        result_phrase = f"drew {goals_for}-{goals_against}"

    play_parts = [f"{team_name} {result_phrase}"]
    if poss is not None:
        play_parts.append(f"with {poss:.0f}% possession")
    if shots is not None:
        play_parts.append(f"and {int(shots)} shots ({int(sot or 0)} on target)")
    if xg is not None:
        play_parts.append(f"(xG {xg:.2f})")
    play_summary = " ".join(play_parts) + "."

    # Positional / lineup notes
    starters = [l for l in lineups if l.team == side and l.is_starting]
    formation = next((l.formation for l in starters if l.formation), None)

    return {
        "team_name": team_name,
        "side": side,
        "formation": formation,
        "goals_for": goals_for,
        "goals_against": goals_against,
        "pillars": pillars,
        "strongest_area": strongest_key,
        "weakest_area": weakest_key,
        "play_summary": play_summary,
        "what_they_lack": lacks[:4],
        "improvements": improvements[:3],
        "efficiency_stats": {
            "xg": xg,
            "xga": xga,
            "shots": shots,
            "shots_on_target": sot,
            "shots_against": shots_against,
            "sot_against": sot_against,
            "shot_accuracy_pct": shot_acc,
            "xg_per_shot": xg_per_shot,
            "conversion_pct": conv_pct,
            "possession_pct": poss,
            "corners": corners,
            "corners_against": corners_against,
            "fouls": fouls,
            "yellow_cards": y_count,
            "red_cards": r_count,
            "saves": saves,
            "goals_prevented": goals_prevented,
        },
        "minute_windows": windows,
        "early_subs": early_subs[:4],
        "carded_players": carded_players[:5],
        "scored_first": first_goal_team == side if first_goal_team else None,
        "first_goal_minute": first_goal_min,
    }


def analyze_team_weaknesses(
    db: Session, team_id: int, limit: int = 10
) -> Optional[Dict[str, Any]]:
    """Aggregate rolling match stats, scenario splits (Home/Away, Leading/Trailing, Top/Bottom),
    and actionable improvement areas for a club."""
    team = db.get(Team, team_id)
    if not team:
        return None

    from app.services.espn_match_details import backfill_recent_team_details_async

    backfill_recent_team_details_async(team_id, limit=min(limit, 8))

    finished = (
        db.query(Match)
        .filter(
            Match.status == MatchStatus.FINISHED.value,
            or_(Match.home_team_id == team_id, Match.away_team_id == team_id),
        )
        .order_by(Match.kickoff_at.desc())
        .limit(limit)
        .all()
    )

    if not finished:
        return {
            "team": {"id": team.id, "name": team.name},
            "matches_analyzed": 0,
            "has_data": False,
            "pillars": {"attack": 50, "control": 50, "defense": 50, "discipline": 50, "set_pieces": 50},
            "weakest_area": "insufficient_data",
            "strongest_area": "insufficient_data",
            "what_they_lack": ["More finished match observations"],
            "improvements": [],
            "scenarios": {},
            "betting_angles": [],
        }

    # Latest standings lookup across all leagues for Top-Half vs Bottom-Half split.
    # Many Standing rows store position=0 with points populated, so rank by (points, played) DESC.
    all_standings = db.query(Standing).all()
    standings_by_league: Dict[int, List[Standing]] = defaultdict(list)
    for s in all_standings:
        standings_by_league[s.league_id].append(s)

    pos_by_league: Dict[int, Dict[int, int]] = {}
    league_sizes: Dict[int, int] = {}
    global_pos_fallback: Dict[int, Tuple[int, int]] = {}
    for lid, rows in standings_by_league.items():
        ordered = sorted(
            rows,
            key=lambda r: (
                -(r.position if r.position and r.position > 0 else 0),
                r.points or 0,
                r.won or 0,
                r.played or 0,
            ),
            reverse=True,
        )
        # If explicit positive positions exist, use them; otherwise use sorted 1..N rank
        has_explicit = any(r.position and r.position > 0 for r in rows)
        if has_explicit:
            ordered = sorted(rows, key=lambda r: (r.position if r.position and r.position > 0 else 999))
        l_map: Dict[int, int] = {}
        for idx_r, r in enumerate(ordered, start=1):
            rank_val = r.position if (has_explicit and r.position and r.position > 0) else idx_r
            l_map[r.team_id] = rank_val
            if r.team_id not in global_pos_fallback:
                global_pos_fallback[r.team_id] = (rank_val, len(ordered))
        pos_by_league[lid] = l_map
        league_sizes[lid] = max(len(ordered), 12)

    home_acc = {"n": 0, "pts": 0, "gf": 0, "ga": 0, "xg": [], "xga": [], "sot": [], "corn": []}
    away_acc = {"n": 0, "pts": 0, "gf": 0, "ga": 0, "xg": [], "xga": [], "sot": [], "corn": []}
    top_acc = {"n": 0, "pts": 0, "gf": 0, "ga": 0}
    bot_acc = {"n": 0, "pts": 0, "gf": 0, "ga": 0}

    scored_first_n = 0
    scored_first_wins = 0
    conceded_first_n = 0
    conceded_first_pts = 0
    late_conceded_matches = 0

    pillar_sums: Dict[str, List[int]] = defaultdict(list)
    lack_counts: Dict[str, int] = defaultdict(int)
    all_improvements: List[Dict[str, str]] = []

    for m in finished:
        is_home = m.home_team_id == team_id
        side = "home" if is_home else "away"
        opp_id = m.away_team_id if is_home else m.home_team_id
        gf = m.home_score if is_home else m.away_score
        ga = m.away_score if is_home else m.home_score
        if gf is None or ga is None:
            continue

        pts = 3 if gf > ga else (1 if gf == ga else 0)
        h_stats, a_stats = _extract_match_stats_map(db, m.id)
        own_s = h_stats if is_home else a_stats
        opp_s = a_stats if is_home else h_stats
        events = db.query(MatchEvent).filter(MatchEvent.match_id == m.id).all()
        lineups = db.query(Lineup).filter(Lineup.match_id == m.id).all()

        diag = _build_side_diagnostics(
            team.name, side, gf, ga, own_s, opp_s, events, lineups
        )
        for k, v in diag["pillars"].items():
            pillar_sums[k].append(v)
        for lk in diag["what_they_lack"]:
            lack_counts[lk] += 1
        if len(all_improvements) < 6:
            for imp in diag["improvements"]:
                if not any(x["area"] == imp["area"] for x in all_improvements):
                    all_improvements.append(imp)

        if diag["minute_windows"]["76-90'+"]["conceded"] > 0:
            late_conceded_matches += 1

        if diag["scored_first"] is True:
            scored_first_n += 1
            if pts == 3:
                scored_first_wins += 1
        elif diag["scored_first"] is False:
            conceded_first_n += 1
            conceded_first_pts += pts

        acc = home_acc if is_home else away_acc
        acc["n"] += 1
        acc["pts"] += pts
        acc["gf"] += gf
        acc["ga"] += ga
        if diag["efficiency_stats"]["xg"] is not None:
            acc["xg"].append(diag["efficiency_stats"]["xg"])
        if diag["efficiency_stats"]["xga"] is not None:
            acc["xga"].append(diag["efficiency_stats"]["xga"])
        if diag["efficiency_stats"]["shots_on_target"] is not None:
            acc["sot"].append(diag["efficiency_stats"]["shots_on_target"])
        if diag["efficiency_stats"]["corners"] is not None:
            acc["corn"].append(diag["efficiency_stats"]["corners"])

        opp_l_map = pos_by_league.get(m.league_id, {})
        opp_pos = opp_l_map.get(opp_id)
        opp_league_size = league_sizes.get(m.league_id, 20)
        if opp_pos is None and opp_id in global_pos_fallback:
            opp_pos, opp_league_size = global_pos_fallback[opp_id]
        if opp_pos is not None:
            top_cutoff = max(6, opp_league_size // 2)
            t_acc = top_acc if opp_pos <= top_cutoff else bot_acc
            t_acc["n"] += 1
            t_acc["pts"] += pts
            t_acc["gf"] += gf
            t_acc["ga"] += ga

    avg_pillars = {
        k: round(sum(vals) / len(vals)) if vals else 50
        for k, vals in pillar_sums.items()
    }
    weakest_area = min(avg_pillars, key=lambda k: avg_pillars[k]) if avg_pillars else "defense"
    strongest_area = max(avg_pillars, key=lambda k: avg_pillars[k]) if avg_pillars else "attack"

    def _summarize_split(a: Dict[str, Any]) -> Dict[str, Any]:
        n = a["n"]
        if n == 0:
            return {"played": 0, "ppg": 0.0, "gf_pg": 0.0, "ga_pg": 0.0}
        out: Dict[str, Any] = {
            "played": n,
            "ppg": round(a["pts"] / n, 2),
            "gf_pg": round(a["gf"] / n, 2),
            "ga_pg": round(a["ga"] / n, 2),
        }
        if "xg" in a and a["xg"]:
            out["xg_pg"] = round(sum(a["xg"]) / len(a["xg"]), 2)
        if "xga" in a and a["xga"]:
            out["xga_pg"] = round(sum(a["xga"]) / len(a["xga"]), 2)
        if "sot" in a and a["sot"]:
            out["sot_pg"] = round(sum(a["sot"]) / len(a["sot"]), 1)
        if "corn" in a and a["corn"]:
            out["corners_pg"] = round(sum(a["corn"]) / len(a["corn"]), 1)
        return out

    home_split = _summarize_split(home_acc)
    away_split = _summarize_split(away_acc)

    top_lacks = [k for k, _ in sorted(lack_counts.items(), key=lambda kv: kv[1], reverse=True)[:4]]
    if home_split["played"] > 0 and away_split["played"] > 0:
        if away_split["ppg"] + 0.6 < home_split["ppg"] and "Away Travel Drop-Off" not in top_lacks:
            top_lacks.append("Away Travel Drop-Off")
            all_improvements.insert(0, {
                "area": "Away Form & Resilience",
                "issue": f"Away PPG ({away_split['ppg']}) lags significantly behind Home PPG ({home_split['ppg']}).",
                "action": "Adopt a more compact mid-block in the first 30 minutes away from home.",
            })

    betting_angles: List[str] = []
    total_analyzed = home_acc["n"] + away_acc["n"]
    if total_analyzed > 0 and (late_conceded_matches / total_analyzed) >= 0.4:
        betting_angles.append("Late-Goal Vulnerability (75'+): Watch 2nd Half Over / Late Goal")
    if avg_pillars.get("attack", 50) >= 65 and avg_pillars.get("defense", 50) <= 50:
        betting_angles.append("Open Attack / Leaky Defense: Strong BTTS & Over 2.5 profile")
    if avg_pillars.get("discipline", 100) <= 55:
        betting_angles.append("Card-Prone Transitions: Elevated Team Yellow Cards risk")
    if avg_pillars.get("set_pieces", 50) >= 68:
        betting_angles.append("High Territorial Pressure: Positive Team Corners volume")

    return {
        "team": {"id": team.id, "name": team.name},
        "matches_analyzed": total_analyzed,
        "has_data": total_analyzed > 0,
        "pillars": avg_pillars,
        "strongest_area": strongest_area,
        "weakest_area": weakest_area,
        "what_they_lack": top_lacks[:4],
        "improvements": all_improvements[:4],
        "scenarios": {
            "home": home_split,
            "away": away_split,
            "top_half_opponents": _summarize_split(top_acc),
            "bottom_half_opponents": _summarize_split(bot_acc),
            "leading_hold_pct": round((scored_first_wins / scored_first_n) * 100, 1) if scored_first_n else None,
            "scored_first_samples": scored_first_n,
            "comeback_ppg": round(conceded_first_pts / conceded_first_n, 2) if conceded_first_n else None,
            "conceded_first_samples": conceded_first_n,
            "late_conceded_matches": late_conceded_matches,
        },
        "betting_angles": betting_angles[:3],
    }


def analyze_match_tactics(db: Session, match_id: int) -> Optional[Dict[str, Any]]:
    """Return Post-Match Tactical & Weakness Report (for finished/live matches)
    or Pre-Match Tactical Mismatch (for scheduled matches)."""
    match = db.get(Match, match_id)
    if not match:
        return None
    home = db.get(Team, match.home_team_id)
    away = db.get(Team, match.away_team_id)
    home_name = home.name if home else f"Team #{match.home_team_id}"
    away_name = away.name if away else f"Team #{match.away_team_id}"

    status_val = match.status.value if hasattr(match.status, "value") else str(match.status)
    is_finished = status_val.upper() == "FINISHED"
    has_score = match.home_score is not None and match.away_score is not None

    if is_finished or has_score:
        from app.services.espn_match_details import sync_espn_match_details_async

        sync_espn_match_details_async(match.id)
        h_stats, a_stats = _extract_match_stats_map(db, match.id)
        events = db.query(MatchEvent).filter(MatchEvent.match_id == match.id).all()
        lineups = db.query(Lineup).filter(Lineup.match_id == match.id).all()
        hg = match.home_score or 0
        ag = match.away_score or 0
        home_diag = _build_side_diagnostics(home_name, "home", hg, ag, h_stats, a_stats, events, lineups)
        away_diag = _build_side_diagnostics(away_name, "away", ag, hg, a_stats, h_stats, events, lineups)
        return {
            "match_id": match.id,
            "mode": "post_match",
            "status": status_val,
            "has_detailed_stats": bool(h_stats or a_stats),
            "has_events": bool(events),
            "home": home_diag,
            "away": away_diag,
        }

    # Scheduled match: build Pre-Match Tactical Mismatch from rolling club profiles
    home_profile = analyze_team_weaknesses(db, match.home_team_id, limit=10)
    away_profile = analyze_team_weaknesses(db, match.away_team_id, limit=10)

    mismatches: List[Dict[str, str]] = []
    if home_profile and away_profile and home_profile["has_data"] and away_profile["has_data"]:
        hp = home_profile["pillars"]
        ap = away_profile["pillars"]
        if hp.get("attack", 50) - ap.get("defense", 50) >= 10:
            mismatches.append({
                "edge_team": home_name,
                "title": f"{home_name} Attack vs {away_name} Defense",
                "detail": f"{home_name} attack ({hp['attack']}/100) targets {away_name}'s weakest area ({away_profile['weakest_area'].replace('_', ' ')}: {ap['defense']}/100).",
                "angle": "Home Team Goals / Over",
            })
        if ap.get("attack", 50) - hp.get("defense", 50) >= 10:
            mismatches.append({
                "edge_team": away_name,
                "title": f"{away_name} Attack vs {home_name} Defense",
                "detail": f"{away_name} attack ({ap['attack']}/100) can exploit {home_name}'s defense ({hp['defense']}/100).",
                "angle": "Away Team Goals / BTTS",
            })
        if hp.get("set_pieces", 50) >= 65 and ap.get("discipline", 100) <= 60:
            mismatches.append({
                "edge_team": home_name,
                "title": "Set-Piece & Card Pressure Mismatch",
                "detail": f"{home_name} generates strong set-piece pressure while {away_name} struggles with card discipline.",
                "angle": "Home Corners & Away Cards",
            })

    return {
        "match_id": match.id,
        "mode": "pre_match_mismatch",
        "status": status_val,
        "home_profile": home_profile,
        "away_profile": away_profile,
        "mismatches": mismatches,
    }
