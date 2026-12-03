from datetime import datetime, timedelta, timezone

from app.db.models.core import League, Match, Team
from app.db.models.enums import MatchStatus


def test_cross_comp_club_history_and_h2h_endpoints(client, db):
    lg_league = League(code="ESP_1", name="La Liga", provider="test", provider_league_id="p-esp1", season="2026")
    lg_cup = League(code="ESP_CUP", name="Copa del Rey", provider="test", provider_league_id="p-espc", season="2026")
    lg_ucl = League(code="EU_UCL", name="UEFA Champions League", provider="test", provider_league_id="p-ucl", season="2026")
    db.add_all([lg_league, lg_cup, lg_ucl])
    db.flush()

    barca = Team(league_id=lg_league.id, name="FC Alpha", provider="test", provider_team_id="p-alpha-h")
    madrid = Team(league_id=lg_league.id, name="Real Beta", provider="test", provider_team_id="p-beta-a")
    db.add_all([barca, madrid])
    db.flush()

    now = datetime.now(timezone.utc)
    # 1. League clash
    m1 = Match(
        league_id=lg_league.id,
        home_team_id=barca.id,
        away_team_id=madrid.id,
        kickoff_at=now - timedelta(days=30),
        status=MatchStatus.FINISHED.value,
        home_score=3,
        away_score=1,
        provider="test",
        provider_match_id="h2h-m1",
    )
    # 2. Cup clash
    m2 = Match(
        league_id=lg_cup.id,
        home_team_id=madrid.id,
        away_team_id=barca.id,
        kickoff_at=now - timedelta(days=15),
        status=MatchStatus.FINISHED.value,
        home_score=2,
        away_score=2,
        provider="test",
        provider_match_id="h2h-m2",
    )
    # 3. Upcoming UCL clash between the two clubs
    m_up = Match(
        league_id=lg_ucl.id,
        home_team_id=barca.id,
        away_team_id=madrid.id,
        kickoff_at=now + timedelta(days=2),
        status=MatchStatus.SCHEDULED.value,
        provider="test",
        provider_match_id="h2h-m-up",
    )
    db.add_all([m1, m2, m_up])
    db.commit()

    # Check club all-competitions history endpoint
    r_club = client.get(f"/api/v1/clubs/{barca.id}/all-competitions-history")
    assert r_club.status_code == 200
    dc = r_club.json()
    assert dc["summary"]["played"] == 2
    assert dc["summary"]["wins"] == 1
    assert dc["summary"]["draws"] == 1
    comp_names = {c["name"] for c in dc["competitions"]}
    assert {"La Liga", "Copa del Rey"}.issubset(comp_names)

    # Check filtered group=CUP
    r_cup = client.get(f"/api/v1/clubs/{barca.id}/all-competitions-history?group=CUP")
    assert r_cup.status_code == 200
    assert len(r_cup.json()["matches"]) == 1
    assert r_cup.json()["matches"][0]["competition"] == "Copa del Rey"

    # Check clubs H2H endpoint
    r_h2h = client.get(f"/api/v1/clubs/h2h?home_team_id={barca.id}&away_team_id={madrid.id}")
    assert r_h2h.status_code == 200
    dh = r_h2h.json()
    assert dh["summary"]["total_meetings"] == 2
    assert dh["summary"]["home_wins"] == 1
    assert dh["summary"]["draws"] == 1
    assert dh["summary"]["btts_pct"] == 100.0
    assert len(dh["competitions_breakdown"]) == 2

    # Check match-level H2H endpoint
    r_m_h2h = client.get(f"/api/v1/matches/{m_up.id}/h2h-history")
    assert r_m_h2h.status_code == 200
    assert r_m_h2h.json()["summary"]["total_meetings"] == 2
