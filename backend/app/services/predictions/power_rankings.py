"""Global & Continental Club Power Rankings (Europe, Asia, Americas).

Normalizes split-year (Aug-May) and calendar-year (Jan-Dec) leagues onto a
rate-normalized, sample-adjusted, cross-competition Elo + Season PPG scale.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.db.models.core import League, Match, Team
from app.services.predictions.tournament_simulator import (
    CALENDAR_YEAR_LEAGUES,
    extract_current_season_matches,
)
from app.services.predictions.unified_engine import time_decay_weight

REGION_BY_LEAGUE: Dict[str, str] = {
    "EPL": "europe",
    "LA_LIGA": "europe",
    "SERIE_A": "europe",
    "BUNDESLIGA": "europe",
    "LIGUE_1": "europe",
    "PRIMEIRA_LIGA": "europe",
    "EREDIVISIE": "europe",
    "SUPER_LIG": "europe",
    "BEL_PRO": "europe",
    "GRE_SL": "europe",
    "SCO_PREM": "europe",
    "AUT_BL": "europe",
    "DEN_SL": "europe",
    "CHAMPIONSHIP": "europe",
    "FA_CUP": "europe",
    "COPA_DEL_REY": "europe",
    "DFB_POKAL": "europe",
    "COPPA_ITALIA": "europe",
    "UCL": "europe",
    "UEL": "europe",
    "UECL": "europe",
    "SAUDI_PRO": "asia",
    "J_LEAGUE": "asia",
    "ISL": "asia",
    "CHN_CSL": "asia",
    "AUS_ALEAGUE": "asia",
    "THA_L1": "asia",
    "ACL_ELITE": "asia",
    "ACL_TWO": "asia",
    "MLS": "americas",
    "BRA_SERIE_A": "americas",
    "LIGA_ARG": "americas",
    "LIGA_MX": "americas",
    "COL_PRIMERA_A": "americas",
    "CHI_PRIMERA": "americas",
    "URU_PRIMERA": "americas",
    "ECU_LIGAPRO": "americas",
    "PER_LIGA1": "americas",
    "COPA_LIBERTADORES": "americas",
    "CONCACAF_CHAMP": "americas",
    "RSA_PSL": "africa",
    "NGA_NPFL": "africa",
    "CAF_CL": "africa",
    "CAF_CONFED": "africa",
}

NATIONAL_TEAM_LEAGUES = {"FRIENDLIES", "UNL", "NATIONS_LEAGUE"}

CONTINENTAL_AND_CUP_LEAGUES = {
    "UCL", "UEL", "UECL", "ACL_ELITE", "ACL_TWO",
    "COPA_LIBERTADORES", "CONCACAF_CHAMP", "CAF_CL", "CAF_CONFED",
    "FA_CUP", "COPA_DEL_REY", "DFB_POKAL", "COPPA_ITALIA",
}

DOMESTIC_CUP_ONLY_LEAGUES = {"FA_CUP", "COPA_DEL_REY", "DFB_POKAL", "COPPA_ITALIA"}

# Fallback domestic league labels for clubs whose domestic division is not ingested directly
CLUB_DOMESTIC_LEAGUE_OVERRIDES: Dict[str, Tuple[str, str, str]] = {
    "club brugge": ("BEL_PRO", "Belgian Pro League", "europe"),
    "anderlecht": ("BEL_PRO", "Belgian Pro League", "europe"),
    "union st.-gilloise": ("BEL_PRO", "Belgian Pro League", "europe"),
    "union saint-gilloise": ("BEL_PRO", "Belgian Pro League", "europe"),
    "sint-truidense": ("BEL_PRO", "Belgian Pro League", "europe"),
    "gent": ("BEL_PRO", "Belgian Pro League", "europe"),
    "genk": ("BEL_PRO", "Belgian Pro League", "europe"),
    "olympiacos": ("GRE_SL", "Super League Greece", "europe"),
    "panathinaikos": ("GRE_SL", "Super League Greece", "europe"),
    "paok": ("GRE_SL", "Super League Greece", "europe"),
    "aek athens": ("GRE_SL", "Super League Greece", "europe"),
    "celtic": ("SCO_PREM", "Scottish Premiership", "europe"),
    "rangers": ("SCO_PREM", "Scottish Premiership", "europe"),
    "hearts": ("SCO_PREM", "Scottish Premiership", "europe"),
    "aberdeen": ("SCO_PREM", "Scottish Premiership", "europe"),
    "rb salzburg": ("AUT_BL", "Austrian Bundesliga", "europe"),
    "salzburg": ("AUT_BL", "Austrian Bundesliga", "europe"),
    "sturm graz": ("AUT_BL", "Austrian Bundesliga", "europe"),
    "rapid vienna": ("AUT_BL", "Austrian Bundesliga", "europe"),
    "lask linz": ("AUT_BL", "Austrian Bundesliga", "europe"),
    "slavia prague": ("CZE_1", "Czech First League", "europe"),
    "sparta prague": ("CZE_1", "Czech First League", "europe"),
    "viktoria plzen": ("CZE_1", "Czech First League", "europe"),
    "fc lugano": ("SUI_SL", "Swiss Super League", "europe"),
    "young boys": ("SUI_SL", "Swiss Super League", "europe"),
    "basel": ("SUI_SL", "Swiss Super League", "europe"),
    "ferencvaros": ("HUN_NB1", "Nemzeti Bajnokság I", "europe"),
    "shakhtar donetsk": ("UKR_PL", "Ukrainian Premier League", "europe"),
    "dynamo kyiv": ("UKR_PL", "Ukrainian Premier League", "europe"),
    "dinamo zagreb": ("CRO_HNL", "Croatian HNL", "europe"),
    "red star belgrade": ("SRB_SL", "Serbian SuperLiga", "europe"),
    "crvena zvezda": ("SRB_SL", "Serbian SuperLiga", "europe"),
    "bodo/glimt": ("NOR_ELITE", "Eliteserien", "europe"),
    "molde": ("NOR_ELITE", "Eliteserien", "europe"),
    "viking fk": ("NOR_ELITE", "Eliteserien", "europe"),
    "fc copenhagen": ("DEN_SL", "Danish Superliga", "europe"),
    "midtjylland": ("DEN_SL", "Danish Superliga", "europe"),
    "malmo ff": ("SWE_ALL", "Allsvenskan", "europe"),
    "slovan bratislava": ("SVK_1", "Slovak Niké Liga", "europe"),
    "qarabag": ("AZE_PL", "Azerbaijan Premier League", "europe"),
    "sporting cp": ("PRIMEIRA_LIGA", "Primeira Liga", "europe"),
    "benfica": ("PRIMEIRA_LIGA", "Primeira Liga", "europe"),
    "fc porto": ("PRIMEIRA_LIGA", "Primeira Liga", "europe"),
    "braga": ("PRIMEIRA_LIGA", "Primeira Liga", "europe"),
    "psv eindhoven": ("EREDIVISIE", "Eredivisie", "europe"),
    "feyenoord": ("EREDIVISIE", "Eredivisie", "europe"),
    "ajax": ("EREDIVISIE", "Eredivisie", "europe"),
    "az alkmaar": ("EREDIVISIE", "Eredivisie", "europe"),
    "fc twente": ("EREDIVISIE", "Eredivisie", "europe"),
    "galatasaray": ("SUPER_LIG", "Turkish Süper Lig", "europe"),
    "fenerbahce": ("SUPER_LIG", "Turkish Süper Lig", "europe"),
    "besiktas": ("SUPER_LIG", "Turkish Süper Lig", "europe"),
    "trabzonspor": ("SUPER_LIG", "Turkish Süper Lig", "europe"),
    "al ain": ("UAE_PL", "UAE Pro League", "asia"),
    "al jazira club": ("UAE_PL", "UAE Pro League", "asia"),
    "al wahda fc": ("UAE_PL", "UAE Pro League", "asia"),
    "al wasl": ("UAE_PL", "UAE Pro League", "asia"),
    "shabab al ahli": ("UAE_PL", "UAE Pro League", "asia"),
    "al-rayyan sc": ("QAT_SL", "Qatar Stars League", "asia"),
    "al-gharafa": ("QAT_SL", "Qatar Stars League", "asia"),
    "al sadd": ("QAT_SL", "Qatar Stars League", "asia"),
    "johor darul ta'zim": ("MAS_SL", "Malaysia Super League", "asia"),
    "lion city sailors fc": ("SGP_PL", "Singapore Premier League", "asia"),
    "persib bandung": ("IDN_L1", "Liga 1 Indonesia", "asia"),
    "jeonbuk hyundai motors": ("KOR_K1", "K League 1", "asia"),
    "ulsan hd": ("KOR_K1", "K League 1", "asia"),
    "esteghlal fc": ("IRN_PG", "Persian Gulf Pro League", "asia"),
    "persepolis": ("IRN_PG", "Persian Gulf Pro League", "asia"),
    "al-shorta sc": ("IRQ_SL", "Iraq Stars League", "asia"),
    "arkadag fk": ("TKM_YL", "Ýokary Liga", "asia"),
    "pkr svay rieng": ("CAM_PL", "Cambodian Premier League", "asia"),
}

LEAGUE_BASE_ELO: Dict[str, float] = {
    "EPL": 1565.0,
    "LA_LIGA": 1555.0,
    "BUNDESLIGA": 1545.0,
    "SERIE_A": 1545.0,
    "LIGUE_1": 1525.0,
    "PRIMEIRA_LIGA": 1495.0,
    "EREDIVISIE": 1490.0,
    "BEL_PRO": 1480.0,
    "GRE_SL": 1465.0,
    "SCO_PREM": 1465.0,
    "AUT_BL": 1465.0,
    "DEN_SL": 1465.0,
    "CHAMPIONSHIP": 1465.0,
    "SUPER_LIG": 1465.0,
    "BRA_SERIE_A": 1495.0,
    "LIGA_ARG": 1480.0,
    "LIGA_MX": 1475.0,
    "COL_PRIMERA_A": 1455.0,
    "CHI_PRIMERA": 1445.0,
    "URU_PRIMERA": 1445.0,
    "ECU_LIGAPRO": 1445.0,
    "PER_LIGA1": 1430.0,
    "MLS": 1460.0,
    "SAUDI_PRO": 1455.0,
    "J_LEAGUE": 1455.0,
    "CHN_CSL": 1435.0,
    "AUS_ALEAGUE": 1435.0,
    "THA_L1": 1415.0,
    "ISL": 1410.0,
    "RSA_PSL": 1435.0,
    "NGA_NPFL": 1415.0,
}


def are_leagues_compatible(c1: str, c2: str) -> bool:
    """Return True if two league codes can legitimately share the same club/national team."""
    u1, u2 = (c1 or "").upper(), (c2 or "").upper()
    if not u1 or not u2 or u1 == u2:
        return True
    if (u1 in NATIONAL_TEAM_LEAGUES) != (u2 in NATIONAL_TEAM_LEAGUES):
        return False
    r1 = REGION_BY_LEAGUE.get(u1)
    r2 = REGION_BY_LEAGUE.get(u2)
    if r1 and r2 and r1 != r2:
        return False
    if u1 not in CONTINENTAL_AND_CUP_LEAGUES and u2 not in CONTINENTAL_AND_CUP_LEAGUES:
        if {u1, u2} != {"EPL", "CHAMPIONSHIP"}:
            return False
    return True


def _expected_score(elo_a: float, elo_b: float) -> float:
    return 1.0 / (1.0 + 10.0 ** ((elo_b - elo_a) / 400.0))


def compute_global_power_rankings(
    db: Session,
    region: str = "all",
    league: Optional[str] = None,
    q: Optional[str] = None,
    min_played: int = 3,
    limit: int = 200,
) -> Dict[str, Any]:
    """Compute cross-league club power rankings normalized across split-year and yearly leagues."""
    leagues = db.query(League).all()
    league_by_id = {lg.id: lg for lg in leagues}
    club_league_ids = {
        lg.id for lg in leagues if (lg.code or "").upper() not in NATIONAL_TEAM_LEAGUES
    }

    teams = db.query(Team).all()
    team_by_id = {t.id: t for t in teams}

    all_club_matches: List[Match] = (
        db.query(Match)
        .filter(
            Match.league_id.in_(list(club_league_ids)),
            Match.status == "FINISHED",
            Match.home_score.isnot(None),
            Match.away_score.isnot(None),
        )
        .order_by(Match.kickoff_at.asc())
        .all()
    )

    if not all_club_matches:
        return {
            "region": region,
            "methodology": {},
            "total": 0,
            "region_counts": {"all": 0, "europe": 0, "asia": 0, "americas": 0, "africa": 0},
            "rankings": [],
        }

    # 1. Seed initial Elo from each club's primary domestic league tier
    elo: Dict[int, float] = {}
    for tid, t in team_by_id.items():
        lg = league_by_id.get(t.league_id)
        code = (lg.code or "").upper() if lg else ""
        elo[tid] = LEAGUE_BASE_ELO.get(code, 1460.0)

    latest_dt = max(
        (m.kickoff_at for m in all_club_matches if m.kickoff_at is not None),
        default=datetime.now(timezone.utc),
    )

    # 2. Chronological cross-competition Elo (domestic + UCL/UEL/UECL/ACL/cups)
    for m in all_club_matches:
        hid, aid = m.home_team_id, m.away_team_id
        if not hid or not aid:
            continue
        ra = elo.get(hid, 1460.0) + 50.0
        rb = elo.get(aid, 1460.0)
        exp_a = _expected_score(ra, rb)
        hs, as_ = int(m.home_score), int(m.away_score)
        sa = 1.0 if hs > as_ else (0.5 if hs == as_ else 0.0)
        gd_mult = 1.0 + min(0.5, abs(hs - as_) * 0.12)
        days_ago = (
            (latest_dt - m.kickoff_at).total_seconds() / 86400.0
            if m.kickoff_at is not None
            else 0.0
        )
        decay = 0.50 + 0.50 * time_decay_weight(days_ago, half_life_days=210.0)
        lg = league_by_id.get(m.league_id)
        lg_code = (lg.code or "").upper() if lg else ""
        comp_weight = 1.15 if lg_code in ("UCL", "UEL", "ACL_ELITE") else 1.0
        k = 20.0 * gd_mult * decay * comp_weight
        elo[hid] = elo.get(hid, 1460.0) + k * (sa - exp_a)
        elo[aid] = elo.get(aid, 1460.0) + k * ((1.0 - sa) - (1.0 - exp_a))

    # 3. Group matches by league and isolate each competition's ACTIVE season
    matches_by_league: Dict[int, List[Match]] = defaultdict(list)
    for m in all_club_matches:
        matches_by_league[m.league_id].append(m)

    season_stats: Dict[int, Dict[str, Any]] = {}
    recent_form: Dict[int, List[str]] = defaultdict(list)
    team_comp_counts: Dict[int, Dict[int, int]] = defaultdict(lambda: defaultdict(int))

    def _ensure(tid: int) -> Dict[str, Any]:
        if tid not in season_stats:
            season_stats[tid] = {
                "played": 0,
                "won": 0,
                "drawn": 0,
                "lost": 0,
                "gf": 0,
                "ga": 0,
                "points": 0,
                "opp_elo_sum": 0.0,
                "recent_pts": [],
                "leagues_played": set(),
            }
        return season_stats[tid]

    active_season_matches: List[Tuple[Match, str]] = []
    for lg_id, lg_matches in matches_by_league.items():
        lg = league_by_id.get(lg_id)
        lg_code = (lg.code or "").upper() if lg else ""
        curr = extract_current_season_matches(lg_matches, lg_code)
        for m in curr:
            active_season_matches.append((m, lg_code))

    active_season_matches.sort(key=lambda x: x[0].kickoff_at or latest_dt)

    for m, lg_code in active_season_matches:
        hid, aid = m.home_team_id, m.away_team_id
        if not hid or not aid:
            continue
        sh = _ensure(hid)
        sa_st = _ensure(aid)
        hs, as_ = int(m.home_score), int(m.away_score)

        sh["played"] += 1
        sa_st["played"] += 1
        sh["gf"] += hs
        sh["ga"] += as_
        sa_st["gf"] += as_
        sa_st["ga"] += hs
        sh["leagues_played"].add(lg_code)
        sa_st["leagues_played"].add(lg_code)
        sh["opp_elo_sum"] += elo.get(aid, 1460.0)
        sa_st["opp_elo_sum"] += elo.get(hid, 1460.0)
        team_comp_counts[hid][m.league_id] += 1
        team_comp_counts[aid][m.league_id] += 1

        if hs > as_:
            sh["won"] += 1
            sh["points"] += 3
            sa_st["lost"] += 1
            sh["recent_pts"].append(3)
            sa_st["recent_pts"].append(0)
            recent_form[hid].append("W")
            recent_form[aid].append("L")
        elif hs == as_:
            sh["drawn"] += 1
            sa_st["drawn"] += 1
            sh["points"] += 1
            sa_st["points"] += 1
            sh["recent_pts"].append(1)
            sa_st["recent_pts"].append(1)
            recent_form[hid].append("D")
            recent_form[aid].append("D")
        else:
            sa_st["won"] += 1
            sa_st["points"] += 3
            sh["lost"] += 1
            sh["recent_pts"].append(0)
            sa_st["recent_pts"].append(3)
            recent_form[hid].append("L")
            recent_form[aid].append("W")

    all_rows: List[Dict[str, Any]] = []
    region_counts = {"all": 0, "europe": 0, "asia": 0, "americas": 0, "africa": 0}

    for tid, st in season_stats.items():
        played = st["played"]
        if played < min_played:
            continue
        t = team_by_id.get(tid)
        if t is None:
            continue

        primary_lg = league_by_id.get(t.league_id)
        if primary_lg is None or (primary_lg.code or "").upper() in CONTINENTAL_AND_CUP_LEAGUES:
            dom_candidates = [
                (lg_id, cnt)
                for lg_id, cnt in team_comp_counts[tid].items()
                if lg_id in league_by_id
                and (league_by_id[lg_id].code or "").upper() not in CONTINENTAL_AND_CUP_LEAGUES
            ]
            if dom_candidates:
                best_dom_id = max(dom_candidates, key=lambda kv: kv[1])[0]
                primary_lg = league_by_id.get(best_dom_id)
            elif primary_lg is None and team_comp_counts[tid]:
                top_lg_id = max(team_comp_counts[tid].items(), key=lambda kv: kv[1])[0]
                primary_lg = league_by_id.get(top_lg_id)

        lg_code = (primary_lg.code or "LEAGUE").upper() if primary_lg else "LEAGUE"
        lg_name = primary_lg.name if primary_lg else "Club"
        club_region = REGION_BY_LEAGUE.get(lg_code, "europe")

        if lg_code in DOMESTIC_CUP_ONLY_LEAGUES and st["leagues_played"].issubset(DOMESTIC_CUP_ONLY_LEAGUES):
            continue

        if lg_code in CONTINENTAL_AND_CUP_LEAGUES:
            override = CLUB_DOMESTIC_LEAGUE_OVERRIDES.get(t.name.strip().lower())
            if override:
                lg_code, lg_name, club_region = override
        season_type = "Yearly (2026)" if lg_code in CALENDAR_YEAR_LEAGUES else "Split-Year (2026/27)"

        ppg = round(st["points"] / played, 2)
        gd = st["gf"] - st["ga"]
        gd_per_game = round(gd / played, 2)
        win_pct = round((st["won"] / played) * 100.0, 1)
        club_elo = round(elo.get(tid, 1460.0), 1)

        # Sample-confidence shrinkage + Strength-of-Schedule & Recent-6 Momentum
        sample_conf = min(1.0, played / 8.0)
        adj_ppg = (sample_conf * ppg) + ((1.0 - sample_conf) * 1.35)
        avg_opp_elo = round(st["opp_elo_sum"] / played, 1)
        sos_delta = max(-0.35, min(0.45, (avg_opp_elo - 1500.0) / 380.0))
        sos_adj_ppg = max(0.0, adj_ppg + sample_conf * sos_delta)
        adj_gd_pg = sample_conf * gd_per_game

        rec6 = st["recent_pts"][-6:]
        recent_6_ppg = (sum(rec6) / len(rec6)) if rec6 else adj_ppg

        # Normalized 0-100 Power Score:
        # 45% Cross-Competition Elo + 30% Schedule-Adjusted PPG + 15% GD/Game + 10% Recent-6 Momentum
        elo_component = max(0.0, min(45.0, ((club_elo - 1320.0) / 430.0) * 45.0))
        ppg_component = max(0.0, min(30.0, (sos_adj_ppg / 3.2) * 30.0))
        gd_component = max(0.0, min(15.0, ((adj_gd_pg + 1.5) / 3.5) * 15.0))
        mom_component = max(0.0, min(10.0, (recent_6_ppg / 3.0) * 10.0))
        power_score = round(
            min(99.9, max(10.0, elo_component + ppg_component + gd_component + mom_component)),
            1,
        )

        region_counts["all"] += 1
        if club_region in region_counts:
            region_counts[club_region] += 1

        all_rows.append({
            "team_id": tid,
            "team_name": t.name,
            "logo": t.logo_url or "",
            "league_code": lg_code,
            "league_name": lg_name,
            "region": club_region,
            "season_type": season_type,
            "played": played,
            "won": st["won"],
            "drawn": st["drawn"],
            "lost": st["lost"],
            "gf": st["gf"],
            "ga": st["ga"],
            "gd": gd,
            "points": st["points"],
            "ppg": ppg,
            "gd_per_game": gd_per_game,
            "win_pct": win_pct,
            "elo": club_elo,
            "avg_opp_elo": avg_opp_elo,
            "power_score": power_score,
            "form_l5": "".join(recent_form[tid][-5:]) or "—",
        })

    # Sort globally by Power Score, then Elo, then PPG
    all_rows.sort(key=lambda r: (r["power_score"], r["elo"], r["ppg"], r["gd_per_game"]), reverse=True)
    for g_idx, item in enumerate(all_rows, start=1):
        item["global_rank"] = g_idx

    reg_clean = (region or "all").strip().lower()
    filtered = all_rows
    if reg_clean in ("europe", "asia", "americas", "africa"):
        filtered = [r for r in filtered if r["region"] == reg_clean]
    if league:
        lg_f = league.strip().upper()
        filtered = [r for r in filtered if r["league_code"] == lg_f]
    if q:
        q_low = q.strip().lower()
        filtered = [
            r for r in filtered
            if q_low in r["team_name"].lower() or q_low in r["league_name"].lower()
        ]

    for r_idx, item in enumerate(filtered, start=1):
        item["rank"] = r_idx

    return {
        "region": reg_clean,
        "total": len(filtered),
        "region_counts": region_counts,
        "methodology": {
            "season_normalization": "Gap-aware (>=35d off-season) + Split-Year (Aug-May) vs Calendar-Year (Jan-Dec) isolation",
            "rate_normalization": "Per-game PPG & GD/G with 8-match Bayesian sample-confidence shrinkage",
            "cross_league_calibration": "Chronological Time-Decay Elo seeded by tier and calibrated via UCL/UEL/ACL cross-play",
        },
        "rankings": filtered[:limit],
    }
