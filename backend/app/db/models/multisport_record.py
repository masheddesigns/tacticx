"""Multi-sport match & prediction settlement ledger for Cricket, Basketball & Tennis."""
from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, Integer, String, UniqueConstraint

from app.db.base import Base


class MultiSportMatchRecord(Base):
    __tablename__ = "multisport_match_records"
    __table_args__ = (UniqueConstraint("sport", "event_id", name="uq_multisport_sport_event"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    sport = Column(String(24), nullable=False, index=True)  # cricket | basketball | tennis
    event_id = Column(String(64), nullable=False, index=True)
    league = Column(String(120), nullable=False, default="")
    fixture = Column(String(200), nullable=False, default="")
    home_team = Column(String(100), nullable=False, default="")
    away_team = Column(String(100), nullable=False, default="")
    start_time_utc = Column(String(48), nullable=False, default="")
    status = Column(String(24), nullable=False, default="UPCOMING", index=True)  # UPCOMING | LIVE | FINISHED
    home_score = Column(String(48), nullable=True)
    away_score = Column(String(48), nullable=True)
    winner_name = Column(String(100), nullable=True)

    # Top AI prediction tracked for settlement accuracy
    predicted_pick = Column(String(140), nullable=False, default="")
    predicted_side = Column(String(16), nullable=False, default="home")  # home | away
    predicted_prob = Column(Float, nullable=False, default=50.0)
    predicted_odds = Column(Float, nullable=False, default=1.90)
    outcome_status = Column(String(16), nullable=False, default="PENDING", index=True)  # PENDING | WON | LOST

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)


class FootballPredictionRecord(Base):
    """Frozen pre-match Football AI prediction record so Today and Prediction Track Record never drift."""

    __tablename__ = "football_prediction_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    match_id = Column(Integer, nullable=False, unique=True, index=True)
    pick = Column(String(180), nullable=False)
    market = Column(String(64), nullable=False)
    probability = Column(Float, nullable=False)
    odds = Column(Float, nullable=False)
    confidence = Column(String(24), nullable=False)
    category = Column(String(32), nullable=False)
    ai_score = Column(Float, nullable=False, default=50.0)
    lam_h = Column(Float, nullable=False, default=1.45)
    lam_a = Column(Float, nullable=False, default=1.15)
    status_at_record = Column(String(24), nullable=False, default="SCHEDULED")

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
