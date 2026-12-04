"""Unified Football Engine combining PenaltyBlog-style Shin margin removal,
time-decay Dixon-Coles low-score correlation, and Bayesian shrinkage.
"""
from __future__ import annotations

import math
from typing import Dict, Tuple

from scipy.optimize import brentq


def shin_implied_probabilities(odds: Tuple[float, float, float]) -> Tuple[float, float, float]:
    """Strip bookmaker overround using Shin's (1991/1993) insider-trading model.

    Corrects for favorite-longshot bias better than naive 1/odds normalization.
    Falls back to proportional normalization if inputs are invalid.
    """
    if not odds or any(o is None or o <= 1.0 for o in odds):
        return (1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0)

    inv = [1.0 / float(o) for o in odds]
    sum_inv = sum(inv)
    if sum_inv <= 1.0001:
        return (inv[0] / sum_inv, inv[1] / sum_inv, inv[2] / sum_inv)

    def _shin_sum(z: float) -> float:
        total = 0.0
        for q in inv:
            disc = max(1e-12, z * z + 4.0 * (1.0 - z) * (q * q) / sum_inv)
            total += (math.sqrt(disc) - z) / (2.0 * (1.0 - z))
        return total - 1.0

    try:
        z_star = brentq(_shin_sum, 1e-6, 0.45, maxiter=50)
        probs = []
        for q in inv:
            disc = max(1e-12, z_star * z_star + 4.0 * (1.0 - z_star) * (q * q) / sum_inv)
            probs.append((math.sqrt(disc) - z_star) / (2.0 * (1.0 - z_star)))
        norm = sum(probs) or 1.0
        return (probs[0] / norm, probs[1] / norm, probs[2] / norm)
    except Exception:
        return (inv[0] / sum_inv, inv[1] / sum_inv, inv[2] / sum_inv)


def dixon_coles_tau(x: int, y: int, lam_h: float, lam_a: float, rho: float = -0.06) -> float:
    """Dixon-Coles (1997) low-score dependency adjustment for (0,0), (1,0), (0,1), (1,1)."""
    if x == 0 and y == 0:
        return max(0.05, 1.0 - lam_h * lam_a * rho)
    if x == 0 and y == 1:
        return max(0.05, 1.0 + lam_h * rho)
    if x == 1 and y == 0:
        return max(0.05, 1.0 + lam_a * rho)
    if x == 1 and y == 1:
        return max(0.05, 1.0 - rho)
    return 1.0


def time_decay_weight(days_ago: float, half_life_days: float = 180.0) -> float:
    """Exponential time-decay weighting (recency bias for team form & strength)."""
    if days_ago <= 0:
        return 1.0
    xi = math.log(2.0) / max(1.0, half_life_days)
    return math.exp(-xi * days_ago)


def bayesian_shrinkage(observed: float, sample_size: int, prior: float, prior_weight: float = 8.0) -> float:
    """Shrink thin-sample team rates smoothly toward the league mean."""
    n = max(0, int(sample_size))
    return (n * observed + prior_weight * prior) / (n + prior_weight)


def unified_dixon_coles_1x2(
    lam_h: float,
    lam_a: float,
    rho: float = -0.06,
    max_goals: int = 8,
) -> Dict[str, float]:
    """Compute 1X2, Over 2.5, and BTTS from a Dixon-Coles adjusted bivariate grid."""
    lam_h = max(0.15, float(lam_h))
    lam_a = max(0.15, float(lam_a))
    ph = [math.exp(-lam_h) * (lam_h ** i) / math.factorial(i) for i in range(max_goals + 1)]
    pa = [math.exp(-lam_a) * (lam_a ** j) / math.factorial(j) for j in range(max_goals + 1)]

    home_p = draw_p = away_p = over25_p = btts_p = total_p = 0.0
    for i, pi in enumerate(ph):
        for j, pj in enumerate(pa):
            tau = dixon_coles_tau(i, j, lam_h, lam_a, rho) if (i <= 1 and j <= 1) else 1.0
            p = pi * pj * tau
            total_p += p
            if i > j:
                home_p += p
            elif i == j:
                draw_p += p
            else:
                away_p += p
            if i + j >= 3:
                over25_p += p
            if i >= 1 and j >= 1:
                btts_p += p

    norm = total_p if total_p > 0 else 1.0
    return {
        "home": round(home_p / norm, 4),
        "draw": round(draw_p / norm, 4),
        "away": round(away_p / norm, 4),
        "over_2_5": round(over25_p / norm, 4),
        "btts": round(btts_p / norm, 4),
    }
