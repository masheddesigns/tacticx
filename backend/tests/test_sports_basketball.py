"""Unit & API tests for Basketball Elo + Four Factors + Parimatch Micro-Markets."""
from __future__ import annotations

from app.services.sports.basketball_ml import compute_basketball_prediction
from app.services.sports.registry import get_basketball_tournaments, get_sports_catalog


def test_basketball_catalog_and_tournaments():
    sports = {s["id"]: s for s in get_sports_catalog()}
    assert sports["basketball"]["status"] == "active"
    assert sports["basketball"]["route"] == "/basketball"

    tourneys = get_basketball_tournaments()
    keys = {t["key"] for t in tourneys}
    assert {"nba", "euroleague", "fiba", "ncaa_m", "wnba"}.issubset(keys)


def test_basketball_ml_and_parimatch_markets():
    pred = compute_basketball_prediction(
        league_key="nba",
        status="UPCOMING",
        home_team="Houston Rockets",
        away_team="Phoenix Suns",
        home_record="15-8",
        away_record="12-11",
        market_spread=-3.5,
        market_total=224.5,
    )
    assert abs((pred["moneyline"]["home_prob"] + pred["moneyline"]["away_prob"]) - 100.0) < 0.2
    reg = pred["three_way_reg"]
    assert abs((reg["home_prob"] + reg["draw_ot_prob"] + reg["away_prob"]) - 100.0) < 0.3
    assert len(pred["top_recommendations"]) == 3
    mm = pred["micromarkets"]
    assert len(mm["spread_ladder"]) == 5
    assert len(mm["totals_ladder"]) == 5
    assert len(mm["quarters"]) == 4
    assert len(mm["race_to"]) == 3
    assert len(mm["player_props"]) == 8
    assert mm["player_props"][0]["proj_pra"] > mm["player_props"][0]["proj_pts"]


def test_basketball_routes(client):
    res = client.get("/api/v1/sports/basketball/tournaments")
    assert res.status_code == 200
    assert len(res.json()["tournaments"]) >= 5

    res_m = client.get("/api/v1/sports/basketball/matches")
    assert res_m.status_code == 200
    assert res_m.json()["sport"] == "basketball"
