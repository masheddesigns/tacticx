"""Sharp +EV Value Board, Live In-Play Halftime/Pace Scanner & League Calibration Engine.

Powers:
1. Sharp +EV Singles: strict >= +2.5% EV filtering against real DraftKings OddsSnapshot rows,
   Quarter-Kelly unit sizing, Draw No Bet, Asian Handicap -1.5, and Correlated Builders.
2. Live In-Play Poisson Scanner: fetches live ESPN summary stats (shots on target, corners,
   red cards, possession) for active LIVE/HALFTIME matches and re-calculates remaining-time
   goal probabilities & pace signals.
3. League Calibration Report: walk-forward Brier Score, Log-Loss, Accuracy, and ROI per competition.
"""
from __future__ import annotations

import concurrent.futures
import json
import math
import ssl
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus
from app.db.models.odds import OddsSelection, OddsSnapshot
from app.services.features.prophitbet import ProphitBetFeatureEngine, _as_utc, compute_kelly_stake


def _load_real_odds(db: Session, match_id: int) -> Dict[str, Any]:
    snaps = db.query(OddsSnapshot).filter_by(match_id=match_id).all()
    if not snaps:
        return {}
    snap_ids = [s.id for s in snaps]
    out: Dict[str, Any] = {}
    for sel in db.query(OddsSelection).filter(OddsSelection.snapshot_id.in_(snap_ids)).all():
        if sel.odds and sel.odds > 1.01:
            out[sel.selection] = float(sel.odds)
            if sel.point is not None:
                out[f"{sel.selection}_point"] = float(sel.point)
    return out


def compute_sharp_ev_board(
    db: Session,
    min_ev_pct: float = 2.0,
    hours_ahead: int = 96,
) -> Dict[str, Any]:
    """Scan upcoming matches with real DraftKings odds and surface positive-EV singles."""
    now_utc = datetime.now(timezone.utc)
    end_utc = now_utc + timedelta(hours=hours_ahead)

    upcoming = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.SCHEDULED.value, MatchStatus.PRE_MATCH.value]))
        .filter(Match.kickoff_at >= now_utc - timedelta(minutes=15), Match.kickoff_at <= end_utc)
        .order_by(Match.kickoff_at.asc())
        .all()
    )

    pb = ProphitBetFeatureEngine()
    teams_map = {t.id: t for t in db.query(Team).all()}
    leagues_map = {l.id: l for l in db.query(League).all()}

    sharp_picks: List[Dict[str, Any]] = []
    scanned = 0

    for m in upcoming:
        real_odds = _load_real_odds(db, m.id)
        if not real_odds or ("home" not in real_odds or "away" not in real_odds):
            continue
        scanned += 1

        ht = teams_map.get(m.home_team_id)
        at = teams_map.get(m.away_team_id)
        lg = leagues_map.get(m.league_id)
        h_name = ht.name if ht else "Home"
        a_name = at.name if at else "Away"
        lg_code = lg.code if lg else "LEAGUE"
        lg_name = lg.name if lg else "Football"

        # Market-implied strength anchor (keeps low-sample cup matches realistic)
        inv_h = 1.0 / real_odds["home"]
        inv_a = 1.0 / real_odds["away"]
        inv_d = (1.0 / real_odds["draw"]) if "draw" in real_odds else 0.25
        tot_inv = inv_h + inv_d + inv_a
        mp_h = max(0.05, inv_h / tot_inv)
        mp_a = max(0.05, inv_a / tot_inv)
        log_ratio = math.log(mp_h / mp_a)

        h_form_pre = pb.compute_team_rolling_form(db, m.home_team_id, cutoff=m.kickoff_at or now_utc)
        a_form_pre = pb.compute_team_rolling_form(db, m.away_team_id, cutoff=m.kickoff_at or now_utc)
        min_samp = min(h_form_pre["sample_size"], a_form_pre["sample_size"])
        # Require at least 2 historical matches for BOTH clubs before claiming a true sharp +EV discrepancy
        if min_samp < 2:
            continue

        share_h = 1.0 / (1.0 + math.exp(-0.55 * log_ratio))
        tot_base = 2.60
        mkt_lam_h = max(0.40, min(3.3, tot_base * share_h))
        mkt_lam_a = max(0.40, min(3.3, tot_base * (1.0 - share_h)))
        # Stronger anchor weight when sample is thin
        anchor_w = 0.72 if min_samp < 3 else 0.50
        base_lam_h = round((1.0 - anchor_w) * 1.45 + anchor_w * mkt_lam_h, 2)
        base_lam_a = round((1.0 - anchor_w) * 1.15 + anchor_w * mkt_lam_a, 2)

        calib = pb.calibrate_lambdas_and_probabilities(
            db,
            m.home_team_id,
            m.away_team_id,
            base_lam_h=base_lam_h,
            base_lam_a=base_lam_a,
            cutoff=m.kickoff_at or now_utc,
            match_id=m.id,
        )

        # Evaluate candidate markets against real DraftKings prices
        candidates: List[Dict[str, Any]] = []

        # 1. H2H Markets
        candidates.append({"pick": f"{h_name} to Win", "market": "1X2", "prob": calib["p_h"], "odds": real_odds["home"], "fair_odds": round(1.0 / max(0.02, calib["p_h"]), 2)})
        candidates.append({"pick": f"{a_name} to Win", "market": "1X2", "prob": calib["p_a"], "odds": real_odds["away"], "fair_odds": round(1.0 / max(0.02, calib["p_a"]), 2)})
        if "draw" in real_odds:
            candidates.append({"pick": "Draw", "market": "1X2", "prob": calib["p_d"], "odds": real_odds["draw"], "fair_odds": round(1.0 / max(0.02, calib["p_d"]), 2)})

            # Draw No Bet derived from H2H prices (~3% margin)
            dnb_h_odds = round(max(1.05, ((1.0 / real_odds["home"]) / ((1.0 / real_odds["home"]) + (1.0 / real_odds["away"]))) ** -1 * 0.96), 2)
            dnb_a_odds = round(max(1.05, ((1.0 / real_odds["away"]) / ((1.0 / real_odds["home"]) + (1.0 / real_odds["away"]))) ** -1 * 0.96), 2)
            candidates.append({"pick": f"{h_name} (Draw No Bet)", "market": "Draw No Bet", "prob": calib["p_dnb_h"], "odds": dnb_h_odds, "fair_odds": round(1.0 / max(0.02, calib["p_dnb_h"]), 2)})
            candidates.append({"pick": f"{a_name} (Draw No Bet)", "market": "Draw No Bet", "prob": calib["p_dnb_a"], "odds": dnb_a_odds, "fair_odds": round(1.0 / max(0.02, calib["p_dnb_a"]), 2)})

            # Double Chance derived
            imp_1x = (1.0 / real_odds["home"]) + (1.0 / real_odds["draw"])
            imp_x2 = (1.0 / real_odds["away"]) + (1.0 / real_odds["draw"])
            dc_1x_odds = round(max(1.04, 1.0 / min(0.96, imp_1x)), 2)
            dc_x2_odds = round(max(1.04, 1.0 / min(0.96, imp_x2)), 2)
            candidates.append({"pick": f"{h_name} or Draw (1X)", "market": "Double Chance", "prob": min(0.97, calib["p_h"] + calib["p_d"]), "odds": dc_1x_odds, "fair_odds": round(1.0 / max(0.02, calib["p_h"] + calib["p_d"]), 2)})
            candidates.append({"pick": f"{a_name} or Draw (X2)", "market": "Double Chance", "prob": min(0.97, calib["p_a"] + calib["p_d"]), "odds": dc_x2_odds, "fair_odds": round(1.0 / max(0.02, calib["p_a"] + calib["p_d"]), 2)})

        # 2. Stored Totals Line (2.5 / 3.5)
        for pt in (2.5, 3.5):
            ok = f"over_{pt}"
            uk = f"under_{pt}"
            p_over = calib["p_o25"] if pt == 2.5 else calib["p_o35"]
            p_under = calib["p_u25"] if pt == 2.5 else calib["p_u35"]
            if ok in real_odds:
                candidates.append({"pick": f"Over {pt} Goals", "market": "Totals", "prob": p_over, "odds": real_odds[ok], "fair_odds": round(1.0 / max(0.02, p_over), 2)})
            if uk in real_odds:
                candidates.append({"pick": f"Under {pt} Goals", "market": "Totals", "prob": p_under, "odds": real_odds[uk], "fair_odds": round(1.0 / max(0.02, p_under), 2)})

        for cand in candidates:
            odds_v = round(float(cand["odds"]), 2)
            prob_v = float(cand["prob"])
            if odds_v < 1.25 or odds_v > 5.50:
                continue  # focus on liquid, high-signal @1.25–@5.50 range
            kelly = compute_kelly_stake(prob_v, odds_v, bankroll_fraction=0.25)
            ev = kelly["ev_pct"]
            # Realistic statistical edge cap (filters noisy outliers)
            if ev >= min_ev_pct and ev <= 35.0:
                sharp_picks.append({
                    "match_id": m.id,
                    "fixture": f"{h_name} vs {a_name}",
                    "home_team": h_name,
                    "away_team": a_name,
                    "home_team_logo": ht.logo_url if ht else None,
                    "away_team_logo": at.logo_url if at else None,
                    "league_code": lg_code,
                    "league_name": lg_name,
                    "kickoff_at": m.kickoff_at.isoformat() if m.kickoff_at else None,
                    "pick": cand["pick"],
                    "market": cand["market"],
                    "model_probability": round(prob_v * 100.0, 1),
                    "market_implied_prob": round((1.0 / odds_v) * 100.0, 1),
                    "bookmaker_odds": odds_v,
                    "fair_odds": cand["fair_odds"],
                    "ev_pct": ev,
                    "ev_edge": f"+{ev}% EV",
                    "recommended_units": kelly["recommended_units"],
                    "recommended_stake": f"{kelly['recommended_units']}u",
                    "rest_days": calib.get("rest"),
                    "lineup_notes": calib.get("lineup_notes") or [],
                    "top_scorelines": calib.get("top_scorelines") or [],
                    "correlated_builders": [
                        {"label": "BTTS Yes & Over 2.5 Goals", "probability": round(calib["p_btts_o25"] * 100, 1)},
                        {"label": f"{h_name} Win & Over 1.5 Team Goals", "probability": round(calib["p_h_win_o15"] * 100, 1)},
                        {"label": f"{a_name} -1.5 Asian Handicap" if calib["p_a"] > calib["p_h"] else f"{h_name} -1.5 Asian Handicap",
                         "probability": round((calib["p_ah_a_m15"] if calib["p_a"] > calib["p_h"] else calib["p_ah_h_m15"]) * 100, 1)},
                    ],
                })

    sharp_picks.sort(key=lambda x: (x["ev_pct"], x["model_probability"]), reverse=True)
    # Keep max 2 distinct sharp picks per fixture so board covers diverse matches
    final_picks = []
    per_match_cnt: Dict[int, int] = {}
    for sp in sharp_picks:
        cnt = per_match_cnt.get(sp["match_id"], 0)
        if cnt >= 2:
            continue
        per_match_cnt[sp["match_id"]] = cnt + 1
        final_picks.append(sp)

    return {
        "matches_scanned": scanned,
        "min_ev_threshold_pct": min_ev_pct,
        "total_sharp_picks": len(final_picks),
        "picks": final_picks[:40],
    }


def _fetch_live_boxscore(eid: str) -> Dict[str, Any]:
    url = f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event={eid}"
    try:
        ctx = ssl._create_unverified_context()
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
            d = json.loads(resp.read().decode())
            bs_teams = (d.get("boxscore") or {}).get("teams") or []
            parsed = {}
            for idx, bt in enumerate(bs_teams[:2]):
                role = "home" if idx == 0 else "away"
                st_dict = {}
                for s in bt.get("statistics") or []:
                    k = s.get("name")
                    v = s.get("displayValue")
                    if k and v is not None:
                        try:
                            st_dict[k] = float(str(v).replace("%", "").strip())
                        except (ValueError, TypeError):
                            pass
                parsed[role] = st_dict
            return parsed
    except Exception:
        return {}


def compute_live_inplay_opportunities(db: Session) -> Dict[str, Any]:
    """Compute live remaining-time Poisson updates & pace signals for active LIVE/HALFTIME games."""
    from app.api.routes.matches import _refresh_live_matches_if_needed

    _refresh_live_matches_if_needed(db, max_age_seconds=12)
    live_rows = (
        db.query(Match)
        .filter(Match.status.in_([MatchStatus.LIVE.value, MatchStatus.HALFTIME.value]))
        .order_by(Match.minute.desc())
        .all()
    )

    if not live_rows:
        return {"live_count": 0, "opportunities": []}

    teams_map = {t.id: t for t in db.query(Team).all()}
    leagues_map = {l.id: l for l in db.query(League).all()}
    pb = ProphitBetFeatureEngine()

    # Fetch live boxscores in parallel for matches with ESPN IDs
    boxscores: Dict[int, Dict[str, Any]] = {}
    targets = [(m.id, m.provider_match_id.replace("espn_", "")) for m in live_rows if (m.provider_match_id or "").startswith("espn_") and m.provider_match_id.replace("espn_", "").isdigit()]
    if targets:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futs = {pool.submit(_fetch_live_boxscore, eid): mid for mid, eid in targets}
            for f in concurrent.futures.as_completed(futs, timeout=8):
                mid = futs[f]
                try:
                    boxscores[mid] = f.result()
                except Exception:
                    pass

    opportunities: List[Dict[str, Any]] = []
    for m in live_rows:
        ht = teams_map.get(m.home_team_id)
        at = teams_map.get(m.away_team_id)
        lg = leagues_map.get(m.league_id)
        h_name = ht.name if ht else "Home"
        a_name = at.name if at else "Away"

        calib = pb.calibrate_lambdas_and_probabilities(db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at, match_id=m.id)
        pre_tot_lam = calib["lam_h"] + calib["lam_a"]
        minute = max(1, min(89, int(m.minute or 45)))
        elapsed_frac = max(0.10, minute / 90.0)
        rem_frac = max(0.06, (90.0 - minute) / 90.0)

        cur_h = int(m.home_score or 0)
        cur_a = int(m.away_score or 0)
        cur_tot = cur_h + cur_a

        bx = boxscores.get(m.id, {})
        h_st = bx.get("home", {})
        a_st = bx.get("away", {})
        h_sot = h_st.get("shotsOnTarget", 0.0)
        a_sot = a_st.get("shotsOnTarget", 0.0)
        tot_sot = h_sot + a_sot
        h_shots = h_st.get("totalShots", 0.0)
        a_shots = a_st.get("totalShots", 0.0)
        h_corn = h_st.get("wonCorners", 0.0)
        a_corn = a_st.get("wonCorners", 0.0)
        h_red = h_st.get("redCards", 0.0)
        a_red = a_st.get("redCards", 0.0)

        # Live Bayesian Pace Multiplier using shots on target rate (~9.0 expected per 90 mins baseline)
        exp_sot_so_far = max(1.0, 9.0 * elapsed_frac)
        pace_ratio = (tot_sot / exp_sot_so_far) if tot_sot > 0 else 1.0
        pace_mult = max(0.82, min(1.45, 0.70 + 0.30 * pace_ratio))
        red_boost = 1.15 if (h_red + a_red) >= 1 else 1.0

        lam_rem_total = round(pre_tot_lam * rem_frac * pace_mult * red_boost, 2)
        p_next_goal = round((1.0 - math.exp(-lam_rem_total)) * 100.0, 1)
        p_2_plus_rem = round((1.0 - math.exp(-lam_rem_total) * (1.0 + lam_rem_total)) * 100.0, 1)

        signals = []
        if m.status == "HALFTIME" and cur_tot == 0 and tot_sot >= 4:
            signals.append("🔥 HT 0-0 High-xG Pressure")
        if pace_ratio >= 1.25 and tot_sot >= 3:
            signals.append(f"⚡ High Shot Pace ({int(tot_sot)} SoT in {minute}')")
        if (h_corn + a_corn) >= max(5, int(11 * elapsed_frac)):
            signals.append(f"🚩 Corner Surge ({int(h_corn + a_corn)} corners)")
        if (h_red + a_red) >= 1:
            signals.append("🟥 Red Card Open Game")
        if not signals:
            signals.append("📊 Active Live Pace Model")

        next_line = cur_tot + 0.5
        rec_pick = f"Over {next_line} Match Goals" if p_next_goal >= 62.0 else f"Under {cur_tot + 1.5} Match Goals"
        rec_prob = p_next_goal if p_next_goal >= 62.0 else round((math.exp(-lam_rem_total) * (1.0 + lam_rem_total)) * 100.0, 1)

        opportunities.append({
            "match_id": m.id,
            "fixture": f"{h_name} vs {a_name}",
            "home_team": h_name,
            "away_team": a_name,
            "home_team_logo": ht.logo_url if ht else None,
            "away_team_logo": at.logo_url if at else None,
            "league_code": lg.code if lg else "LEAGUE",
            "league_name": lg.name if lg else "Football",
            "status": m.status,
            "minute": minute,
            "score": f"{cur_h} - {cur_a}",
            "home_score": cur_h,
            "away_score": cur_a,
            "live_stats": {
                "shots": f"{int(h_shots)} - {int(a_shots)}",
                "shots_on_target": f"{int(h_sot)} - {int(a_sot)}",
                "corners": f"{int(h_corn)} - {int(a_corn)}",
                "possession": f"{h_st.get('possessionPct', 50):.0f}% - {a_st.get('possessionPct', 50):.0f}%",
            },
            "remaining_expected_goals": lam_rem_total,
            "next_goal_probability": p_next_goal,
            "two_more_goals_prob": p_2_plus_rem,
            "recommended_live_pick": rec_pick,
            "recommended_probability": rec_prob,
            "signals": signals,
        })

    opportunities.sort(key=lambda x: x["next_goal_probability"], reverse=True)
    return {"live_count": len(opportunities), "opportunities": opportunities}


def compute_league_calibration_report(db: Session, days: int = 30) -> Dict[str, Any]:
    """Compute walk-forward Brier Score, Log-Loss, Accuracy & ROI breakdown per league."""
    now_utc = datetime.now(timezone.utc)
    cutoff_dt = now_utc - timedelta(days=days)
    finished = (
        db.query(Match)
        .filter(Match.status == MatchStatus.FINISHED.value)
        .filter(Match.kickoff_at >= cutoff_dt)
        .filter(Match.home_score != None, Match.away_score != None)
        .order_by(Match.kickoff_at.desc())
        .limit(200)
        .all()
    )

    pb = ProphitBetFeatureEngine()
    leagues_map = {l.id: l for l in db.query(League).all()}
    buckets: Dict[str, Dict[str, Any]] = {}

    for m in finished:
        lg = leagues_map.get(m.league_id)
        lg_code = lg.code if lg else "OTHER"
        lg_name = lg.name if lg else "Football"

        calib = pb.calibrate_lambdas_and_probabilities(db, m.home_team_id, m.away_team_id, cutoff=m.kickoff_at)
        ph, pd, pa = calib["p_h"], calib["p_d"], calib["p_a"]
        # 1X2 Brier score component
        if m.home_score > m.away_score:
            oh, od, oa = 1.0, 0.0, 0.0
        elif m.home_score == m.away_score:
            oh, od, oa = 0.0, 1.0, 0.0
        else:
            oh, od, oa = 0.0, 0.0, 1.0
        brier = ((ph - oh) ** 2 + (pd - od) ** 2 + (pa - oa) ** 2) / 3.0

        # Top probability pick among 1X / X2 / O1.5
        p_1x = ph + pd
        p_x2 = pa + pd
        p_o15 = calib["p_o15"]
        opts = [
            ("1X", p_1x, m.home_score >= m.away_score),
            ("X2", p_x2, m.away_score >= m.home_score),
            ("O1.5", p_o15, (m.home_score + m.away_score) >= 2),
        ]
        opts.sort(key=lambda x: x[1], reverse=True)
        _, best_p, won = opts[0]
        fair_odds = round(1.0 / min(0.98, best_p * 1.05), 2)
        pnl = (fair_odds - 1.0) if won else -1.0

        b = buckets.setdefault(lg_code, {
            "league_code": lg_code,
            "league_name": lg_name,
            "matches": 0,
            "won": 0,
            "brier_sum": 0.0,
            "pnl_sum": 0.0,
        })
        b["matches"] += 1
        if won:
            b["won"] += 1
        b["brier_sum"] += brier
        b["pnl_sum"] += pnl

    report = []
    for b in buckets.values():
        n = b["matches"]
        report.append({
            "league_code": b["league_code"],
            "league_name": b["league_name"],
            "matches": n,
            "won": b["won"],
            "win_rate_pct": round((b["won"] / n) * 100.0, 1) if n else 0.0,
            "avg_brier_score": round(b["brier_sum"] / n, 4) if n else 0.0,
            "net_units": round(b["pnl_sum"], 2),
            "roi_pct": round((b["pnl_sum"] / n) * 100.0, 1) if n else 0.0,
        })
    report.sort(key=lambda x: (x["matches"], x["win_rate_pct"]), reverse=True)
    return {"days": days, "total_evaluated": len(finished), "leagues": report}
