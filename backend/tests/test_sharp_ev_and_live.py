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


def test_live_inplay_bivariate_form_h2h_and_slips(client, db, monkeypatch):
    from app.api.routes import matches as matches_routes
    from app.services.predictions.live_engine import _compute_live_lambdas

    monkeypatch.setattr(matches_routes, "_refresh_live_matches_if_needed", lambda *a, **kw: None)

    lg = League(code="LIVE_T", name="Live Test League", provider="test", provider_league_id="p-live-lg", season="2026")
    db.add(lg)
    db.flush()

    t1 = Team(league_id=lg.id, name="Form Giants FC", provider="test", provider_team_id="p-fg")
    t2 = Team(league_id=lg.id, name="Strugglers United", provider="test", provider_team_id="p-su")
    t3 = Team(league_id=lg.id, name="Goals Athletic", provider="test", provider_team_id="p-ga")
    t4 = Team(league_id=lg.id, name="Open City", provider="test", provider_team_id="p-oc")
    db.add_all([t1, t2, t3, t4])
    db.flush()

    now = datetime.now(timezone.utc)
    # Strong home H2H + recent winning form for t1 vs t2
    hist_matches = [
        Match(league_id=lg.id, home_team_id=t1.id, away_team_id=t2.id, kickoff_at=now - timedelta(days=20),
              status=MatchStatus.FINISHED.value, home_score=3, away_score=1, provider="test", provider_match_id="lh-1"),
        Match(league_id=lg.id, home_team_id=t2.id, away_team_id=t1.id, kickoff_at=now - timedelta(days=40),
              status=MatchStatus.FINISHED.value, home_score=0, away_score=2, provider="test", provider_match_id="lh-2"),
        Match(league_id=lg.id, home_team_id=t1.id, away_team_id=t3.id, kickoff_at=now - timedelta(days=6),
              status=MatchStatus.FINISHED.value, home_score=3, away_score=1, provider="test", provider_match_id="lh-3"),
        Match(league_id=lg.id, home_team_id=t4.id, away_team_id=t2.id, kickoff_at=now - timedelta(days=5),
              status=MatchStatus.FINISHED.value, home_score=2, away_score=0, provider="test", provider_match_id="lh-4"),
        Match(league_id=lg.id, home_team_id=t3.id, away_team_id=t4.id, kickoff_at=now - timedelta(days=12),
              status=MatchStatus.FINISHED.value, home_score=2, away_score=2, provider="test", provider_match_id="lh-5"),
        Match(league_id=lg.id, home_team_id=t4.id, away_team_id=t3.id, kickoff_at=now - timedelta(days=28),
              status=MatchStatus.FINISHED.value, home_score=3, away_score=2, provider="test", provider_match_id="lh-6"),
    ]
    db.add_all(hist_matches)
    db.flush()

    # Two active matches: HALFTIME 0-0 & LIVE 70' 2-0
    m_live1 = Match(
        league_id=lg.id,
        home_team_id=t1.id,
        away_team_id=t2.id,
        kickoff_at=now - timedelta(minutes=50),
        status=MatchStatus.HALFTIME.value,
        minute=45,
        home_score=0,
        away_score=0,
        provider="test",
        provider_match_id="live-m1",
    )
    m_live2 = Match(
        league_id=lg.id,
        home_team_id=t3.id,
        away_team_id=t4.id,
        kickoff_at=now - timedelta(minutes=70),
        status=MatchStatus.LIVE.value,
        minute=70,
        home_score=2,
        away_score=0,
        provider="test",
        provider_match_id="live-m2",
    )
    db.add_all([m_live1, m_live2])
    db.commit()

    resp = client.get("/api/v1/matches/live-opportunities")
    assert resp.status_code == 200
    data = resp.json()
    assert data["live_count"] == 2
    assert data["scanner_meta"]["form_integrated"] is True
    assert data["scanner_meta"]["h2h_integrated"] is True
    assert len(data["live_slips"]) >= 2

    opp_by_mid = {o["match_id"]: o for o in data["opportunities"]}
    o1 = opp_by_mid[m_live1.id]
    assert o1["remaining_home_xg"] > o1["remaining_away_xg"]
    assert o1["h2h_insight"]["total_meetings"] >= 2
    assert o1["h2h_insight"]["home_wins"] >= 2
    assert o1["form_edge"]["home_ppg"] > o1["form_edge"]["away_ppg"]
    assert o1["live_win_probs"]["double_chance_1x"] > 75.0
    assert len(o1["top_live_outcomes"]) >= 2
    assert o1["recommended_reason"]

    # Leading 2-0 at 70' should recognize high Home Win (>85%) / Double Chance (>95%) & forward-looking markets only
    o2 = opp_by_mid[m_live2.id]
    assert o2["live_win_probs"]["home_win"] > 85.0
    assert o2["live_win_probs"]["double_chance_1x"] > 95.0
    for oc in o2["top_live_outcomes"]:
        assert "Over 1.5" not in oc["pick"]  # never recommend already-settled 1.5 line at 2-0!

    # Multi-leg slip verified
    multi_slips = [s for s in data["live_slips"] if s["selections_count"] >= 2]
    assert len(multi_slips) >= 1
    assert multi_slips[0]["win_probability"] > 40.0
    assert multi_slips[0]["total_odds"] >= 1.04

    # Red card asymmetry test: Away red boosts home xG and lowers away xG
    base_calib = {"lam_h": 1.4, "lam_a": 1.2}
    base_ctx = {"form_edge_home": 0.0, "h2h_edge": 0.0, "tempo_scale": 1.0}
    lams_even = _compute_live_lambdas(base_calib, base_ctx, 50, 0, 0, {}, {})
    lams_red = _compute_live_lambdas(base_calib, base_ctx, 50, 0, 0, {}, {"redCards": 1.0})
    assert lams_red["lam_rem_h"] > lams_even["lam_rem_h"]
    assert lams_red["lam_rem_a"] < lams_even["lam_rem_a"]
