"""Football Player Goalscorer & xG Share Engine.

Adapted from open-source GitHub methodologies:
- martineastwood/penaltyblog (Poisson / Dixon-Coles goal intensity & fair odds)
- ML-KULeuven/soccer_xg (player xG share, expected shots & shots-on-target conversion)
"""
from __future__ import annotations

import json
import logging
import math
import os
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

_ROSTER_CACHE: Dict[str, Dict[str, Any]] = {}
_DEF_ROSTER_CACHE: Dict[str, Dict[str, Any]] = {}
_ROSTER_TTL = 3600  # 1 hour cache for team attacking rosters


def _fair_odds(prob_pct: float) -> float:
    p = max(2.5, min(95.0, prob_pct))
    return round(max(1.05, (100.0 / p) * 0.94), 2)


def _poisson_cdf(k: int, lam: float) -> float:
    lam = max(0.05, lam)
    total = 0.0
    for i in range(k + 1):
        total += math.exp(-lam) * (lam ** i) / math.factorial(i)
    return min(0.999, max(0.001, total))


def _fetch_team_roster_by_role_espn(team_name: str) -> Tuple[List[Tuple[str, str]], List[Tuple[str, str]]]:
    """Fetch top attackers and defenders/holding mids for a football club via ESPN."""
    if os.environ.get("PYTEST_CURRENT_TEST") or not team_name:
        return [], []
    key = team_name.strip().lower()
    now = time.time()
    cached = _ROSTER_CACHE.get(key)
    cached_def = _DEF_ROSTER_CACHE.get(key)
    if cached and cached_def and (now - cached["ts"] < _ROSTER_TTL):
        return cached["players"], cached_def["players"]

    attackers: List[Tuple[str, str]] = []
    defenders: List[Tuple[str, str]] = []
    try:
        q = urllib.parse.quote(team_name)
        search_url = f"https://site.api.espn.com/apis/common/v3/search?query={q}&type=team&sport=soccer&limit=3"
        req = urllib.request.Request(search_url, headers={"User-Agent": "TacticX-Football/1.0"})
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            if resp.status == 200:
                sdata = json.loads(resp.read().decode("utf-8"))
                items = sdata.get("items") or []
                if items:
                    team_id = items[0].get("id")
                    league_slug = items[0].get("league") or "eng.1"
                    if team_id:
                        rurl = f"https://site.api.espn.com/apis/site/v2/sports/soccer/{league_slug}/teams/{team_id}/roster"
                        rreq = urllib.request.Request(rurl, headers={"User-Agent": "TacticX-Football/1.0"})
                        with urllib.request.urlopen(rreq, timeout=2.5) as rresp:
                            if rresp.status == 200:
                                rdata = json.loads(rresp.read().decode("utf-8"))
                                forwards, mids, defs = [], [], []
                                for ath in rdata.get("athletes") or []:
                                    nm = ath.get("displayName") or ath.get("fullName")
                                    pos = ((ath.get("position") or {}).get("abbreviation") or "").upper()
                                    if not nm:
                                        continue
                                    if pos in ("F", "FW", "ST", "CF", "LW", "RW"):
                                        forwards.append((nm, "Forward"))
                                    elif pos in ("M", "MF", "AM", "CM", "CAM", "DM", "CDM"):
                                        mids.append((nm, "Midfielder"))
                                    elif pos in ("D", "DF", "CB", "LB", "RB", "WB", "LWB", "RWB"):
                                        defs.append((nm, "Defender"))
                                attackers = (forwards[:3] + mids[:2])[:4]
                                defenders = (mids[:2] + defs[:3])[:4]
    except Exception as exc:
        logger.debug("ESPN soccer roster lookup skipped for %s: %s", team_name, exc)

    _ROSTER_CACHE[key] = {"ts": now, "players": attackers}
    _DEF_ROSTER_CACHE[key] = {"ts": now, "players": defenders}
    return attackers, defenders


def _fetch_team_attackers_espn(team_name: str) -> List[Tuple[str, str]]:
    attackers, _ = _fetch_team_roster_by_role_espn(team_name)
    return attackers


def compute_football_player_scoring(
    home_team: str,
    away_team: str,
    home_split: Dict[str, Any],
    away_split: Dict[str, Any],
) -> Dict[str, Any]:
    """Compute Poisson Anytime/First/2+ Goalscorer probabilities & xG/Shots projections."""
    h_played = max(1, int(home_split.get("played") or 0))
    a_played = max(1, int(away_split.get("played") or 0))

    h_gf_pg = (float(home_split.get("gf") or 0) / h_played) if home_split.get("played") else 1.55
    h_ga_pg = (float(home_split.get("ga") or 0) / h_played) if home_split.get("played") else 1.10
    a_gf_pg = (float(away_split.get("gf") or 0) / a_played) if away_split.get("played") else 1.25
    a_ga_pg = (float(away_split.get("ga") or 0) / a_played) if away_split.get("played") else 1.35

    # Dixon-Coles style attack/defense blend for team expected goals (lambda)
    lam_home = round(max(0.55, min(3.40, 0.55 * h_gf_pg + 0.45 * a_ga_pg)), 2)
    lam_away = round(max(0.45, min(3.10, 0.55 * a_gf_pg + 0.45 * h_ga_pg)), 2)
    lam_total = max(0.8, lam_home + lam_away)

    role_profiles = [
        ("Primary Striker (#9)", "Forward", 0.34, 0.125),
        ("Inverted Winger", "Forward", 0.23, 0.105),
        ("Attacking Midfielder", "Midfielder", 0.17, 0.088),
        ("Box-to-Box Midfielder", "Midfielder", 0.10, 0.072),
    ]

    def _build_team_players(team_name: str, lam_team: float, opp_ga_pg: float) -> List[Dict[str, Any]]:
        espn_players = _fetch_team_attackers_espn(team_name)
        out: List[Dict[str, Any]] = []
        for idx, (default_lbl, default_pos, xg_share, xg_per_shot) in enumerate(role_profiles):
            if idx < len(espn_players):
                pname, pos = espn_players[idx]
            else:
                pname, pos = f"{team_name} {default_lbl}", default_pos

            player_xg = round(max(0.06, lam_team * xg_share), 2)
            # Poisson P(X >= 1) = 1 - exp(-lambda)
            p_anytime = round((1.0 - math.exp(-player_xg)) * 100.0, 1)
            # Poisson P(X >= 2) = 1 - exp(-lambda)*(1 + lambda)
            p_brace = round(max(1.2, (1.0 - math.exp(-player_xg) * (1.0 + player_xg)) * 100.0), 1)
            # First goalscorer share
            p_first = round(max(2.0, (player_xg / lam_total) * (1.0 - math.exp(-lam_total)) * 100.0), 1)
            exp_shots = round(player_xg / xg_per_shot, 1)
            exp_sot = round(exp_shots * 0.39, 1)

            if p_anytime >= 36.0:
                verdict = "Top Scorer Pick"
            elif p_anytime >= 24.0:
                verdict = "Value Anytime"
            else:
                verdict = "Longshot"

            out.append({
                "player": pname,
                "team": team_name,
                "role": pos,
                "expected_xg": player_xg,
                "expected_shots": exp_shots,
                "expected_sot": exp_sot,
                "anytime_prob": p_anytime,
                "anytime_odds": _fair_odds(p_anytime),
                "first_goal_prob": p_first,
                "first_goal_odds": _fair_odds(p_first),
                "brace_prob": p_brace,
                "brace_odds": _fair_odds(p_brace),
                "verdict": verdict,
                "reason": f"{round(xg_share * 100)}% team xG share · Opp concedes {round(opp_ga_pg, 2)}/g",
            })
        return out

    home_players = _build_team_players(home_team, lam_home, a_ga_pg)
    away_players = _build_team_players(away_team, lam_away, h_ga_pg)
    all_players = sorted(home_players + away_players, key=lambda x: x["anytime_prob"], reverse=True)

    return {
        "methodology": "Poisson Player xG Share (penaltyblog + soccer_xg model)",
        "team_xg": {
            "home_team": home_team,
            "away_team": away_team,
            "home_xg": lam_home,
            "away_xg": lam_away,
            "total_xg": round(lam_total, 2),
        },
        "top_picks": all_players[:3],
        "players": all_players,
    }


def compute_football_card_analytics(
    home_team: str,
    away_team: str,
    home_yc_avg: float = 1.85,
    away_yc_avg: float = 2.05,
    home_rc_avg: float = 0.08,
    away_rc_avg: float = 0.10,
) -> Dict[str, Any]:
    """Compute Poisson Yellow Cards, Red Cards, Card Lines & Possible Player Bookings."""
    lam_home_yc = round(max(0.8, min(4.2, home_yc_avg)), 2)
    lam_away_yc = round(max(0.8, min(4.5, away_yc_avg)), 2)
    lam_total_yc = round(lam_home_yc + lam_away_yc, 2)

    lam_home_rc = round(max(0.03, min(0.35, home_rc_avg)), 2)
    lam_away_rc = round(max(0.03, min(0.38, away_rc_avg)), 2)
    lam_total_rc = round(lam_home_rc + lam_away_rc, 2)

    booking_pts = round(lam_total_yc * 10.0 + lam_total_rc * 25.0, 1)

    # Total Cards Over/Under Ladder (2.5, 3.5, 4.5, 5.5)
    lam_total_cards = lam_total_yc + lam_total_rc
    card_lines = []
    for ln in (2.5, 3.5, 4.5, 5.5):
        p_u = round(_poisson_cdf(int(math.floor(ln)), lam_total_cards) * 100.0, 1)
        p_o = round(100.0 - p_u, 1)
        card_lines.append({
            "line": ln,
            "over_prob": p_o,
            "over_odds": _fair_odds(p_o),
            "under_prob": p_u,
            "under_odds": _fair_odds(p_u),
        })

    # Pick the closest balanced/edge line (usually 3.5 or 4.5)
    best_line = min(card_lines, key=lambda x: abs(x["line"] - lam_total_cards))
    cards_pick_over = best_line["over_prob"] >= best_line["under_prob"]
    cards_rec_prob = best_line["over_prob"] if cards_pick_over else best_line["under_prob"]
    cards_rec = {
        "pick": f"{'Over' if cards_pick_over else 'Under'} {best_line['line']} Total Cards",
        "confidence": "Strong" if cards_rec_prob >= 60.0 else "Lean",
        "prob": cards_rec_prob,
        "odds": best_line["over_odds"] if cards_pick_over else best_line["under_odds"],
        "reason": f"Combined team rate projects {lam_total_yc} yellows & {lam_total_rc} reds ({booking_pts} booking pts)",
    }

    # Red Card Shown in Match (Yes / No)
    p_red_yes = round((1.0 - math.exp(-lam_total_rc)) * 100.0, 1)
    p_red_no = round(100.0 - p_red_yes, 1)
    red_rec = {
        "pick": "Red Card in Match: Yes" if p_red_yes >= 22.0 else "Red Card in Match: No",
        "prob": p_red_yes if p_red_yes >= 22.0 else p_red_no,
        "odds": _fair_odds(p_red_yes if p_red_yes >= 22.0 else p_red_no),
        "reason": f"Combined red card intensity λ={lam_total_rc} ({p_red_yes}% chance of a sending-off)",
    }

    # Team Most Cards (Poisson difference approx)
    total_yc_sum = max(0.5, lam_home_yc + lam_away_yc)
    p_tie = round(max(14.0, 24.0 - abs(lam_home_yc - lam_away_yc) * 6.0), 1)
    rem_p = 100.0 - p_tie
    p_home_most = round(rem_p * (lam_home_yc / total_yc_sum), 1)
    p_away_most = round(100.0 - p_tie - p_home_most, 1)
    most_cards_side = home_team if p_home_most >= p_away_most else away_team
    most_cards_p = max(p_home_most, p_away_most)
    team_most_cards = {
        "home_prob": p_home_most,
        "home_odds": _fair_odds(p_home_most),
        "tie_prob": p_tie,
        "tie_odds": _fair_odds(p_tie),
        "away_prob": p_away_most,
        "away_odds": _fair_odds(p_away_most),
        "recommendation": {
            "pick": f"{most_cards_side} Most Cards",
            "prob": most_cards_p,
            "odds": _fair_odds(most_cards_p),
            "reason": f"{home_team} avg {lam_home_yc} YC/g vs {away_team} avg {lam_away_yc} YC/g",
        },
    }

    # Possible Player Bookings (Defenders & Holding Midfielders)
    card_roles = [
        ("Holding Midfielder (#6)", "Midfielder", 0.24, 1.9),
        ("Center Back (#4)", "Defender", 0.21, 1.5),
        ("Fullback (#2/#3)", "Defender", 0.18, 1.4),
        ("Box-to-Box Midfielder (#8)", "Midfielder", 0.16, 1.6),
    ]

    def _build_team_bookings(team_name: str, lam_yc: float, lam_rc: float) -> List[Dict[str, Any]]:
        _, espn_defs = _fetch_team_roster_by_role_espn(team_name)
        out: List[Dict[str, Any]] = []
        for idx, (default_lbl, default_pos, yc_share, avg_fouls) in enumerate(card_roles):
            if idx < len(espn_defs):
                pname, pos = espn_defs[idx]
            else:
                pname, pos = f"{team_name} {default_lbl}", default_pos
            p_lam_yc = max(0.08, lam_yc * yc_share)
            p_lam_rc = max(0.008, lam_rc * yc_share)
            p_yc = round((1.0 - math.exp(-p_lam_yc)) * 100.0, 1)
            p_rc = round(max(0.8, (1.0 - math.exp(-p_lam_rc)) * 100.0), 1)
            verdict = "Top Card Pick" if p_yc >= 32.0 else ("Value Booking" if p_yc >= 24.0 else "Watchlist")
            out.append({
                "player": pname,
                "team": team_name,
                "role": pos,
                "expected_fouls": round(avg_fouls * (lam_yc / 1.9), 1),
                "yellow_prob": p_yc,
                "yellow_odds": _fair_odds(p_yc),
                "red_prob": p_rc,
                "red_odds": _fair_odds(p_rc),
                "verdict": verdict,
                "reason": f"{round(yc_share * 100)}% team booking share · {round(avg_fouls * (lam_yc / 1.9), 1)} fouls/g",
            })
        return out

    all_bookings = sorted(
        _build_team_bookings(home_team, lam_home_yc, lam_home_rc)
        + _build_team_bookings(away_team, lam_away_yc, lam_away_rc),
        key=lambda x: x["yellow_prob"],
        reverse=True,
    )

    return {
        "methodology": "Poisson Discipline & Booking Share Model",
        "summary": {
            "home_team": home_team,
            "away_team": away_team,
            "home_yellow_xg": lam_home_yc,
            "away_yellow_xg": lam_away_yc,
            "total_yellow_xg": lam_total_yc,
            "home_red_xg": lam_home_rc,
            "away_red_xg": lam_away_rc,
            "total_red_xg": lam_total_rc,
            "booking_points": booking_pts,
        },
        "total_cards_ladder": card_lines,
        "cards_recommendation": cards_rec,
        "red_card_market": {
            "yes_prob": p_red_yes,
            "yes_odds": _fair_odds(p_red_yes),
            "no_prob": p_red_no,
            "no_odds": _fair_odds(p_red_no),
            "recommendation": red_rec,
        },
        "team_most_cards": team_most_cards,
        "top_booking_picks": all_bookings[:3],
        "possible_bookings": all_bookings,
    }
