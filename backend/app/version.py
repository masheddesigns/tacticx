"""Safe version, phase, and build metadata helper for TacticX."""
from __future__ import annotations

import os
import subprocess
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any


def _git_cmd(args: list[str], default: str) -> str:
    try:
        res = subprocess.run(
            ["git", *args],
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
        if res.returncode == 0 and res.stdout.strip():
            return res.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return default
    return default


@lru_cache
def get_version_info() -> dict[str, Any]:
    """Return non-sensitive version, phase, git commit, build number, and environment metadata."""
    version = os.getenv("APP_VERSION", "2.8.0")
    phase = os.getenv("APP_PHASE", "Phase 43 · Global Power Rankings, Multi-Continent Leagues & Frozen Track Record")
    commit_sha = os.getenv(
        "RENDER_GIT_COMMIT",
        os.getenv("GIT_COMMIT_SHA", os.getenv("COMMIT_SHA", "unknown")),
    )
    if commit_sha == "unknown":
        commit_sha = _git_cmd(["rev-parse", "--short", "HEAD"], "unknown")

    build_number = os.getenv("BUILD_NUMBER", "")
    if not build_number:
        build_number = _git_cmd(["rev-list", "--count", "HEAD"], "1")

    build_date = os.getenv("BUILD_DATE", "")
    if not build_date:
        build_date = _git_cmd(["log", "-1", "--format=%cs"], datetime.now(timezone.utc).strftime("%Y-%m-%d"))  # noqa: UP017

    environment = os.getenv("ENVIRONMENT", "development")

    return {
        "service": "tacticx-backend",
        "version": version,
        "phase": phase,
        "build_number": build_number,
        "commit": commit_sha,
        "build_date": build_date,
        "environment": environment,
    }
