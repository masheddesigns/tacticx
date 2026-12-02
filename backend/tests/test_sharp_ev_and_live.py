from datetime import datetime, timedelta, timezone

from app.db.models.core import League, Lineup, Match, MatchEvent, Team
from app.db.models.enums import MatchStatus
from app.db.models.odds import OddsSelection, OddsSnapshot
from app.services.features.prophitbet import ProphitBetFeatureEngine, _as_utc, compute_kelly_stake


def test_compute_kelly_stake_bounds():
    neg = compute_kelly_stake(0.40, 2.0)
    assert neg["recommended_units"] == 0.0
    pos = compute_kelly_stake(0.60, 2.10, bankroll_fraction=0.25)
    assert 0.5 <= pos["recommended_units"] <= 3.0
    capped = compute_kelly_stake(0.95, 10.0, bankroll_fraction=1.0)
    assert capped["recommended_units"] == 3.0


def test_as_utc_handles_naive_and_aware():
    naive = datetime(2026, 12, 1, 15, 0)
    aware = datetime(2026, 12, 1, 15, 0, tzinfo=timezone.utc)
    assert _as_utc(naive).tzinfo == timezone.utc
    assert _as_utc(aware) == aware


def test_rest_days_lineup_impact_and_markets(db):
    lg = League(code="EV_TEST", name="EV Test League", provider="test", provider_league_id="p-ev-lg", season="2026")
    db.add(lg)
    db.flush()

    home = Team(league_id=lg.id, name="Alpha FC", provider="test", provider_team_id="p-alpha")
    away = Team(league_id=lg.id, name="Beta FC", provider="test", provider_team_id="p-beta")
    db.add_all([home, away])
    db.flush()

    now = datetime.now(timezone.utc)
    m_prev1 = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=now - timedelta(days=2),
        status=MatchStatus.FINISHED.value,
        home_score=3,
        away_score=1,
        provider="test",
        provider_match_id="p-ev-prev1",
    )
    m_prev2 = Match(
        league_id=lg.id,
        home_team_id=away.id,
        away_team_id=home.id,
        kickoff_at=now - timedelta(days=7),
        status=MatchStatus.FINISHED.value,
        home_score=1,
        away_score=2,
        provider="test",
        provider_match_id="p-ev-prev2",
    )
    m_upcoming = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=now + timedelta(hours=12),
        status=MatchStatus.SCHEDULED.value,
        provider="test",
        provider_match_id="p-ev-up",
    )
    db.add_all([m_prev1, m_prev2, m_upcoming])
    db.flush()

    db.add_all([
        MatchEvent(
            match_id=m_prev1.id,
            minute=22,
            event_type="goal",
            team="home",
            player_name="Star Striker",
            provider="test",
            provider_event_id="ev-test-1",
        ),
        MatchEvent(
            match_id=m_prev2.id,
            minute=55,
            event_type="goal",
            team="away",
            player_name="Star Striker",
            provider="test",
            provider_event_id="ev-test-2",
        ),
    ])
    for idx in range(11):
        db.add(
            Lineup(
                match_id=m_upcoming.id,
                team="home",
                player_name=f"Starter {idx}",
                is_starting=1,
            )
        )
    db.flush()

    engine = ProphitBetFeatureEngine()
    rest_info = engine.compute_rest_days(db, home.id, now + timedelta(hours=12))
    assert rest_info["congested"] is True
    assert rest_info["fatigue_factor"] == 0.93

    impact = engine.compute_lineup_impact(db, m_upcoming.id, home.id, away.id, now + timedelta(hours=12))
    assert impact["home_factor"] == 0.90
    assert any("Star Striker" in note for note in impact["notes"])

    cal = engine.calibrate_lambdas_and_probabilities(db, home.id, away.id, match_id=m_upcoming.id)
    assert abs((cal["p_dnb_h"] + cal["p_dnb_a"]) - 1.0) < 0.01
    assert cal["p_ah_h_m15"] <= cal["p_h"] + 1e-6
    assert cal["p_btts_o25"] <= cal["p_btts"] + 1e-6
    assert cal["p_h_win_o15"] <= cal["p_h"] + 1e-6


def test_sharp_ev_live_and_calibration_endpoints(client, db):
    lg = League(code="API_EV", name="API EV League", provider="test", provider_league_id="p-api-ev", season="2026")
    db.add(lg)
    db.flush()

    home = Team(league_id=lg.id, name="City Strong", provider="test", provider_team_id="p-city-s")
    away = Team(league_id=lg.id, name="Underdog Utd", provider="test", provider_team_id="p-under-u")
    db.add_all([home, away])
    db.flush()

    now = datetime.now(timezone.utc)
    for idx, delta_days in enumerate([10, 5]):
        db.add(
            Match(
                league_id=lg.id,
                home_team_id=home.id,
                away_team_id=away.id,
                kickoff_at=now - timedelta(days=delta_days),
                status=MatchStatus.FINISHED.value,
                home_score=3,
                away_score=0,
                provider="test",
                provider_match_id=f"p-api-fin-{idx}",
            )
        )

    m_up = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=now + timedelta(hours=6),
        status=MatchStatus.SCHEDULED.value,
        provider="test",
        provider_match_id="p-api-up",
    )
    db.add(m_up)
    db.flush()

    snap = OddsSnapshot(match_id=m_up.id, market_type="h2h", source="DraftKings")
    db.add(snap)
    db.flush()
    db.add_all([
        OddsSelection(snapshot_id=snap.id, selection="home", odds=2.50, dedup_hash="ev-test-home-250"),
        OddsSelection(snapshot_id=snap.id, selection="draw", odds=3.40, dedup_hash="ev-test-draw-340"),
        OddsSelection(snapshot_id=snap.id, selection="away", odds=3.10, dedup_hash="ev-test-away-310"),
        OddsSelection(snapshot_id=snap.id, selection="over_2_5", odds=2.20, point=2.5, dedup_hash="ev-test-o25-220"),
    ])
    db.commit()

    r1 = client.get("/api/v1/matches/sharp-ev?min_ev_pct=2.0")
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["total_sharp_picks"] >= 1
    assert d1["picks"][0]["ev_pct"] >= 2.0

    r2 = client.get("/api/v1/matches/live-opportunities")
    assert r2.status_code == 200
    assert "live_count" in r2.json()

    r3 = client.get("/api/v1/matches/league-calibration?days=30")
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["total_evaluated"] >= 2
    assert any(row["league_code"] == "API_EV" for row in d3["leagues"])
