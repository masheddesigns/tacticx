"""Tests for Post-Match Tactical & Weakness Diagnostics + Team Scenario Profile."""
from __future__ import annotations

from datetime import datetime, timezone

from app.db.models.core import League, Match, MatchEvent, MatchStatistic, Team
from app.db.models.enums import MatchStatus
from app.services.tactical_diagnostics import analyze_match_tactics, analyze_team_weaknesses


def _seed_finished_match(db):
    lg = League(code="EPL_TACT", name="Premier League Test", country="England")
    db.add(lg)
    db.flush()

    home = Team(name="Arsenal Test", league_id=lg.id, provider="test", provider_team_id="ars_t")
    away = Team(name="Chelsea Test", league_id=lg.id, provider="test", provider_team_id="che_t")
    db.add_all([home, away])
    db.flush()

    m = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=datetime(2026, 12, 1, 15, 0, tzinfo=timezone.utc),
        status=MatchStatus.FINISHED,
        home_score=1,
        away_score=2,
        provider="test",
        provider_match_id="tact_1",
    )
    db.add(m)
    db.flush()

    stats = [
        MatchStatistic(match_id=m.id, team="home", stat_name="xg", stat_value="2.15", period="full"),
        MatchStatistic(match_id=m.id, team="home", stat_name="total_shots", stat_value="16", period="full"),
        MatchStatistic(match_id=m.id, team="home", stat_name="shots_on_target", stat_value="6", period="full"),
        MatchStatistic(match_id=m.id, team="home", stat_name="possession", stat_value="62%", period="full"),
        MatchStatistic(match_id=m.id, team="home", stat_name="corners", stat_value="7", period="full"),
        MatchStatistic(match_id=m.id, team="away", stat_name="xg", stat_value="1.20", period="full"),
        MatchStatistic(match_id=m.id, team="away", stat_name="total_shots", stat_value="8", period="full"),
        MatchStatistic(match_id=m.id, team="away", stat_name="shots_on_target", stat_value="4", period="full"),
        MatchStatistic(match_id=m.id, team="away", stat_name="possession", stat_value="38%", period="full"),
        MatchStatistic(match_id=m.id, team="away", stat_name="corners", stat_value="3", period="full"),
    ]
    db.add_all(stats)

    events = [
        MatchEvent(match_id=m.id, minute=22, event_type="goal", team="home", player_name="Saka", provider="test", provider_event_id="e1"),
        MatchEvent(match_id=m.id, minute=64, event_type="goal", team="away", player_name="Palmer", provider="test", provider_event_id="e2"),
        MatchEvent(match_id=m.id, minute=84, event_type="goal", team="away", player_name="Jackson", provider="test", provider_event_id="e3"),
        MatchEvent(match_id=m.id, minute=88, event_type="card", team="home", player_name="Rice", provider="test", provider_event_id="e4"),
    ]
    db.add_all(events)
    db.commit()
    return lg, home, away, m


def test_post_match_tactical_diagnostics(db):
    _, home, _, m = _seed_finished_match(db)
    res = analyze_match_tactics(db, m.id)
    assert res is not None
    assert res["mode"] == "post_match"
    assert res["has_detailed_stats"] is True

    home_diag = res["home"]
    assert home_diag["efficiency_stats"]["shot_accuracy_pct"] == 37.5
    assert home_diag["efficiency_stats"]["xg_per_shot"] == 0.13
    assert home_diag["minute_windows"]["76-90'+"]["conceded"] == 1
    assert "Clinical Finisher" in home_diag["what_they_lack"]
    assert "Late-Game Stamina (75'+)" in home_diag["what_they_lack"]
    assert len(home_diag["improvements"]) >= 1

    # Rolling team weakness profile
    prof = analyze_team_weaknesses(db, home.id, limit=5)
    assert prof is not None
    assert prof["has_data"] is True
    assert prof["matches_analyzed"] == 1
    assert prof["scenarios"]["late_conceded_matches"] == 1
    assert prof["scenarios"]["home"]["played"] == 1


def test_pre_match_tactical_mismatch(db):
    lg, home, away, _ = _seed_finished_match(db)
    upcoming = Match(
        league_id=lg.id,
        home_team_id=home.id,
        away_team_id=away.id,
        kickoff_at=datetime(2026, 12, 10, 15, 0, tzinfo=timezone.utc),
        status=MatchStatus.SCHEDULED,
        provider="test",
        provider_match_id="tact_2",
    )
    db.add(upcoming)
    db.commit()

    res = analyze_match_tactics(db, upcoming.id)
    assert res is not None
    assert res["mode"] == "pre_match_mismatch"
    assert res["home_profile"]["has_data"] is True
    assert res["away_profile"]["has_data"] is True


def test_tactical_diagnostics_endpoints(client, db):
    _, home, _, m = _seed_finished_match(db)
    r_match = client.get(f"/api/v1/matches/{m.id}/tactical-diagnostics")
    assert r_match.status_code == 200
    assert r_match.json()["mode"] == "post_match"

    r_club = client.get(f"/api/v1/clubs/{home.id}/weakness-profile")
    assert r_club.status_code == 200
    assert r_club.json()["has_data"] is True

    assert client.get("/api/v1/matches/999999/tactical-diagnostics").status_code == 404
    assert client.get("/api/v1/clubs/999999/weakness-profile").status_code == 404
