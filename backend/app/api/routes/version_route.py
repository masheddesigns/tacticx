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
    {
        "version": "2.4.0",
        "phase": "Phases 20–39 · Production Hardening, DR & International Expansion",
        "date": "2026-11-15",
        "highlights": [
            "Added PostgreSQL backup/restore Disaster Recovery, Alembic migration chain, and Phase 23 smoke & regression suite.",
            "Added MiroFish scenario runs, Team Dossiers, Cross-Competition H2H, and International/Cup coverage.",
        ],
    },
    {
        "version": "1.0.0",
        "phase": "Phases 1–19 · Core Football Engine & Data Foundation",
        "date": "2026-09-19",
        "highlights": [
            "Built canonical Football data pipeline, Dixon-Coles, Time-Decay Elo, Poisson models, and FastAPI v1 endpoints.",
            "Implemented leak-free strict pre-match feature snapshots, walk-forward backtesting, and React dashboard.",
        ],
    },
]


def _recent_git_builds(limit: int = 500) -> list[dict[str, str]]:
    try:
        cnt_res = subprocess.run(
            ["git", "rev-list", "--count", "HEAD"],
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
        total_commits = int(cnt_res.stdout.strip()) if cnt_res.returncode == 0 and cnt_res.stdout.strip().isdigit() else 0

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
        for idx, line in enumerate(res.stdout.strip().splitlines()):
            parts = line.split("|", 2)
            if len(parts) == 3:
                b_num = str(total_commits - idx) if total_commits >= idx + 1 else ""
                builds.append({
                    "build_number": b_num,
                    "commit": parts[0],
                    "date": parts[1],
                    "summary": parts[2],
                })
        return builds
    except (OSError, subprocess.SubprocessError):
        return []


def _group_builds_by_version(
    milestones: list[dict[str, Any]],
    builds: list[dict[str, str]],
) -> list[dict[str, Any]]:
    """Attach all per-build commit logs under their corresponding version milestone."""
    grouped: list[dict[str, Any]] = [{**m, "builds": []} for m in milestones]
    # Explicit release boundary commits (newest -> oldest)
    version_idx = {m["version"]: i for i, m in enumerate(grouped)}
    current_idx = 0
    for b in builds:
        summary_low = b["summary"].lower()
        c_sha = b["commit"]
        if c_sha == "31b1458" or ("v2.7.0" in summary_low and "phase 42" in summary_low):
            current_idx = version_idx.get("2.7.0", current_idx)
        elif c_sha == "a082a5e" or ("v2.6.0" in summary_low and ("bump" in summary_low or "multi-sport" in summary_low)):
            current_idx = version_idx.get("2.6.0", current_idx)
        elif c_sha == "76ce1d9" or ("v2.5.0" in summary_low and "phase 40" in summary_low):
            current_idx = version_idx.get("2.5.0", current_idx)
        elif b["date"] < "2026-12-03" and current_idx < version_idx.get("2.4.0", 99):
            current_idx = version_idx.get("2.4.0", current_idx)
        elif b["date"] < "2026-09-25" and current_idx < version_idx.get("1.0.0", 99):
            current_idx = version_idx.get("1.0.0", current_idx)

        if current_idx < len(grouped):
            grouped[current_idx]["builds"].append(b)

    for m in grouped:
        b_nums = [int(x["build_number"]) for x in m["builds"] if x.get("build_number", "").isdigit()]
        if b_nums:
            m["build_range"] = (
                f"Build #{min(b_nums)} – #{max(b_nums)}" if min(b_nums) != max(b_nums) else f"Build #{max(b_nums)}"
            )
        else:
            m["build_range"] = ""
    return grouped


@router.get("/version")
def version_endpoint() -> dict:
    """Return non-sensitive version and build metadata."""
    return get_version_info()


@router.get("/releases")
def releases_endpoint() -> dict[str, Any]:
    """Return version-wise release milestones and full per-build commit changelog."""
    builds = _recent_git_builds(500)
    return {
        "current": get_version_info(),
        "milestones": _group_builds_by_version(RELEASE_MILESTONES, builds),
        "builds": builds,
    }
