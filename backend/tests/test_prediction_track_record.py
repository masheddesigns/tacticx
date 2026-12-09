"""Verify Football pre-match predictions freeze before kickoff and match Prediction Track Record after FT."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes.matches import (
    _DAILY_SLIPS_CACHE,
    _PREDICTION_HISTORY_CACHE,
    _PRED_MATCH_CACHE,
    get_daily_slips,
    get_prediction_history,
)
from app.db.models import Base
from app.db.models.core import League, Match, Team
from app.db.models.multisport_record import FootballPredictionRecord


def _make_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)()


def test_daily_slips_freezes_prediction_and_history_matches_after_finish():
    _DAILY_SLIPS_CACHE.clear()
    _PREDICTION_HISTORY_CACHE.clear()
    _PRED_MATCH_CACHE.clear()

    db = _make_session()
    lg = League(code="EPL", name="Premier League", country="England")
    db.add(lg)
    db.flush()

    t1 = Team(name="Arsenal", league_id=lg.id, short_name="ARS", provider="test", provider_team_id="ars")
    t2 = Team(name="Wolves", league_id=lg.id, short_name="WOL", provider="test", provider_team_id="wol")
    db.add_all([t1, t2])
    db.flush()

    kickoff = datetime.now(timezone.utc) + timedelta(hours=2)
    date_str = kickoff.astimezone(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d")

    m = Match(
        league_id=lg.id,
        kickoff_at=kickoff,
        status="SCHEDULED",
        home_team_id=t1.id,
        away_team_id=t2.id,
        provider="test",
        provider_match_id="test-freeze-1",
    )
    db.add(m)
    db.commit()

    # 1. Before match finishes: user views Today's daily slips
    slips_res = get_daily_slips(date=date_str, tz="IST", db=db)
    assert len(slips_res["ranked_predictions"]) == 1
    pre_pick = slips_res["ranked_predictions"][0]["best_outcome"]

    rec = db.query(FootballPredictionRecord).filter_by(match_id=m.id).first()
    assert rec is not None
    assert rec.pick == pre_pick["pick"]
    assert rec.odds == pre_pick["odds"]

    # 2. Match finishes
    m.status = "FINISHED"
    m.home_score = 2
    m.away_score = 0
    db.commit()

    _DAILY_SLIPS_CACHE.clear()
    _PREDICTION_HISTORY_CACHE.clear()
    _PRED_MATCH_CACHE.clear()

    # 3. Prediction Track Record must show the exact same pick, market, probability, odds
    hist_res = get_prediction_history(date=date_str, days=30, league=None, outcome="ALL", limit=50, tz="IST", db=db)
    assert len(hist_res["history"]) == 1
    hist_item = hist_res["history"][0]
    assert hist_item["pick"] == pre_pick["pick"]
    assert hist_item["market"] == pre_pick["market"]
    assert hist_item["probability"] == pre_pick["probability"]
    assert hist_item["odds"] == pre_pick["odds"]
