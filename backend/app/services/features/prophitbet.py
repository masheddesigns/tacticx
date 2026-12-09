"""ProphitBet-inspired Weighted Rolling Form & H2H Statistical Engine.

Implements the core machine learning feature engineering from ProphitBet:
1. Exponentially-weighted rolling team form (decaying match recency).
2. Head-to-Head (H2H) historical matchup edge vectors.
3. Goal momentum (recent goals scored / conceded vs season averages).
4. Venue-specific form factors (home attack intensity vs away defensive resistance).
5. Calibrated bivariate goal expectation lambdas for Poisson / Dixon-Coles models.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from app.db.models.core import League, Lineup, Match, MatchEvent, Team, MatchStatistic
from app.db.models.enums import MatchStatus
from app.services.predictions.math_utils import score_grid, markets_from_grid


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def compute_kelly_stake(probability: float, decimal_odds: float, bankroll_fraction: float = 0.25) -> Dict[str, float]:
    """Compute optimal bankroll fraction using Kelly Criterion (Quarter-Kelly by default).
    
    Formula:
      b = odds - 1
      q = 1 - p
      full_kelly = (b * p - q) / b = (p * odds - 1) / (odds - 1)
      fractional_kelly = full_kelly * bankroll_fraction
    """
    if decimal_odds <= 1.0 or probability <= 0.0 or probability >= 1.0:
        return {"ev_pct": 0.0, "full_kelly": 0.0, "kelly_fraction": 0.0, "recommended_units": 0.0}
    
    ev_pct = round(((probability * decimal_odds) - 1.0) * 100.0, 1)
    b = decimal_odds - 1.0
    q = 1.0 - probability
    full_kelly = (b * probability - q) / b
    
    if full_kelly <= 0:
        return {"ev_pct": ev_pct, "full_kelly": 0.0, "kelly_fraction": 0.0, "recommended_units": 0.0}
    
    fractional_kelly = full_kelly * bankroll_fraction
    # Standard unit sizing for 100u bankroll: min 0.5u, max 3.0u
    recommended_units = round(max(0.5, min(3.0, fractional_kelly * 20.0)), 1)
    return {
        "ev_pct": ev_pct,
        "full_kelly": round(full_kelly, 4),
        "kelly_fraction": round(fractional_kelly, 4),
        "recommended_units": recommended_units,
    }


def devig_1x2(home_odds: float, draw_odds: float, away_odds: float) -> Dict[str, float]:
    """Remove bookmaker overround (vig) from 1X2 decimal odds using multiplicative normalization."""
    if min(home_odds, draw_odds, away_odds) <= 1.01:
        return {"p_h": 0.0, "p_d": 0.0, "p_a": 0.0, "overround_pct": 0.0}
    inv_h = 1.0 / home_odds
    inv_d = 1.0 / draw_odds
    inv_a = 1.0 / away_odds
    tot = inv_h + inv_d + inv_a
    if tot <= 0.0:
        return {"p_h": 0.0, "p_d": 0.0, "p_a": 0.0, "overround_pct": 0.0}
    return {
        "p_h": round(inv_h / tot, 4),
        "p_d": round(inv_d / tot, 4),
        "p_a": round(inv_a / tot, 4),
        "overround_pct": round((tot - 1.0) * 100.0, 2),
    }


def devig_two_way(odds_a: float, odds_b: float) -> Dict[str, float]:
    """Remove vig from a two-way market (Totals O/U, BTTS Y/N, DNB, AH)."""
    if min(odds_a, odds_b) <= 1.01:
        return {"p_a": 0.0, "p_b": 0.0, "overround_pct": 0.0}
    inv_a = 1.0 / odds_a
    inv_b = 1.0 / odds_b
    tot = inv_a + inv_b
    if tot <= 0.0:
        return {"p_a": 0.0, "p_b": 0.0, "overround_pct": 0.0}
    return {
        "p_a": round(inv_a / tot, 4),
        "p_b": round(inv_b / tot, 4),
        "overround_pct": round((tot - 1.0) * 100.0, 2),
    }


class ProphitBetFeatureEngine:
    """Engine computing ProphitBet rolling form and H2H momentum metrics."""

    def __init__(self, recency_decay: float = 0.04, min_matches: int = 2):
        self.recency_decay = recency_decay
        self.min_matches = min_matches

    def compute_team_rolling_form(
        self, db: Session, team_id: int, cutoff: Optional[datetime] = None, max_matches: int = 5
    ) -> Dict[str, float]:
        """Compute exponentially weighted rolling form over recent finished matches."""
        cutoff = _as_utc(cutoff) or datetime.now(timezone.utc)
        
        # Query pre-cutoff finished matches involving team
        matches = (
            db.query(Match)
            .filter((Match.home_team_id == team_id) | (Match.away_team_id == team_id))
            .filter(Match.status == MatchStatus.FINISHED.value)
            .filter(Match.kickoff_at < cutoff)
            .order_by(Match.kickoff_at.desc())
            .limit(max_matches)
            .all()
        )

        if not matches:
            return {
                "weighted_points": 1.4,
                "weighted_scored": 1.3,
                "weighted_conceded": 1.2,
                "momentum_index": 1.0,
                "win_streak": 0,
                "unbeaten_streak": 0,
                "sample_size": 0,
            }

        total_weight = 0.0
        weighted_points = 0.0
        weighted_scored = 0.0
        weighted_conceded = 0.0
        win_streak = 0
        unbeaten_streak = 0
        streak_active = True

        for idx, m in enumerate(matches):
            is_home = (m.home_team_id == team_id)
            gf = m.home_score if is_home else m.away_score
            ga = m.away_score if is_home else m.home_score
            if gf is None or ga is None:
                continue

            # Exponential decay weight: w = exp(-decay * days_ago) or rank decay
            m_ko = _as_utc(m.kickoff_at)
            age_days = (cutoff - m_ko).total_seconds() / 86400.0 if m_ko else idx * 4.0
            weight = math.exp(-self.recency_decay * max(0.0, age_days))
            total_weight += weight

            # Points: Win=3, Draw=1, Loss=0
            if gf > ga:
                pts = 3.0
                if streak_active:
                    win_streak += 1
                    unbeaten_streak += 1
            elif gf == ga:
                pts = 1.0
                if streak_active:
                    unbeaten_streak += 1
                    streak_active = False
            else:
                pts = 0.0
                streak_active = False

            weighted_points += pts * weight
            weighted_scored += gf * weight
            weighted_conceded += ga * weight

        denom = max(0.001, total_weight)
        avg_pts = weighted_points / denom
        avg_scored = weighted_scored / denom
        avg_conceded = weighted_conceded / denom

        # Momentum index: > 1.0 means team is outperforming historical baseline
        momentum = max(0.6, min(1.8, (avg_pts / 1.5) * (avg_scored / max(0.8, avg_conceded))))

        return {
            "weighted_points": round(avg_pts, 2),
            "weighted_scored": round(avg_scored, 2),
            "weighted_conceded": round(avg_conceded, 2),
            "momentum_index": round(momentum, 2),
            "win_streak": win_streak,
            "unbeaten_streak": unbeaten_streak,
            "sample_size": len(matches),
        }

    def compute_head_to_head_bias(
        self, db: Session, home_id: int, away_id: int, cutoff: Optional[datetime] = None
    ) -> Dict[str, float]:
        """Compute H2H historical edge and scoring rate between the two teams."""
        cutoff = _as_utc(cutoff) or datetime.now(timezone.utc)
        meetings = (
            db.query(Match)
            .filter(
                ((Match.home_team_id == home_id) & (Match.away_team_id == away_id))
                | ((Match.home_team_id == away_id) & (Match.away_team_id == home_id))
            )
            .filter(Match.status == MatchStatus.FINISHED.value)
            .filter(Match.kickoff_at < cutoff)
            .order_by(Match.kickoff_at.desc())
            .limit(6)
            .all()
        )

        if not meetings:
            return {"h2h_home_edge": 0.0, "h2h_avg_goals": 2.6, "h2h_sample": 0}

        home_points = 0.0
        total_goals = 0.0
        for m in meetings:
            is_home_actual = (m.home_team_id == home_id)
            h_g = m.home_score if is_home_actual else m.away_score
            a_g = m.away_score if is_home_actual else m.home_score
            if h_g is None or a_g is None:
                continue
            total_goals += (h_g + a_g)
            if h_g > a_g:
                home_points += 3.0
            elif h_g == a_g:
                home_points += 1.0

        n = len(meetings)
        home_edge = (home_points / (n * 3.0)) - 0.5  # Positive = home dominates, Negative = away dominates
        return {
            "h2h_home_edge": round(max(-0.4, min(0.4, home_edge)), 2),
            "h2h_avg_goals": round(total_goals / n, 2),
            "h2h_sample": n,
        }

    def compute_rest_days(
        self, db: Session, team_id: int, cutoff: Optional[datetime] = None
    ) -> Dict[str, Any]:
        """Compute rest days since team's previous finished match and fatigue multiplier."""
        cutoff_utc = _as_utc(cutoff) or datetime.now(timezone.utc)
        prev = (
            db.query(Match)
            .filter((Match.home_team_id == team_id) | (Match.away_team_id == team_id))
            .filter(Match.status == MatchStatus.FINISHED.value)
            .filter(Match.kickoff_at < cutoff_utc)
            .order_by(Match.kickoff_at.desc())
            .first()
        )
        if not prev or not prev.kickoff_at:
            return {"rest_days": None, "fatigue_factor": 1.0, "congested": False}
        prev_utc = _as_utc(prev.kickoff_at)
        days = max(0.0, (cutoff_utc - prev_utc).total_seconds() / 86400.0)
        if days < 3.0:
            factor = 0.93
        elif days < 4.5:
            factor = 0.97
        else:
            factor = 1.0
        return {"rest_days": round(days, 1), "fatigue_factor": factor, "congested": days < 3.5}

    def compute_lineup_impact(
        self,
        db: Session,
        match_id: Optional[int],
        home_id: int,
        away_id: int,
        cutoff: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        """Check if pre-match Starting XI excludes top goalscorers from recent MatchEvents."""
        if not match_id:
            return {"home_factor": 1.0, "away_factor": 1.0, "notes": []}

        lineups = db.query(Lineup).filter_by(match_id=match_id).all()
        if not lineups:
            return {"home_factor": 1.0, "away_factor": 1.0, "notes": []}

        cutoff_utc = _as_utc(cutoff) or datetime.now(timezone.utc)
        notes: List[str] = []
        factors = {"home": 1.0, "away": 1.0}

        for role, tid in [("home", home_id), ("away", away_id)]:
            starters = {
                (l.player_name or "").strip().lower()
                for l in lineups
                if l.team == role and l.is_starting == 1
            }
            if len(starters) < 7:
                continue
            recent_matches = (
                db.query(Match)
                .filter((Match.home_team_id == tid) | (Match.away_team_id == tid))
                .filter(Match.status == MatchStatus.FINISHED.value)
                .filter(Match.kickoff_at < cutoff_utc)
                .order_by(Match.kickoff_at.desc())
                .limit(10)
                .all()
            )
            if not recent_matches:
                continue
            scorer_counts: Dict[str, int] = {}
            for rm in recent_matches:
                team_side = "home" if rm.home_team_id == tid else "away"
                for ev in db.query(MatchEvent).filter_by(match_id=rm.id, event_type="goal", team=team_side).all():
                    pname = (ev.player_name or "").strip()
                    if pname:
                        scorer_counts[pname] = scorer_counts.get(pname, 0) + 1
            if not scorer_counts:
                continue
            top_scorer, goals_cnt = max(scorer_counts.items(), key=lambda kv: kv[1])
            if goals_cnt >= 2 and top_scorer.lower() not in starters:
                factors[role] = 0.90
                notes.append(f"Top scorer {top_scorer} ({goals_cnt}G) absent from Starting XI (-10% xG)")

        return {"home_factor": factors["home"], "away_factor": factors["away"], "notes": notes}

    def get_league_calibration_profile(
        self,
        db: Session,
        league_id: Optional[int],
        cutoff: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        """Compute empirical competition goal tempo, draw rate (Dixon-Coles rho), and cup dampening."""
        if not league_id:
            return {"tempo_scale": 1.0, "home_scale": 1.0, "dixon_coles_rho": -0.13, "is_cup": False}

        lg = db.query(League).filter_by(id=league_id).first()
        lg_code = (lg.code if lg else "").upper()
        is_cup = lg_code in {
            "COPA_DEL_REY", "DFB_POKAL", "COPPA_ITALIA", "FA_CUP", "CARABAO_CUP", "COUPE_DE_FRANCE",
            "UCL", "UEL", "UECL", "UNL", "ACL_ELITE", "ACL_TWO",
            "COPA_LIBERTADORES", "CONCACAF_CHAMP", "CAF_CL", "CAF_CONFED",
        }

        cutoff_utc = _as_utc(cutoff) or datetime.now(timezone.utc)
        recent = (
            db.query(Match)
            .filter(Match.league_id == league_id, Match.status == MatchStatus.FINISHED.value)
            .filter(Match.home_score.isnot(None), Match.away_score.isnot(None))
            .filter(Match.kickoff_at < cutoff_utc)
            .order_by(Match.kickoff_at.desc())
            .limit(40)
            .all()
        )
        if len(recent) < 6:
            return {
                "tempo_scale": 0.96 if is_cup else 1.0,
                "home_scale": 0.96 if is_cup else 1.0,
                "dixon_coles_rho": -0.12,
                "is_cup": is_cup,
            }

        tot_goals = sum((m.home_score or 0) + (m.away_score or 0) for m in recent)
        tot_h = sum(m.home_score or 0 for m in recent)
        tot_a = sum(m.away_score or 0 for m in recent)
        draws = sum(1 for m in recent if m.home_score == m.away_score)
        n = len(recent)
        avg_total = tot_goals / n
        draw_rate = draws / n

        # Baseline European league average ~ 2.65 goals/match; clamp scaling cleanly
        tempo_scale = round(max(0.88, min(1.14, avg_total / 2.65)), 3)
        home_ratio = tot_h / max(1.0, tot_a)
        home_scale = round(max(0.92, min(1.10, home_ratio / 1.25)), 3)
        if is_cup:
            home_scale = round(min(home_scale, 0.98), 3)
        # Higher draw rate -> slightly stronger low-score draw correlation (rho more negative)
        rho = round(max(-0.16, min(-0.08, -0.10 - 0.14 * max(0.0, draw_rate - 0.22))), 3)
        return {
            "tempo_scale": tempo_scale,
            "home_scale": home_scale,
            "dixon_coles_rho": rho,
            "is_cup": is_cup,
            "avg_goals": round(avg_total, 2),
        }

    def calibrate_lambdas_and_probabilities(
        self,
        db: Session,
        home_id: int,
        away_id: int,
        base_lam_h: float = 1.45,
        base_lam_a: float = 1.15,
        cutoff: Optional[datetime] = None,
        match_id: Optional[int] = None,
        league_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Apply ProphitBet rolling form, H2H, rest days, lineup, and league calibration weights."""
        if not league_id and match_id:
            m_obj = db.query(Match).filter_by(id=match_id).first()
            if m_obj:
                league_id = m_obj.league_id

        league_profile = self.get_league_calibration_profile(db, league_id, cutoff=cutoff)
        home_form = self.compute_team_rolling_form(db, home_id, cutoff=cutoff)
        away_form = self.compute_team_rolling_form(db, away_id, cutoff=cutoff)
        h2h = self.compute_head_to_head_bias(db, home_id, away_id, cutoff=cutoff)
        home_rest = self.compute_rest_days(db, home_id, cutoff=cutoff)
        away_rest = self.compute_rest_days(db, away_id, cutoff=cutoff)
        lineup_adj = self.compute_lineup_impact(db, match_id, home_id, away_id, cutoff=cutoff)

        # ProphitBet multiplicative adjustments
        h_mom = home_form["momentum_index"]
        a_mom = away_form["momentum_index"]
        h2h_edge = h2h["h2h_home_edge"]

        # Attack strength vs opponent defense resistance + opponent weighted conceded + rest/lineup/league factors
        h_conceded_factor = 1.0 + 0.08 * (away_form["weighted_conceded"] - 1.2)
        a_conceded_factor = 1.0 + 0.08 * (home_form["weighted_conceded"] - 1.2)
        tempo = league_profile["tempo_scale"]
        h_venue = league_profile["home_scale"]
        lam_h_adj = (
            base_lam_h
            * tempo
            * h_venue
            * h_conceded_factor
            * home_rest["fatigue_factor"]
            * lineup_adj["home_factor"]
            * (1.0 + 0.12 * (h_mom - 1.0) + 0.10 * h2h_edge + 0.08 * (home_form["weighted_scored"] - 1.2))
        )
        lam_a_adj = (
            base_lam_a
            * tempo
            * a_conceded_factor
            * away_rest["fatigue_factor"]
            * lineup_adj["away_factor"]
            * (1.0 + 0.12 * (a_mom - 1.0) - 0.10 * h2h_edge + 0.08 * (away_form["weighted_scored"] - 1.1))
        )

        # Home venue advantage calibrated bounds
        lam_h = round(max(0.45, min(4.2, lam_h_adj)), 2)
        lam_a = round(max(0.35, min(3.8, lam_a_adj)), 2)

        # Generate bivariate Poisson probability grid with league-calibrated Dixon-Coles low-score correction
        grid = score_grid(lam_h, lam_a, max_goals=9, dixon_coles_rho=league_profile["dixon_coles_rho"])
        mkts = markets_from_grid(grid)

        p_h = mkts["home_win_probability"]
        p_d = mkts["draw_probability"]
        p_a = mkts["away_win_probability"]
        p_o15 = mkts["over_1_5_probability"]
        p_o25 = mkts["over_2_5_probability"]
        p_u25 = mkts["under_2_5_probability"]
        p_o35 = mkts["over_3_5_probability"]
        p_u35 = mkts["under_3_5_probability"]
        p_btts = mkts["btts_yes_probability"]

        # Granular team-specific, Asian Handicap, and correlated combo probabilities from bivariate grid
        p_h_o05 = 0.0
        p_h_o15 = 0.0
        p_a_o05 = 0.0
        p_a_o15 = 0.0
        p_h_to_nil = 0.0
        p_a_to_nil = 0.0
        p_ah_h_m15 = 0.0
        p_ah_a_m15 = 0.0
        p_btts_o25 = 0.0
        p_h_win_o15 = 0.0
        p_a_win_o15 = 0.0
        for sc_key, sc_p in grid.items():
            try:
                hg, ag = (int(x) for x in sc_key.split("-"))
            except ValueError:
                continue
            if hg >= 1:
                p_h_o05 += sc_p
            if hg >= 2:
                p_h_o15 += sc_p
            if ag >= 1:
                p_a_o05 += sc_p
            if ag >= 2:
                p_a_o15 += sc_p
            if hg > 0 and ag == 0:
                p_h_to_nil += sc_p
            if ag > 0 and hg == 0:
                p_a_to_nil += sc_p
            if (hg - ag) >= 2:
                p_ah_h_m15 += sc_p
            if (ag - hg) >= 2:
                p_ah_a_m15 += sc_p
            if hg >= 1 and ag >= 1 and (hg + ag) >= 3:
                p_btts_o25 += sc_p
            if hg > ag and hg >= 2:
                p_h_win_o15 += sc_p
            if ag > hg and ag >= 2:
                p_a_win_o15 += sc_p

        # Draw No Bet (DNB): conditioned on non-draw
        dnb_denom = max(0.001, p_h + p_a)
        p_dnb_h = p_h / dnb_denom
        p_dnb_a = p_a / dnb_denom

        # Top 3 exact most likely scorelines
        top_scorelines = [
            {"score": k, "probability": round(v * 100.0, 1)}
            for k, v in sorted(grid.items(), key=lambda item: item[1], reverse=True)[:3]
        ]

        # Empirical 1st-half Over 0.5 Goals estimate
        tot_lam = lam_h + lam_a
        p_1h_o05 = round(min(0.90, max(0.35, 1.0 - math.exp(-(tot_lam * 0.44)))), 4)

        return {
            "lam_h": lam_h,
            "lam_a": lam_a,
            "p_h": round(p_h, 4),
            "p_d": round(p_d, 4),
            "p_a": round(p_a, 4),
            "p_dnb_h": round(p_dnb_h, 4),
            "p_dnb_a": round(p_dnb_a, 4),
            "p_ah_h_m15": round(p_ah_h_m15, 4),
            "p_ah_a_m15": round(p_ah_a_m15, 4),
            "p_o15": round(p_o15, 4),
            "p_o25": round(p_o25, 4),
            "p_u25": round(p_u25, 4),
            "p_o35": round(p_o35, 4),
            "p_u35": round(p_u35, 4),
            "p_btts": round(p_btts, 4),
            "p_btts_o25": round(p_btts_o25, 4),
            "p_h_o05": round(p_h_o05, 4),
            "p_h_o15": round(p_h_o15, 4),
            "p_a_o05": round(p_a_o05, 4),
            "p_a_o15": round(p_a_o15, 4),
            "p_h_win_o15": round(p_h_win_o15, 4),
            "p_a_win_o15": round(p_a_win_o15, 4),
            "p_h_to_nil": round(p_h_to_nil, 4),
            "p_a_to_nil": round(p_a_to_nil, 4),
            "p_1h_o05": p_1h_o05,
            "top_scorelines": top_scorelines,
            "home_form": home_form,
            "away_form": away_form,
            "h2h": h2h,
            "rest": {"home": home_rest, "away": away_rest},
            "lineup_notes": lineup_adj["notes"],
            "league_profile": league_profile,
        }
