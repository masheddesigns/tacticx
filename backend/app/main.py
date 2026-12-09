"""FastAPI application entrypoint with production middleware and observability."""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.middleware import (
    MetricsAndAccessLoggingMiddleware,
    RateLimitingMiddleware,
    RequestIDMiddleware,
    SecurityHeadersMiddleware,
)
from app.api.routes import (
    acquisition,
    bets,
    candidate_validation,
    catalog,
    evidence,
    health,
    intelligence,
    jobs,
    lifecycle,
    markets,
    match_intelligence,
    matches,
    metrics_route,
    mirofish,
    model_governance,
    monitoring,
    odds,
    operations,
    player_features,
    prediction_evaluation,
    prediction_execution,
    predictions,
    reconciliation,
    research,
    shadow,
    sources,
    sports,
    sync,
    teams,
    validation,
    version_route,
)
from app.config import get_settings
from app.logging_config import configure_logging
from app.version import get_version_info

settings = get_settings()
settings.validate_production()
configure_logging(settings.LOG_LEVEL, settings.LOG_FORMAT)
_bg_logger = logging.getLogger(__name__)


async def _prekickoff_sync_loop() -> None:
    """Hydrate sparse cloud DBs at startup, then keep fixtures, DraftKings odds & lineups fresh."""
    await asyncio.sleep(3)
    try:
        from app.db.session import get_session_local
        from app.services.cloud_sync import (
            backfill_recent_espn_and_odds,
            restore_season_snapshot_if_sparse,
        )

        def _startup_hydrate():
            db = get_session_local()()
            try:
                snap = restore_season_snapshot_if_sparse(db)
                live_bf = backfill_recent_espn_and_odds(db, days_back=4, days_ahead=5)
                return {"snapshot": snap, "live_backfill": live_bf}
            finally:
                db.close()

        boot_res = await asyncio.to_thread(_startup_hydrate)
        _bg_logger.info("Startup hydration & ESPN backfill complete: %s", str(boot_res))
    except Exception as exc:  # noqa: BLE001
        _bg_logger.warning("Startup hydration iteration failed: %s", exc)

    while True:
        await asyncio.sleep(600)
        try:
            from app.db.session import get_session_local
            from app.services.bet_ledger import sync_prekickoff_lineups_and_odds
            from app.services.cloud_sync import backfill_recent_espn_and_odds

            def _run_sync():
                db = get_session_local()()
                try:
                    bf = backfill_recent_espn_and_odds(db, days_back=1, days_ahead=4)
                    pk = sync_prekickoff_lineups_and_odds(db)
                    return {"backfill": bf, "prekickoff": pk}
                finally:
                    db.close()

            res = await asyncio.to_thread(_run_sync)
            _bg_logger.info("Periodic odds/lineup sync complete: %s", str(res))
        except Exception as exc:  # noqa: BLE001
            _bg_logger.warning("Periodic sync iteration failed: %s", exc)


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    task = None
    if settings.ENVIRONMENT.lower() not in ("test", "testing") and "PYTEST_CURRENT_TEST" not in __import__("os").environ:
        task = asyncio.create_task(_prekickoff_sync_loop())
    try:
        yield
    finally:
        if task:
            task.cancel()


app = FastAPI(
    title="Football Prediction & Market Intelligence Engine",
    version=get_version_info().get("version", "2.7.0"),
    description="TacticX Multi-Sport Match Intelligence & Probability Engine (Football + Cricket).",
    lifespan=_lifespan,
)

# Middleware registration:
# Starlette executes middlewares in reverse addition order:
# Request -> RequestID -> SecurityHeaders -> CORS -> RateLimiting -> Metrics & Access -> App
app.add_middleware(MetricsAndAccessLoggingMiddleware)
app.add_middleware(
    RateLimitingMiddleware,
    max_requests_per_minute=settings.RATE_LIMIT_PER_MINUTE,
    exempt_testclient=(settings.ENVIRONMENT.lower() != "production"),
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestIDMiddleware)

# Root observability & health endpoints
app.include_router(health.router)
app.include_router(metrics_route.router)
app.include_router(version_route.router)

# API v1 routes
prefix = settings.API_V1_PREFIX
app.include_router(health.router, prefix=prefix)
app.include_router(version_route.router, prefix=prefix)
app.include_router(matches.router, prefix=prefix)
app.include_router(bets.router, prefix=prefix)
app.include_router(teams.router, prefix=prefix)
app.include_router(evidence.router, prefix=prefix)
app.include_router(candidate_validation.router, prefix=prefix)
app.include_router(catalog.router, prefix=prefix)
app.include_router(odds.router, prefix=prefix)
app.include_router(markets.router, prefix=prefix)
app.include_router(predictions.router, prefix=prefix)
app.include_router(sync.router, prefix=prefix)
app.include_router(validation.router, prefix=prefix)
app.include_router(lifecycle.router, prefix=prefix)
app.include_router(reconciliation.router, prefix=prefix)
app.include_router(research.router, prefix=prefix)
app.include_router(shadow.router, prefix=prefix)
app.include_router(player_features.router, prefix=prefix)
app.include_router(prediction_execution.router, prefix=prefix)
app.include_router(prediction_evaluation.router, prefix=prefix)
app.include_router(intelligence.router, prefix=prefix)
app.include_router(monitoring.router, prefix=prefix)
app.include_router(model_governance.router, prefix=prefix)
app.include_router(mirofish.router, prefix=prefix)
app.include_router(match_intelligence.router, prefix=prefix)
app.include_router(acquisition.router, prefix=prefix)
app.include_router(sources.router, prefix=prefix)
app.include_router(jobs.router, prefix=prefix)
app.include_router(operations.router, prefix=prefix)
app.include_router(sports.router, prefix=prefix)


@app.get("/", include_in_schema=False)
def root() -> dict:
    v_info = get_version_info()
    return {
        "service": "bet-predictor",
        "version": v_info.get("version", "0.1.0"),
        "commit": v_info.get("commit", "unknown"),
        "docs": "/docs",
        "health": "/health/live",
        "ready": "/health/ready",
        "metrics": "/metrics",
        "version_info": "/version",
    }
