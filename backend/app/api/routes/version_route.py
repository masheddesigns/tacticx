"""Version and release changelog endpoints for TacticX release verification."""
from __future__ import annotations

import subprocess
from typing import Any

from fastapi import APIRouter

from app.version import get_version_info

router = APIRouter(tags=["system"])

RELEASE_MILESTONES: list[dict[str, Any]] = [
    {
        "version": "2.8.0",
        "phase": "Phase 43 · Global Power Rankings & Multi-Continent Expansion",
        "date": "2026-12-09",
        "highlights": [
            "Added Global & Continental Club Power Rankings (Europe, Asia, Americas, Africa) with gap-aware Split-Year vs Yearly season isolation, Rate & Sample Normalization, Strength of Schedule (OppElo), and Recent-6 Momentum.",
            "Added 15 Asia, North & South Americas, and Africa leagues (Liga MX, Chinese Super League, A-League, Thai League 1, Colombia/Chile/Uruguay/Ecuador/Peru Primera, Concacaf Champions Cup, South Africa PSL, Nigeria NPFL, CAF CL & Confederation Cup) with ESPN backfill.",
            "Fixed Football Title & Top-4 simulator season boundary and remaining-games synthesis.",
            "Added FootballPredictionRecord pre-match freezing so Prediction Track Record matches Today's picks after full-time.",
            "Hardened ESPN ingestion against cross-region and cross-league team name collisions.",
            "Replaced generic sport nav icons with custom Football, Cricket, Basketball, and Tennis SVG icons.",
        ],
    },
    {
        "version": "2.7.0",
        "phase": "Phase 42 · Multi-Sport Tennis & Prediction Ledger",
        "date": "2026-12-08",
        "highlights": [
            "Launched live ATP & WTA Tennis section with DateSliderTabs, Tours, Slips & Live Picks, and Multi-Sport Ledger.",
            "Added Multi-Sport Prediction Settlement Ledger recording Cricket, Basketball, and Tennis picks.",
            "Unified Bet Slip redirect links directly to match detail pages and improved Share Slip team crest rendering.",
        ],
    },
    {
        "version": "2.6.0",
        "phase": "Phase 41 · Basketball & Multi-Sport Intelligence",
        "date": "2026-12-07",
        "highlights": [
            "Launched NBA & EuroLeague Basketball Intelligence with Pace/ORtg/DRtg projections, Parimatch markets, and Slips.",
            "Added Cricket micro-markets (session runs, boundaries, wickets) and Parimatch-aligned market odds.",
        ],
    },
    {
        "version": "2.5.0",
        "phase": "Phase 40 · Cricket Match Center & Futures",
        "date": "2026-12-05",
        "highlights": [
            "Launched Cricket Intelligence across Test, ODI, and T20/T20I with Title & Top-4 Monte Carlo simulator.",
            "Added ProphitBet calibration, Kelly stake sizing, and Walk-Forward League Calibration audits.",
        ],
    },
]


def _recent_git_builds(limit: int = 25) -> list[dict[str, str]]:
    try:
        res = subprocess.run(
            ["git", "log", f"-n{limit}", "--format=%h|%cs|%s"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if res.returncode != 0 or not res.stdout.strip():
            return []
        builds = []
        for line in res.stdout.strip().splitlines():
            parts = line.split("|", 2)
            if len(parts) == 3:
                builds.append({
                    "commit": parts[0],
                    "date": parts[1],
                    "summary": parts[2],
                })
        return builds
    except (OSError, subprocess.SubprocessError):
        return []


@router.get("/version")
def version_endpoint() -> dict:
    """Return non-sensitive version and build metadata."""
    return get_version_info()


@router.get("/releases")
def releases_endpoint() -> dict[str, Any]:
    """Return release milestones and per-build commit changelog."""
    return {
        "current": get_version_info(),
        "milestones": RELEASE_MILESTONES,
        "builds": _recent_git_builds(25),
    }
