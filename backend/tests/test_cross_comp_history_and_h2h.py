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


def test_utc_iso_suffixes_and_iana_tz_bucketing(client, db):
    lg = League(code="TZ_LG", name="TZ League", provider="test", provider_league_id="p-tz", season="2026")
    db.add(lg)
    db.flush()
    h = Team(league_id=lg.id, name="TZ Home", provider="test", provider_team_id="p-tz-h")
    a = Team(league_id=lg.id, name="TZ Away", provider="test", provider_team_id="p-tz-a")
    db.add_all([h, a])
    db.flush()

    # 2026-12-15 20:00 UTC -> 2026-12-16 01:30 IST, 2026-12-15 15:00 EST (America/New_York)
    m = Match(
        league_id=lg.id,
        home_team_id=h.id,
        away_team_id=a.id,
        kickoff_at=datetime(2026, 12, 15, 20, 0, tzinfo=timezone.utc),
        status=MatchStatus.SCHEDULED.value,
        provider="test",
        provider_match_id="p-tz-m",
    )
    db.add(m)
    db.commit()

    # Should appear on 2026-12-15 in UTC & America/New_York, and on 2026-12-16 in Asia/Kolkata
    r_utc = client.get("/api/v1/matches?date=2026-12-15&tz=UTC&league=TZ_LG&team=TZ%20Home").json()
    assert len(r_utc["data"]) == 1
    ko = r_utc["data"][0]["kickoff_at"]
    assert ko.endswith("Z") or ko.endswith("+00:00")

    r_ny = client.get("/api/v1/matches?date=2026-12-15&tz=America/New_York&league=TZ_LG&team=TZ%20Home").json()
    assert len(r_ny["data"]) == 1

    r_ist_dec15 = client.get("/api/v1/matches?date=2026-12-15&tz=Asia/Kolkata&league=TZ_LG&team=TZ%20Home").json()
    assert len(r_ist_dec15["data"]) == 0

    r_ist_dec16 = client.get("/api/v1/matches?date=2026-12-16&tz=Asia/Kolkata&league=TZ_LG&team=TZ%20Home").json()
    assert len(r_ist_dec16["data"]) == 1
