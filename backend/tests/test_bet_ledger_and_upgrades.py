from datetime import datetime, timedelta, timezone

from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus
from app.db.models.odds import OddsSelection, OddsSnapshot
from app.services.features.prophitbet import ProphitBetFeatureEngine, devig_1x2, devig_two_way


def test_devig_helpers_remove_overround():
    dv3 = devig_1x2(2.0, 3.5, 3.8)
    assert abs((dv3["p_h"] + dv3["p_d"] + dv3["p_a"]) - 1.0) < 0.01
    assert dv3["overround_pct"] > 0.0

    dv2 = devig_two_way(1.91, 1.91)
    assert abs(dv2["p_a"] - 0.5) < 0.001
    assert dv2["overround_pct"] > 4.0


def test_league_calibration_profile_adjusts_tempo_and_cup(db):
    lg_high = League(code="BUNDESLIGA", name="Bundesliga", provider="test", provider_league_id="p-lg-b", season="2026")
    lg_cup = League(code="COPA_DEL_REY", name="Copa del Rey", provider="test", provider_league_id="p-lg-c", season="2026")
    db.add_all([lg_high, lg_cup])
    db.flush()

    h = Team(league_id=lg_high.id, name="High Attack", provider="test", provider_team_id="p-ha")
    a = Team(league_id=lg_high.id, name="Open Defense", provider="test", provider_team_id="p-od")
    db.add_all([h, a])
    db.flush()

    now = datetime.now(timezone.utc)
    for idx in range(7):
        db.add(
            Match(
                league_id=lg_high.id,
                home_team_id=h.id,
                away_team_id=a.id,
                kickoff_at=now - timedelta(days=idx + 1),
                status=MatchStatus.FINISHED.value,
                home_score=3,
                away_score=1,
                provider="test",
                provider_match_id=f"p-hi-{idx}",
            )
        )
    db.flush()

    pb = ProphitBetFeatureEngine()
    prof_high = pb.get_league_calibration_profile(db, lg_high.id)
    assert prof_high["tempo_scale"] > 1.05
    assert prof_high["is_cup"] is False

    prof_cup = pb.get_league_calibration_profile(db, lg_cup.id)
    assert prof_cup["is_cup"] is True
    assert prof_cup["home_scale"] < 1.0


def test_user_bet_ledger_exposure_clv_and_settlement(client, db):
    lg = League(code="LEDGER_LG", name="Ledger League", provider="test", provider_league_id="p-led-lg", season="2026")
    db.add(lg)
    db.flush()

    home = Team(league_id=lg.id, name="Real Alpha", provider="test", provider_team_id="p-ra")
    away = Team(league_id=lg.id, name="Real Beta", provider="test", provider_team_id="p-rb")
    db.add_all([home, away])
    db.flush()

    now = datetime.now(timezone.utc)
    m_fin = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=now - timedelta(hours=3),
        status=MatchStatus.FINISHED.value,
        home_score=2,
        away_score=0,
        provider="test",
        provider_match_id="p-led-fin",
    )
    m_draw = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=now - timedelta(hours=4),
        status=MatchStatus.FINISHED.value,
        home_score=1,
        away_score=1,
        provider="test",
        provider_match_id="p-led-draw",
    )
    db.add_all([m_fin, m_draw])
    db.flush()

    # Closing DraftKings odds at 1.90 (so taking @2.10 gives positive CLV)
    snap = OddsSnapshot(match_id=m_fin.id, market_type="h2h", source="DraftKings", timestamp=now - timedelta(hours=3, minutes=5))
    db.add(snap)
    db.flush()
    db.add_all([
        OddsSelection(snapshot_id=snap.id, selection="home", odds=1.90, dedup_hash="led-close-h-190"),
        OddsSelection(snapshot_id=snap.id, selection="draw", odds=3.40, dedup_hash="led-close-d-340"),
        OddsSelection(snapshot_id=snap.id, selection="away", odds=4.20, dedup_hash="led-close-a-420"),
    ])
    db.commit()

    # Log a bet on finished match -> settles as WON with positive CLV
    resp1 = client.post(
        "/api/v1/bets",
        json={
            "match_id": m_fin.id,
            "fixture": "Real Alpha vs Real Beta",
            "home_team": "Real Alpha",
            "away_team": "Real Beta",
            "league_code": "LEDGER_LG",
            "league_name": "Ledger League",
            "source_tab": "SHARP_EV",
            "market": "1X2",
            "pick": "Real Alpha to Win",
            "model_probability": 58.0,
            "odds_taken": 2.10,
            "stake_units": 5.0,
        },
    )
    assert resp1.status_code == 200
    assert resp1.json()["exposure_warning"] is False

    # Log a DNB bet on a 1-1 draw exceeding daily 8.0u pending exposure cap
    resp2 = client.post(
        "/api/v1/bets",
        json={
            "match_id": m_draw.id,
            "fixture": "Real Alpha vs Real Beta",
            "home_team": "Real Alpha",
            "away_team": "Real Beta",
            "league_code": "LEDGER_LG",
            "league_name": "Ledger League",
            "source_tab": "SHARP_EV",
            "market": "Draw No Bet",
            "pick": "Real Alpha (Draw No Bet)",
            "model_probability": 62.0,
            "odds_taken": 1.65,
            "stake_units": 4.0,
        },
    )
    assert resp2.status_code == 200
    assert resp2.json()["exposure_warning"] is True

    # Trigger settlement + inspect ledger
    s_resp = client.post("/api/v1/bets/settle")
    assert s_resp.status_code == 200
    summary = s_resp.json()["summary"]
    assert summary["won"] == 1
    assert summary["void"] == 1
    assert summary["net_units"] == 5.5  # 5.0 * (2.10 - 1.0)
    assert summary["current_bankroll"] == 105.5
    assert summary["avg_clv_pct"] is not None and summary["avg_clv_pct"] > 10.0

    # Delete bet works cleanly
    bid = summary["bets"][0]["id"]
    d_resp = client.delete(f"/api/v1/bets/{bid}")
    assert d_resp.status_code == 200


def test_sharp_ev_filters_and_sorting(client, db):
    r = client.get("/api/v1/matches/sharp-ev?min_ev_pct=2.0&best_per_match=true&sort_by=prob_desc&market=1X2")
    assert r.status_code == 200
    payload = r.json()
    assert "leagues" in payload and "markets" in payload
