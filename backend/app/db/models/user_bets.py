"""Personal user bet ledger & Closing Line Value (CLV) tracking model."""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class UserBet(Base):
    """Locally tracked user bets staked from AI picks, Sharp +EV, or Live In-Play signals."""

    __tablename__ = "user_bets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    match_id: Mapped[Optional[int]] = mapped_column(ForeignKey("matches.id"), nullable=True, index=True)
    fixture: Mapped[str] = mapped_column(String(256))
    home_team: Mapped[str] = mapped_column(String(128), default="")
    away_team: Mapped[str] = mapped_column(String(128), default="")
    league_code: Mapped[str] = mapped_column(String(32), default="")
    league_name: Mapped[str] = mapped_column(String(128), default="")
    kickoff_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    source_tab: Mapped[str] = mapped_column(String(32), default="SHARP_EV")  # SHARP_EV | LIVE_INPLAY | RANKED | SLIP
    market: Mapped[str] = mapped_column(String(64), default="1X2")
    pick: Mapped[str] = mapped_column(String(160))

    model_probability: Mapped[float] = mapped_column(Float, default=50.0)  # percentage 0-100
    odds_taken: Mapped[float] = mapped_column(Float)
    closing_odds: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    clv_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    stake_units: Mapped[float] = mapped_column(Float, default=1.0)
    status: Mapped[str] = mapped_column(String(16), default="PENDING", index=True)  # PENDING | WON | LOST | VOID
    unit_pnl: Mapped[float] = mapped_column(Float, default=0.0)
    notes: Mapped[str] = mapped_column(String(256), default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    settled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
