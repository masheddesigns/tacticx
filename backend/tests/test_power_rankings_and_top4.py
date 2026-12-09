"""Verify gap-aware season isolation for Football Top 4 and Global Power Rankings."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.models import Base
from app.db.models.core import League, Match, Team
from app.services.predictions.power_rankings import compute_global_power_rankings
from app.services.predictions.tournament_simulator import (
    extract_current_season_matches,
    simulate_football_tournament,
)


def _make_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)()


def test_split_year_vs_yearly_season_isolation_and_power_rankings():
    db = _make_session()
    epl = League(code="EPL", name="Premier League", country="England")
    bra = League(code="BRA_SERIE_A", name="Brasileirão Série A", country="Brazil")
    saudi = League(code="SAUDI_PRO", name="Saudi Pro League", country="Saudi Arabia")
    db.add_all([epl, bra, saudi])
    db.flush()

    ars = Team(name="Arsenal", league_id=epl.id, short_name="ARS", provider="test", provider_team_id="ars")
    mci = Team(name="Man City", league_id=epl.id, short_name="MCI", provider="test", provider_team_id="mci")
    old = Team(name="Relegated FC", league_id=epl.id, short_name="REL", provider="test", provider_team_id="rel")
    fla = Team(name="Flamengo", league_id=bra.id, short_name="FLA", provider="test", provider_team_id="fla")
    pal = Team(name="Palmeiras", league_id=bra.id, short_name="PAL", provider="test", provider_team_id="pal")
    hil = Team(name="Al Hilal", league_id=saudi.id, short_name="HIL", provider="test", provider_team_id="hil")
    nas = Team(name="Al Nassr", league_id=saudi.id, short_name="NAS", provider="test", provider_team_id="nas")
    db.add_all([ars, mci, old, fla, pal, hil, nas])
    db.flush()

    # Previous EPL season (May 2026) with Relegated FC
    for idx in range(6):
        db.add(
            Match(
                league_id=epl.id,
                kickoff_at=datetime(2026, 5, 1 + idx, 15, 0, tzinfo=timezone.utc),
                status="FINISHED",
                home_team_id=ars.id,
                away_team_id=old.id,
                home_score=2,
                away_score=0,
                provider="test",
                provider_match_id=f"epl-old-{idx}",
            )
        )

    # Current EPL season (Aug-Dec 2026) - after >60d gap, no Relegated FC
    for idx in range(5):
        db.add(
            Match(
                league_id=epl.id,
                kickoff_at=datetime(2026, 9 + (idx // 2), 1 + (idx % 10), 15, 0, tzinfo=timezone.utc),
                status="FINISHED",
                home_team_id=ars.id if idx % 2 == 0 else mci.id,
                away_team_id=mci.id if idx % 2 == 0 else ars.id,
                home_score=2,
                away_score=1,
                provider="test",
                provider_match_id=f"epl-curr-{idx}",
            )
        )

    # Yearly Brazil 2026
    for idx in range(4):
        db.add(
            Match(
                league_id=bra.id,
                kickoff_at=datetime(2026, 4 + idx, 10, 20, 0, tzinfo=timezone.utc),
                status="FINISHED",
                home_team_id=fla.id,
                away_team_id=pal.id,
                home_score=3,
                away_score=1,
                provider="test",
                provider_match_id=f"bra-{idx}",
            )
        )

    # Saudi Pro 2026/27
    for idx in range(4):
        db.add(
            Match(
                league_id=saudi.id,
                kickoff_at=datetime(2026, 9 + idx // 2, 12 + idx, 17, 0, tzinfo=timezone.utc),
                status="FINISHED",
                home_team_id=hil.id,
                away_team_id=nas.id,
                home_score=2,
                away_score=0,
                provider="test",
                provider_match_id=f"sau-{idx}",
            )
        )

    db.commit()

    # 1. Verify Top-4 simulator excludes Relegated FC from 2025/26
    epl_all = db.query(Match).filter(Match.league_id == epl.id).all()
    curr_epl = extract_current_season_matches(epl_all, "EPL")
    assert len(curr_epl) == 5

    sim = simulate_football_tournament(db, "EPL", n_sims=50)
    names = {r["team_name"] for r in sim["standings"]}
    assert "Relegated FC" not in names
    assert names == {"Arsenal", "Man City"}

    # 2. Verify Global & Continental Power Rankings
    eu = compute_global_power_rankings(db, region="europe", min_played=3)
    am = compute_global_power_rankings(db, region="americas", min_played=3)
    asia = compute_global_power_rankings(db, region="asia", min_played=3)

    assert {r["team_name"] for r in eu["rankings"]} == {"Arsenal", "Man City"}
    assert all(r["season_type"] == "Split-Year (2026/27)" for r in eu["rankings"])
    assert {r["team_name"] for r in am["rankings"]} == {"Flamengo", "Palmeiras"}
    assert all(r["season_type"] == "Yearly (2026)" for r in am["rankings"])
    assert {r["team_name"] for r in asia["rankings"]} == {"Al Hilal", "Al Nassr"}
