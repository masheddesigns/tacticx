"""Tests for multi-sport registry and Cricket live/upcoming intelligence routes."""
from __future__ import annotations

from app.services.sports import cricket


_FAKE_SCOREPANEL = {
    "scores": [
        {
            "leagues": [{"id": "24484", "name": "Bangladesh tour of South Africa 2026/27", "abbreviation": "BAN in SA"}],
            "events": [
                {
                    "id": "1525665",
                    "name": "South Africa v Bangladesh",
                    "date": "2026-12-04T11:30Z",
                    "status": {"summary": "Starts at 13:30 local time", "type": {"state": "pre", "shortDetail": "Scheduled"}},
                    "competitions": [
                        {
                            "class": {"internationalClassId": "2", "generalClassCard": "ODI", "eventType": "ODI"},
                            "venue": {"fullName": "St George's Park", "address": {"city": "Gqeberha", "country": "South Africa"}},
                            "competitors": [
                                {"homeAway": "home", "score": "", "winner": False, "team": {"displayName": "South Africa", "abbreviation": "SA", "logo": ""}},
                                {"homeAway": "away", "score": "", "winner": False, "team": {"displayName": "Bangladesh", "abbreviation": "BAN", "logo": ""}},
                            ],
                        }
                    ],
                }
            ],
        },
        {
            "leagues": [{"id": "8661", "name": "Syed Mushtaq Ali Trophy", "abbreviation": "India Dom T20"}],
            "events": [
                {
                    "id": "1546796",
                    "name": "Baroda v Vidarbha",
                    "date": "2026-12-04T05:30Z",
                    "status": {"summary": "Baroda require 148 runs", "type": {"state": "in", "shortDetail": "Live"}},
                    "competitions": [
                        {
                            "class": {"internationalClassId": "0", "generalClassCard": "Twenty20", "eventType": "T20"},
                            "venue": {"fullName": "VCA Stadium", "address": {"city": "Nagpur", "country": "India"}},
                            "competitors": [
                                {"homeAway": "home", "score": "14/0 (1.4/20 ov, target 162)", "winner": False, "team": {"displayName": "Baroda", "abbreviation": "BDA", "logo": ""}},
                                {"homeAway": "away", "score": "161/7", "winner": False, "team": {"displayName": "Vidarbha", "abbreviation": "VID", "logo": ""}},
                            ],
                        }
                    ],
                }
            ],
        },
    ]
}


def test_list_sports_catalog(client):
    res = client.get("/api/v1/sports")
    assert res.status_code == 200
    ids = [s["id"] for s in res.json()["sports"]]
    assert ids == ["football", "cricket", "basketball", "tennis"]


def test_cricket_matches_and_filters(client, monkeypatch):
    cricket._CACHE["matches"] = []
    cricket._CACHE["ts"] = 0.0

    def fake_fetch(url: str, timeout: int = 8):
        if "scorepanel" in url:
            return _FAKE_SCOREPANEL
        return None

    monkeypatch.setattr(cricket, "_fetch_json", fake_fetch)

    res = client.get("/api/v1/sports/cricket/matches?refresh=true")
    assert res.status_code == 200
    body = res.json()
    assert body["counts"]["total"] == 2
    assert body["counts"]["international"] == 1
    assert body["counts"]["domestic"] == 1
    assert body["counts"]["live"] == 1

    # Filter international ODI
    intl = client.get("/api/v1/sports/cricket/matches?scope=international&format=ODI")
    assert intl.status_code == 200
    assert len(intl.json()["matches"]) == 1
    assert intl.json()["matches"][0]["home_team"]["name"] == "South Africa"

    # Detail endpoint
    detail = client.get("/api/v1/sports/cricket/matches/1546796")
    assert detail.status_code == 200
    assert detail.json()["intelligence"]["home_win_prob"] > 0

    # Predictions & Slips endpoint
    preds = client.get("/api/v1/sports/cricket/predictions")
    assert preds.status_code == 200
    pbody = preds.json()
    assert pbody["summary"]["active_picks"] == 2
    assert pbody["summary"]["slips_count"] >= 2
    assert len(pbody["curated_slips"]) >= 2

    # Cricket & Football Tournament Winner / Top-4 Futures
    cfut = client.get("/api/v1/sports/cricket/futures?tournament_id=ipl")
    assert cfut.status_code == 200
    assert cfut.json()["champion_favorite"]["title_prob"] > 0
    assert len(cfut.json()["top4_locks"]) == 4

    ffut = client.get("/api/v1/sports/football/futures?league_code=EPL")
    assert ffut.status_code == 200
    assert ffut.json()["sport"] == "football"


def test_unified_engines_math_and_status(client):
    from app.services.predictions.unified_engine import shin_implied_probabilities, unified_dixon_coles_1x2
    from app.services.sports.cricket_ml import remaining_batting_resource

    ph, pd, pa = shin_implied_probabilities((1.80, 3.60, 4.50))
    assert abs((ph + pd + pa) - 1.0) < 1e-6
    assert ph > pd > pa

    dc = unified_dixon_coles_1x2(1.6, 1.1)
    assert abs((dc["home"] + dc["draw"] + dc["away"]) - 1.0) < 1e-3

    res_full = remaining_batting_resource(0.0, 0, 20.0)
    res_half = remaining_batting_resource(10.0, 3, 20.0)
    assert 0.99 <= res_full <= 1.0
    assert 0.25 <= res_half <= 0.70

    st = client.get("/api/v1/sports/engines/status")
    assert st.status_code == 200
    assert "Unified Football Ensemble" in st.json()["football"]["engine"]
    assert "Unified Cricket ML" in st.json()["cricket"]["engine"]

    # Micro-markets check
    from app.services.sports.cricket_micromarkets import compute_cricket_micromarkets
    mm = compute_cricket_micromarkets(
        fmt_family="T20",
        status="LIVE",
        home_team="India",
        away_team="Australia",
        pitch_label="Batting / High-Scoring",
        par_delta=12,
        parsed_h=(85, 2, 9.2, None),
        parsed_a=None,
    )
    assert mm["over_runs"]["expected_runs"] > 0
    assert abs((mm["odd_even"]["over_odd_prob"] + mm["odd_even"]["over_even_prob"]) - 100.0) < 0.2
    assert len(mm["next_wicket"]["methods"]) == 4
    assert len(mm["player_to_score"]) == 4
    assert len(mm["visualizations"]["worm_series"]) == 10
