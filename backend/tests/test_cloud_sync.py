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
