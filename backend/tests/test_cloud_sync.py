from app.db.models.core import League, Lineup, Match, MatchEvent, MatchStatistic, Team
from app.db.models.odds import OddsSelection, OddsSnapshot
from app.services.cloud_sync import restore_season_snapshot_if_sparse
from app.services.predictions.sharp_and_live import compute_league_calibration_report, compute_sharp_ev_board


def test_fresh_db_hydrates_from_portable_snapshot_and_is_idempotent(db):
    assert db.query(Match).count() == 0

    res = restore_season_snapshot_if_sparse(db)
    assert res["skipped"] is False
    assert res["leagues_added"] >= 15
    assert res["teams_added"] >= 300
    assert res["matches_added"] >= 500
    assert res["odds_added"] >= 1000
    assert res["lineups_added"] >= 1000

    # Verify fresh DB immediately matches localhost evaluation & sharp-ev behavior
    cal = compute_league_calibration_report(db, days=30)
    assert cal["total_evaluated"] == 200
    assert len(cal["leagues"]) >= 10

    board = compute_sharp_ev_board(db, min_ev_pct=2.0, hours_ahead=240)
    assert "matches_scanned" in board

    # Second run skips automatically when populated
    res_skip = restore_season_snapshot_if_sparse(db)
    assert res_skip["skipped"] is True

    # Forced re-run must remain 100% idempotent (zero duplicates / errors)
    cnt_before = (
        db.query(League).count(),
        db.query(Team).count(),
        db.query(Match).count(),
        db.query(OddsSnapshot).count(),
        db.query(OddsSelection).count(),
        db.query(MatchStatistic).count(),
        db.query(MatchEvent).count(),
        db.query(Lineup).count(),
    )
    res_force = restore_season_snapshot_if_sparse(db, force=True)
    assert res_force["matches_added"] == 0
    assert res_force["odds_added"] == 0
    cnt_after = (
        db.query(League).count(),
        db.query(Team).count(),
        db.query(Match).count(),
        db.query(OddsSnapshot).count(),
        db.query(OddsSelection).count(),
        db.query(MatchStatistic).count(),
        db.query(MatchEvent).count(),
        db.query(Lineup).count(),
    )
    assert cnt_before == cnt_after


def test_asia_leagues_registered_and_null_odds_safe(db, monkeypatch):
    import json
    from app.services import cloud_sync
    from app.services.match_progression import ESPN_LEAGUE_ENDPOINTS, ensure_tracked_leagues

    assert ESPN_LEAGUE_ENDPOINTS["SAUDI_PRO"] == "ksa.1"
    assert ESPN_LEAGUE_ENDPOINTS["ACL_ELITE"] == "afc.champions"
    assert ESPN_LEAGUE_ENDPOINTS["ACL_TWO"] == "afc.cup"
    assert ESPN_LEAGUE_ENDPOINTS["J_LEAGUE"] == "jpn.1"

    m1 = ensure_tracked_leagues(db)
    for code in ("SAUDI_PRO", "ACL_ELITE", "ACL_TWO", "J_LEAGUE"):
        assert code in m1
    m2 = ensure_tracked_leagues(db)
    assert m2 == m1

    sample_payload = {
        "events": [
            {
                "id": "999001",
                "date": "2026-12-03T10:00Z",
                "competitions": [
                    {
                        "odds": [None],
                        "status": {"type": {"name": "STATUS_FULL_TIME"}},
                        "competitors": [
                            {"homeAway": "home", "score": "2", "team": {"id": "101", "displayName": "Al Hilal"}},
                            {"homeAway": "away", "score": "1", "team": {"id": "102", "displayName": "Kashiwa Reysol"}},
                        ],
                    }
                ],
            }
        ]
    }

    class _FakeResp:
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def read(self):
            return json.dumps(sample_payload).encode()

    monkeypatch.setattr(cloud_sync.urllib.request, "urlopen", lambda *a, **kw: _FakeResp())
    parsed = cloud_sync._fetch_scoreboard_with_odds(("ACL_ELITE", "afc.champions", "20261203"))
    assert len(parsed) == 1
    assert parsed[0]["league_code"] == "ACL_ELITE"
    assert parsed[0]["odds"] is None
    assert parsed[0]["home_score"] == 2
    assert parsed[0]["away_score"] == 1


def test_season_recorder_calendar_discovery_and_dashboard_metrics(client, db, monkeypatch):
    import json
    from datetime import datetime, timezone
    from app.services import cloud_sync
    from app.services.match_progression import ESPN_LEAGUE_ENDPOINTS, ensure_tracked_leagues

    assert ESPN_LEAGUE_ENDPOINTS["UNL"] == "uefa.nations"
    assert ESPN_LEAGUE_ENDPOINTS["FRIENDLIES"] == "fifa.friendly"

    lgs = ensure_tracked_leagues(db)
    assert "FRIENDLIES" in lgs
    assert "UNL" in lgs

    # Verify calendar discovery extracts 2026 matchdays without network errors
    cal_payload = {
        "leagues": [
            {
                "name": "Saudi Pro League",
                "calendar": [
                    "2026-08-13T07:00Z",
                    "2026-09-20T07:00Z",
                    "2028-05-01T07:00Z",
                ],
            }
        ]
    }

    class _CalResp:
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def read(self):
            return json.dumps(cal_payload).encode()

    monkeypatch.setattr(cloud_sync.urllib.request, "urlopen", lambda *a, **kw: _CalResp())
    dts = cloud_sync._fetch_league_calendar_dates("SAUDI_PRO", "ksa.1", season_start="20260701", days_ahead=14)
    assert "20260813" in dts
    assert "20260920" in dts
    assert "20280501" not in dts

    # Verify /api/v1/jobs/dashboard exposes finished_count, odds_count, UTC Z timestamp & NATIONS_LEAGUE alias
    t1 = Team(league_id=lgs["UNL"], name="France", provider="test", provider_team_id="t-fra")
    t2 = Team(league_id=lgs["UNL"], name="Italy", provider="test", provider_team_id="t-ita")
    db.add_all([t1, t2])
    db.flush()
    m = Match(
        league_id=lgs["UNL"],
        home_team_id=t1.id,
        away_team_id=t2.id,
        kickoff_at=datetime(2026, 11, 17, 19, 45, tzinfo=timezone.utc),
        status="FINISHED",
        home_score=3,
        away_score=1,
        provider="test",
        provider_match_id="unl-test-1",
    )
    db.add(m)
    db.commit()

    r = client.get("/api/v1/jobs/dashboard")
    assert r.status_code == 200
    comps = r.json()["competitions"]
    assert comps["UNL"]["fixture_count"] >= 1
    assert comps["UNL"]["finished_count"] >= 1
    assert comps["NATIONS_LEAGUE"]["fixture_count"] == comps["UNL"]["fixture_count"]
    assert comps["NATIONS_LEAGUE"]["latest_observation"].endswith("Z")
