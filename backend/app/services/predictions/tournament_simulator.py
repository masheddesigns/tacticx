"""Football Tournament Winner & Top-4 Finish Simulator (Multi-season Elo + Form + Monte Carlo)."""
from __future__ import annotations

import math
import random
from collections import defaultdict
from datetime import timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models.core import League, Match, Team
from app.services.predictions.unified_engine import time_decay_weight, unified_dixon_coles_1x2


CALENDAR_YEAR_LEAGUES = {
    "MLS", "BRA_SERIE_A", "LIGA_ARG", "J_LEAGUE",
    "CHN_CSL", "THA_L1", "COL_PRIMERA_A", "CHI_PRIMERA",
    "URU_PRIMERA", "ECU_LIGAPRO", "PER_LIGA1", "COPA_LIBERTADORES",
}
UEFA_LEAGUE_PHASE_TARGETS = {
    "UCL": 8, "UEL": 8, "UECL": 6,
    "COPA_LIBERTADORES": 6, "CONCACAF_CHAMP": 6, "CAF_CL": 6, "CAF_CONFED": 6,
}


def extract_current_season_matches(all_matches: List[Match], league_code: str) -> List[Match]:
    """Isolate the active season's matches using off-season gap (>=35d) + league calendar type."""
    if not all_matches:
        return []
    dated = [m for m in all_matches if m.kickoff_at is not None]
    if not dated:
        return list(all_matches)

    finished = [m for m in dated if m.status == "FINISHED"]
    anchor_dt = max((m.kickoff_at for m in finished), default=dated[-1].kickoff_at)

    # Walk backwards from anchor_dt to detect off-season gap (>= 35 days)
    past_dated = sorted([m for m in dated if m.kickoff_at <= anchor_dt], key=lambda m: m.kickoff_at)
    gap_cutoff = past_dated[0].kickoff_at
    for i in range(len(past_dated) - 1, 0, -1):
        if (past_dated[i].kickoff_at - past_dated[i - 1].kickoff_at).total_seconds() >= 35 * 86400:
            gap_cutoff = past_dated[i].kickoff_at
            break

    code_upper = (league_code or "").upper()
    if code_upper in CALENDAR_YEAR_LEAGUES:
        cal_cutoff = anchor_dt.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        start_year = anchor_dt.year if anchor_dt.month >= 7 else anchor_dt.year - 1
        cal_cutoff = anchor_dt.replace(year=start_year, month=7, day=1, hour=0, minute=0, second=0, microsecond=0)

    season_start = max(gap_cutoff, cal_cutoff)
    return [m for m in dated if m.kickoff_at >= season_start]


def _expected_score(elo_a: float, elo_b: float) -> float:
    return 1.0 / (1.0 + 10.0 ** ((elo_b - elo_a) / 400.0))


def simulate_football_tournament(
    db: Session,
    league_code: str = "EPL",
    n_sims: int = 400,
) -> Dict[str, Any]:
    """Compute current season standings, multi-season club strength, and Monte Carlo Title / Top-4 odds."""
    leagues = (
        db.query(League)
        .join(Match, Match.league_id == League.id)
        .group_by(League.id)
        .having(func.count(Match.id) >= 10)
        .order_by(League.name.asc())
        .all()
    )
    available = [{"code": lg.code, "name": lg.name} for lg in leagues]

    target_code = (league_code or "EPL").upper()
    league = next((lg for lg in leagues if lg.code.upper() == target_code), None)
    if league is None and leagues:
        league = leagues[0]
    if league is None:
        return {
            "sport": "football",
            "league": {"code": target_code, "name": target_code},
            "available_leagues": [],
            "standings": [],
            "champion_favorite": None,
            "top4_locks": [],
        }

    all_matches: List[Match] = (
        db.query(Match)
        .filter(Match.league_id == league.id)
        .order_by(Match.kickoff_at.asc())
        .all()
    )
    if not all_matches:
        return {
            "sport": "football",
            "league": {"code": league.code, "name": league.name},
            "available_leagues": available,
            "standings": [],
            "champion_favorite": None,
            "top4_locks": [],
        }

    # 1. Compute time-decay multi-season Elo + pairwise H2H across all recorded finished matches
    latest_finished_dt = max(
        (m.kickoff_at for m in all_matches if m.status == "FINISHED" and m.kickoff_at is not None),
        default=None,
    )
    elo: Dict[int, float] = defaultdict(lambda: 1500.0)
    h2h_record: Dict[tuple[int, int], List[float]] = defaultdict(list)
    team_ids_seen = set()
    for m in all_matches:
        team_ids_seen.add(m.home_team_id)
        team_ids_seen.add(m.away_team_id)
        if m.status == "FINISHED" and m.home_score is not None and m.away_score is not None:
            ra = elo[m.home_team_id] + 55.0  # home advantage
            rb = elo[m.away_team_id]
            exp_a = _expected_score(ra, rb)
            if m.home_score > m.away_score:
                sa = 1.0
            elif m.home_score == m.away_score:
                sa = 0.5
            else:
                sa = 0.0
            h2h_record[(m.home_team_id, m.away_team_id)].append(sa)
            h2h_record[(m.away_team_id, m.home_team_id)].append(1.0 - sa)
            gd_mult = 1.0 + min(0.5, abs(m.home_score - m.away_score) * 0.12)
            days_ago = (
                (latest_finished_dt - m.kickoff_at).total_seconds() / 86400.0
                if (latest_finished_dt and m.kickoff_at)
                else 0.0
            )
            decay = 0.55 + 0.45 * time_decay_weight(days_ago, half_life_days=240.0)
            k = 22.0 * gd_mult * decay
            elo[m.home_team_id] += k * (sa - exp_a)
            elo[m.away_team_id] += k * ((1.0 - sa) - (1.0 - exp_a))

    # 2. Identify active season window (gap-aware + split-year vs calendar-year)
    season_matches = extract_current_season_matches(all_matches, league.code)

    # Build current standings from finished matches in active season
    table: Dict[int, Dict[str, Any]] = {}
    recent_form: Dict[int, List[str]] = defaultdict(list)
    remaining_fixtures: List[Match] = []

    def _ensure_team(tid: int):
        if tid not in table:
            table[tid] = {
                "team_id": tid,
                "played": 0,
                "won": 0,
                "drawn": 0,
                "lost": 0,
                "gf": 0,
                "ga": 0,
                "gd": 0,
                "points": 0,
            }

    for m in season_matches:
        _ensure_team(m.home_team_id)
        _ensure_team(m.away_team_id)
        if m.status == "FINISHED" and m.home_score is not None and m.away_score is not None:
            hs, as_ = int(m.home_score), int(m.away_score)
            th, ta = table[m.home_team_id], table[m.away_team_id]
            th["played"] += 1
            ta["played"] += 1
            th["gf"] += hs
            th["ga"] += as_
            ta["gf"] += as_
            ta["ga"] += hs
            th["gd"] = th["gf"] - th["ga"]
            ta["gd"] = ta["gf"] - ta["ga"]
            if hs > as_:
                th["won"] += 1
                th["points"] += 3
                ta["lost"] += 1
                recent_form[m.home_team_id].append("W")
                recent_form[m.away_team_id].append("L")
            elif hs == as_:
                th["drawn"] += 1
                ta["drawn"] += 1
                th["points"] += 1
                ta["points"] += 1
                recent_form[m.home_team_id].append("D")
                recent_form[m.away_team_id].append("D")
            else:
                ta["won"] += 1
                ta["points"] += 3
                th["lost"] += 1
                recent_form[m.home_team_id].append("L")
                recent_form[m.away_team_id].append("W")
        elif m.status in ("SCHEDULED", "TIMED", "IN_PLAY", "LIVE"):
            remaining_fixtures.append(m)

    if not table:
        return {
            "sport": "football",
            "league": {"code": league.code, "name": league.name},
            "available_leagues": available,
            "standings": [],
            "champion_favorite": None,
            "top4_locks": [],
        }

    # Fetch team names/logos
    team_rows = db.query(Team).filter(Team.id.in_(list(table.keys()))).all()
    team_meta = {t.id: {"name": t.name, "logo": t.logo_url or ""} for t in team_rows}

    # Synthesize balanced remaining rounds when full schedule is not yet in DB
    team_list = list(table.keys())
    max_played = max(r["played"] for r in table.values())
    code_upper = (league.code or "").upper()
    if code_upper in UEFA_LEAGUE_PHASE_TARGETS:
        target_games = max(max_played, UEFA_LEAGUE_PHASE_TARGETS[code_upper])
    else:
        standard_rounds = min(38, max(20, (len(team_list) - 1) * 2))
        target_games = max(max_played, standard_rounds)

    sim_pairs: List[tuple[int, int]] = [(m.home_team_id, m.away_team_id) for m in remaining_fixtures]
    scheduled_counts: Dict[int, int] = defaultdict(int)
    for hid, aid in sim_pairs:
        scheduled_counts[hid] += 1
        scheduled_counts[aid] += 1

    needed_per_team = {
        tid: max(0, target_games - table[tid]["played"] - scheduled_counts[tid])
        for tid in team_list
    }
    if any(v > 0 for v in needed_per_team.values()):
        rng_sched = random.Random(42)
        for _ in range(target_games):
            active_tids = [t for t in team_list if needed_per_team[t] > 0]
            if len(active_tids) < 2:
                break
            rng_sched.shuffle(active_tids)
            for i in range(0, len(active_tids) - 1, 2):
                a, b = active_tids[i], active_tids[i + 1]
                sim_pairs.append((a, b))
                needed_per_team[a] -= 1
                needed_per_team[b] -= 1

    # 3. Run deterministic Monte Carlo simulation (n_sims iterations)
    rng = random.Random(20261204)
    title_wins: Dict[int, int] = defaultdict(int)
    top4_finishes: Dict[int, int] = defaultdict(int)
    pts_accum: Dict[int, float] = defaultdict(float)

    # Precompute pairwise match probabilities using Unified Dixon-Coles + Time-Decay Elo + H2H
    pair_probs: List[tuple[int, int, float, float]] = []
    for hid, aid in sim_pairs:
        recent_h2h = h2h_record.get((hid, aid), [])[-6:]
        h2h_adj = 0.0
        if recent_h2h:
            # Bayesian-shrunk H2H shift toward 0.5
            h2h_rate = (sum(recent_h2h) + 2.0) / (len(recent_h2h) + 4.0)
            h2h_adj = (h2h_rate - 0.5) * 65.0
        elo_diff = elo[hid] + 45.0 + h2h_adj - elo[aid]
        lam_h = max(0.35, min(3.4, 1.45 * math.exp(elo_diff / 850.0)))
        lam_a = max(0.30, min(3.1, 1.20 * math.exp(-elo_diff / 850.0)))
        dc = unified_dixon_coles_1x2(lam_h, lam_a)
        pair_probs.append((hid, aid, dc["home"], dc["home"] + dc["draw"]))

    for _ in range(n_sims):
        sim_pts = {tid: float(table[tid]["points"]) for tid in team_list}
        sim_gd = {tid: float(table[tid]["gd"]) for tid in team_list}
        for hid, aid, p_home, p_home_or_draw in pair_probs:
            r = rng.random()
            if r < p_home:
                sim_pts[hid] += 3.0
                sim_gd[hid] += 1.0
                sim_gd[aid] -= 1.0
            elif r < p_home_or_draw:
                sim_pts[hid] += 1.0
                sim_pts[aid] += 1.0
            else:
                sim_pts[aid] += 3.0
                sim_gd[aid] += 1.0
                sim_gd[hid] -= 1.0

        ordered = sorted(
            team_list,
            key=lambda tid: (sim_pts[tid], sim_gd[tid], elo[tid]),
            reverse=True,
        )
        if ordered:
            title_wins[ordered[0]] += 1
        for tid in ordered[:4]:
            top4_finishes[tid] += 1
        for tid in team_list:
            pts_accum[tid] += sim_pts[tid]

    standings = []
    for tid in team_list:
        row = table[tid]
        meta = team_meta.get(tid, {"name": f"Club {tid}", "logo": ""})
        t_prob = round((title_wins[tid] / n_sims) * 100.0, 1)
        t4_prob = round((top4_finishes[tid] / n_sims) * 100.0, 1)
        proj_pts = round(pts_accum[tid] / n_sims, 1)
        form_str = "".join(recent_form[tid][-5:]) or "—"

        if t_prob >= 25.0:
            best_out = f"Title Contender ({t_prob}%)"
        elif t4_prob >= 65.0:
            best_out = f"Top-4 Lock ({t4_prob}%)"
        elif t4_prob >= 25.0:
            best_out = f"Top-4 Challenger ({t4_prob}%)"
        else:
            best_out = f"Mid-Table / Survival ({proj_pts} pts)"

        standings.append({
            "team_id": tid,
            "team_name": meta["name"],
            "logo": meta["logo"],
            "played": row["played"],
            "won": row["won"],
            "drawn": row["drawn"],
            "lost": row["lost"],
            "gd": row["gd"],
            "points": row["points"],
            "projected_points": proj_pts,
            "title_prob": t_prob,
            "top4_prob": t4_prob,
            "form_l5": form_str,
            "strength_rating": round(elo[tid]),
            "best_outcome": best_out,
        })

    standings.sort(key=lambda x: (x["title_prob"], x["top4_prob"], x["projected_points"], x["points"]), reverse=True)
    for idx, item in enumerate(standings, start=1):
        item["rank"] = idx

    return {
        "sport": "football",
        "league": {"code": league.code, "name": league.name},
        "available_leagues": available,
        "simulations": n_sims,
        "champion_favorite": standings[0] if standings else None,
        "top4_locks": standings[:4],
        "standings": standings,
    }


def get_football_match_context(db: Session, match_id: int) -> Optional[Dict[str, Any]]:
    """Return league table, home/away split stats, and recent match history for a Football match."""
    target = db.get(Match, match_id)
    if target is None:
        return None
    league = db.get(League, target.league_id)
    if league is None:
        return None

    all_matches: List[Match] = (
        db.query(Match)
        .filter(Match.league_id == league.id, Match.status == "FINISHED", Match.home_score.isnot(None), Match.away_score.isnot(None))
        .order_by(Match.kickoff_at.asc())
        .all()
    )
    if not all_matches:
        return {
            "match_id": match_id,
            "league": {"code": league.code, "name": league.name},
            "league_table": [],
            "home_splits": {},
            "away_splits": {},
            "recent_home": [],
            "recent_away": [],
        }

    latest_dt = max(m.kickoff_at for m in all_matches if m.kickoff_at is not None)
    season_cutoff = latest_dt - timedelta(days=270)
    season_matches = [m for m in all_matches if m.kickoff_at and m.kickoff_at >= season_cutoff]

    table: Dict[int, Dict[str, Any]] = {}
    form: Dict[int, List[str]] = defaultdict(list)
    home_split = {"played": 0, "won": 0, "drawn": 0, "lost": 0, "gf": 0, "ga": 0, "points": 0}
    away_split = {"played": 0, "won": 0, "drawn": 0, "lost": 0, "gf": 0, "ga": 0, "points": 0}

    def _ensure(tid: int):
        if tid not in table:
            table[tid] = {"team_id": tid, "played": 0, "won": 0, "drawn": 0, "lost": 0, "gf": 0, "ga": 0, "gd": 0, "points": 0}

    for m in season_matches:
        _ensure(m.home_team_id)
        _ensure(m.away_team_id)
        hs, as_ = int(m.home_score), int(m.away_score)
        th, ta = table[m.home_team_id], table[m.away_team_id]
        th["played"] += 1
        ta["played"] += 1
        th["gf"] += hs
        th["ga"] += as_
        ta["gf"] += as_
        ta["ga"] += hs
        th["gd"] = th["gf"] - th["ga"]
        ta["gd"] = ta["gf"] - ta["ga"]
        if hs > as_:
            th["won"] += 1; th["points"] += 3; ta["lost"] += 1
            form[m.home_team_id].append("W"); form[m.away_team_id].append("L")
        elif hs == as_:
            th["drawn"] += 1; ta["drawn"] += 1; th["points"] += 1; ta["points"] += 1
            form[m.home_team_id].append("D"); form[m.away_team_id].append("D")
        else:
            ta["won"] += 1; ta["points"] += 3; th["lost"] += 1
            form[m.home_team_id].append("L"); form[m.away_team_id].append("W")

        # Home team's HOME games split
        if m.home_team_id == target.home_team_id:
            home_split["played"] += 1; home_split["gf"] += hs; home_split["ga"] += as_
            if hs > as_: home_split["won"] += 1; home_split["points"] += 3
            elif hs == as_: home_split["drawn"] += 1; home_split["points"] += 1
            else: home_split["lost"] += 1

        # Away team's AWAY games split
        if m.away_team_id == target.away_team_id:
            away_split["played"] += 1; away_split["gf"] += as_; away_split["ga"] += hs
            if as_ > hs: away_split["won"] += 1; away_split["points"] += 3
            elif as_ == hs: away_split["drawn"] += 1; away_split["points"] += 1
            else: away_split["lost"] += 1

    tids = set(table.keys()) | {target.home_team_id, target.away_team_id}
    team_rows = db.query(Team).filter(Team.id.in_(list(tids))).all()
    t_names = {t.id: t.name for t in team_rows}

    standings = []
    for tid, row in table.items():
        standings.append({
            **row,
            "team_name": t_names.get(tid, f"Club {tid}"),
            "form_l5": "".join(form[tid][-5:]) or "—",
            "is_home_team": tid == target.home_team_id,
            "is_away_team": tid == target.away_team_id,
        })
    standings.sort(key=lambda x: (x["points"], x["gd"], x["gf"]), reverse=True)
    for idx, r in enumerate(standings, start=1):
        r["rank"] = idx

    # Recent 6 finished matches across all competitions for each club
    def _recent_for(tid: int) -> List[Dict[str, Any]]:
        rows = (
            db.query(Match)
            .filter(
                ((Match.home_team_id == tid) | (Match.away_team_id == tid)),
                Match.status == "FINISHED",
                Match.home_score.isnot(None),
                Match.away_score.isnot(None),
                Match.id != match_id,
            )
            .order_by(Match.kickoff_at.desc())
            .limit(6)
            .all()
        )
        opp_ids = {r.away_team_id if r.home_team_id == tid else r.home_team_id for r in rows}
        lg_ids = {r.league_id for r in rows}
        opp_map = {t.id: t.name for t in db.query(Team).filter(Team.id.in_(list(opp_ids))).all()} if opp_ids else {}
        lg_map = {l.id: l.name for l in db.query(League).filter(League.id.in_(list(lg_ids))).all()} if lg_ids else {}
        out = []
        for r in rows:
            is_home = r.home_team_id == tid
            gf = int(r.home_score if is_home else r.away_score)
            ga = int(r.away_score if is_home else r.home_score)
            res = "W" if gf > ga else ("D" if gf == ga else "L")
            opp_id = r.away_team_id if is_home else r.home_team_id
            out.append({
                "match_id": r.id,
                "opponent": opp_map.get(opp_id, f"Club {opp_id}"),
                "venue": "H" if is_home else "A",
                "score": f"{gf}-{ga}",
                "result": res,
                "league": lg_map.get(r.league_id, ""),
                "date": r.kickoff_at.isoformat() if r.kickoff_at else "",
            })
        return out

    home_split["ppg"] = round(home_split["points"] / max(1, home_split["played"]), 2)
    away_split["ppg"] = round(away_split["points"] / max(1, away_split["played"]), 2)

    from app.services.predictions.player_scoring_engine import (
        compute_football_card_analytics,
        compute_football_player_scoring,
    )
    from app.db.models import MatchStatistic

    def _avg_card_stat(tid: int, default_yc: float, default_rc: float) -> tuple[float, float]:
        try:
            recent_ids = [
                r[0]
                for r in db.query(Match.id)
                .filter(((Match.home_team_id == tid) | (Match.away_team_id == tid)), Match.status == "FINISHED")
                .order_by(Match.kickoff_at.desc())
                .limit(10)
                .all()
            ]
            if not recent_ids:
                return default_yc, default_rc
            yc_vals, rc_vals = [], []
            rows = (
                db.query(MatchStatistic)
                .filter(MatchStatistic.match_id.in_(recent_ids), MatchStatistic.stat_name.in_(["yellow_cards", "red_cards"]))
                .all()
            )
            m_map = {
                m_row.id: (m_row.home_team_id == tid)
                for m_row in db.query(Match).filter(Match.id.in_(recent_ids)).all()
            }
            for s in rows:
                is_h = m_map.get(s.match_id, True)
                if (is_h and s.team == "home") or (not is_h and s.team == "away"):
                    try:
                        v = float(s.stat_value)
                        if s.stat_name == "yellow_cards":
                            yc_vals.append(v)
                        elif s.stat_name == "red_cards":
                            rc_vals.append(v)
                    except (TypeError, ValueError):
                        pass
            yc = (sum(yc_vals) / len(yc_vals)) if yc_vals else default_yc
            rc = (sum(rc_vals) / len(rc_vals)) if rc_vals else default_rc
            return yc, rc
        except Exception:
            return default_yc, default_rc

    h_name = t_names.get(target.home_team_id, f"Club {target.home_team_id}")
    a_name = t_names.get(target.away_team_id, f"Club {target.away_team_id}")
    h_yc, h_rc = _avg_card_stat(target.home_team_id, 1.85, 0.08)
    a_yc, a_rc = _avg_card_stat(target.away_team_id, 2.05, 0.10)

    player_scoring = compute_football_player_scoring(
        home_team=h_name,
        away_team=a_name,
        home_split=home_split,
        away_split=away_split,
    )
    card_analytics = compute_football_card_analytics(
        home_team=h_name,
        away_team=a_name,
        home_yc_avg=h_yc,
        away_yc_avg=a_yc,
        home_rc_avg=h_rc,
        away_rc_avg=a_rc,
    )

    return {
        "match_id": match_id,
        "league": {"code": league.code, "name": league.name},
        "league_table": standings,
        "home_splits": home_split,
        "away_splits": away_split,
        "recent_home": _recent_for(target.home_team_id),
        "recent_away": _recent_for(target.away_team_id),
        "player_scoring": player_scoring,
        "card_analytics": card_analytics,
    }
