"""Tests for Tennis Surface Elo, Parimatch Markets & Multi-Sport Ledger."""
from __future__ import annotations

from app.services.sports.registry import get_sports_catalog, get_tennis_tournaments
from app.services.sports.tennis_ml import compute_tennis_prediction


def test_tennis_catalog_and_ml():
    sports = {s["id"]: s for s in get_sports_catalog()}
    assert sports["tennis"]["status"] == "active"
    assert sports["tennis"]["route"] == "/tennis"
    assert len(get_tennis_tournaments()) >= 2

    pred = compute_tennis_prediction(
        tour="Next Gen ATP Finals",
        surface="Hard",
        status="UPCOMING",
        player_a="Carlos Alcaraz",
        player_b="Jannik Sinner",
    )
    assert abs((pred["winner"]["home_prob"] + pred["winner"]["away_prob"]) - 100.0) < 0.2
    mm = pred["micromarkets"]
    assert len(mm["set_scores"]) == 4
    assert len(mm["games_ladder"]) == 3
    assert len(pred["top_recommendations"]) == 3


def test_tennis_and_ledger_routes(client):
    r1 = client.get("/api/v1/sports/tennis/tournaments")
    assert r1.status_code == 200
    assert len(r1.json()["tournaments"]) >= 2

    r2 = client.get("/api/v1/sports/tennis/matches")
    assert r2.status_code == 200
    assert r2.json()["sport"] == "tennis"

    r3 = client.get("/api/v1/sports/ledger?sport=all")
    assert r3.status_code == 200
    assert "summary" in r3.json()
    assert "records" in r3.json()
