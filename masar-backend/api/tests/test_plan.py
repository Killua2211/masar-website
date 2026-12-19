"""Tests for door-to-door planning, geocoding and walking, with a fake network and fake services (no internet)."""
import json
import re
import urllib.error

import pytest

from api import config, places, plan as planner, routing

M = 1 / 111_000  # one metre of latitude, in degrees


def st(id, north_m, east_m=0):
    return {"id": id, "name_en": f"S{id}", "name_ar": None, "lat": 30.0 + north_m * M, "lon": 31.2 + east_m * M / 0.866}


def line(id, name=None, mode="metro"):
    return {"id": id, "name_en": name or f"Line {id}", "mode": mode, "headway_min": None, "line_group": name or f"Line {id}"}


def stop(line_id, station_id, seq, minutes=None):
    return {"line_id": line_id, "station_id": station_id, "seq": seq, "min_from_prev": minutes, "time_method": "estimate"}


def fake_walker(lat1, lon1, lat2, lon2):
    d = planner.distance_m(lat1, lon1, lat2, lon2) * 1.3  # roads are longer than a straight line
    return {"distance_m": round(d), "minutes": round(d / 80, 1), "geometry": [[lon1, lat1], [lon2, lat2]]}


def pt(north_m, east_m=0, label="Somewhere"):
    s = st(0, north_m, east_m)
    return {"lat": s["lat"], "lon": s["lon"], "label": label}


@pytest.fixture
def city():
    """Three separate lines, each with 3 stations, side by side:
         line 1 (S1-S2-S3, 10 min), line 2 (S4-S5-S6, 12 min), line 3 (S7-S8-S9, 14 min).
       Stations 1/4/7 are all within 600 m of the start point, 3/6/9 within 600 m of the destination."""
    stations = [st(1, 0, -300), st(2, 3000, -300), st(3, 6000, -300),
                st(4, 0, 300), st(5, 3000, 300), st(6, 6000, 300),
                st(7, 0, 0), st(8, 3000, 0), st(9, 6000, 0)]
    lines = [line(1), line(2), line(3)]
    stops = [stop(1, 1, 1), stop(1, 2, 2, 5), stop(1, 3, 3, 5),
             stop(2, 4, 1), stop(2, 5, 2, 6), stop(2, 6, 3, 6),
             stop(3, 7, 1), stop(3, 8, 2, 7), stop(3, 9, 3, 7)]
    return routing.build_network(lines, stations, stops, [])


def all_text(result):
    return json.dumps(result, ensure_ascii=False)


def test_both_ends_inside_coverage_give_two_or_three_alternatives(city):
    result = planner.plan(city, pt(0, 0), pt(6000, 0), fake_walker)
    assert result["status"] == "ok"
    routes = result["routes"]
    assert 2 <= len(routes) <= 3
    assert [r["labels"][0] for r in routes][0] == "fastest"
    assert "fewest_transfers" in sum((r["labels"] for r in routes), [])
    # every route is walk + ride + walk, with times from the walker (estimates)
    for r in routes:
        types = [l["type"] for l in r["legs"]]
        assert types[0] == "walk" and types[-1] == "walk" and types[1] == "metro"
        assert r["legs"][0]["time_method"] == "estimate"
        assert r["eta_min"] == pytest.approx(r["breakdown"]["walk_min"] + r["breakdown"]["masar_min"], abs=0.11)
    # a different boarding station and a different line each time: no duplicates
    assert len({(r["stations"][0]["id"], r["stations"][-1]["id"]) for r in routes}) == len(routes)
    assert routes[0]["eta_min"] <= routes[1]["eta_min"]


def test_single_line_trip_returns_one_route_and_the_message(city):
    result = planner.plan(city, {"station_id": 1}, {"station_id": 3}, fake_walker)
    assert len(result["routes"]) == 1
    assert result["routes"][0]["labels"] == ["fastest", "fewest_transfers"]
    assert result["message"]["code"] == "only_one_route"
    assert result["message"]["text_en"] == "Only one route found"
    assert [l["type"] for l in result["routes"][0]["legs"]] == ["metro"]


def two_speed_network(slow_total):
    """Fast line 60 min, slow line slow_total min, both between stations near the same two points."""
    stations = [st(1, 0, -300), st(2, 9000, -300), st(3, 0, 300), st(4, 9000, 300)]
    stops = [stop(1, 1, 1), stop(1, 2, 2, 60), stop(2, 3, 1), stop(2, 4, 2, slow_total)]
    return routing.build_network([line(1), line(2)], stations, stops, [])


@pytest.mark.parametrize("slow_total, kept", [(79, True), (81, False), (95, False)])
def test_too_slow_alternative_is_dropped(slow_total, kept):
    # 60 min fastest: an alternative may be 1.5x (90) and at most 20 min longer (80) -> 79 stays, 81 and 95 go
    result = planner.plan(two_speed_network(slow_total), pt(0), pt(9000), fake_walker)
    assert (len(result["routes"]) == 2) is kept
    if not kept:
        assert result["message"]["code"] == "only_one_route"


def test_relative_limit_also_applies():
    # Two lines between the same two stations: 10 min and 16 min. 16 is only 6 min longer, but more than 1.5x.
    stations = [st(1, 0), st(2, 3000)]
    stops = [stop(1, 1, 1), stop(1, 2, 2, 10), stop(2, 1, 1), stop(2, 2, 2, 16)]
    net = routing.build_network([line(1), line(2)], stations, stops, [])
    assert len(planner.plan(net, {"station_id": 1}, {"station_id": 2}, fake_walker)["routes"]) == 1
    stops[3]["min_from_prev"] = 14  # 1.4x and 4 min longer: kept
    net = routing.build_network([line(1), line(2)], stations, stops, [])
    assert len(planner.plan(net, {"station_id": 1}, {"station_id": 2}, fake_walker)["routes"]) == 2


def test_a_start_one_km_away_gets_a_walking_leg(city):
    result = planner.plan(city, pt(-1000, -300), {"station_id": 3}, fake_walker)
    leg = result["routes"][0]["legs"][0]
    assert leg["type"] == "walk" and leg["time_method"] == "estimate" and leg["minutes"] > 10
    assert leg["geometry"] and leg["from"]["label"] == "Somewhere"
    assert result["routes"][0]["eta_is_lower_bound"] is False


def test_a_start_five_km_away_has_an_uncovered_leg_with_no_time(city):
    result = planner.plan(city, pt(-5000, -300), {"station_id": 3}, fake_walker)
    [route] = result["routes"]
    first = route["legs"][0]
    assert first["type"] == "uncovered"
    assert first["minutes"] is None and first["geometry"] is None and first["time_method"] is None
    assert 4500 < first["distance_m"] < 5500
    assert first["label_en"] == "Not covered by MASAR" and first["label_ar"]
    assert "uncovered_leg" in route["lower_bound_reasons"]
    assert route["eta_is_lower_bound"] is True
    assert route["eta_min"] == route["breakdown"]["masar_min"]  # nothing was added for the uncovered part
    assert first["text_en"].startswith("This part is too far to walk comfortably.") and first["text_ar"]
    # only the nearest station is used when nothing is walkable, so no padded "alternatives"
    assert len(result["routes"]) == 1 and result["message"]["code"] == "only_one_route"


def test_a_start_twenty_km_away_is_outside_coverage(city):
    with pytest.raises(planner.OutsideCoverage) as e:
        planner.plan(city, pt(-20000, 0), {"station_id": 3}, fake_walker)
    assert e.value.end == "from"
    assert 19000 < e.value.meters < 21000
    assert e.value.station["id"] in (1, 4, 7)


def test_destination_outside_coverage_is_reported_for_the_destination(city):
    with pytest.raises(planner.OutsideCoverage) as e:
        planner.plan(city, {"station_id": 1}, pt(60000, 0), fake_walker)
    assert e.value.end == "to"


def test_no_texts_name_a_bus_line_or_a_fare(city):
    results = [planner.plan(city, pt(-1000, -300), pt(7000, 0), fake_walker),
               planner.plan(city, pt(-5000, -300), pt(7000, 0), fake_walker),
               planner.plan(city, {"station_id": 1}, {"station_id": 3}, fake_walker)]
    standard = [config.UNCOVERED_EN, config.UNCOVERED_AR, config.UNCOVERED_LABEL_EN, config.UNCOVERED_LABEL_AR]
    for result in results:
        text = all_text(result)
        for sentence in standard:
            text = text.replace(sentence, "")
        # the only mention of buses is the fixed, generic sentence removed above
        assert not re.search(r"bus|microbus|minibus|fare|EGP|pound|ticket|جنيه|تذكرة|أجرة", text, re.I), text
    assert "Buses, microbuses or taxis" in config.UNCOVERED_EN
    assert not re.search(r"\d", config.UNCOVERED_EN + config.UNCOVERED_AR)  # no line numbers, no prices


def test_uncovered_ends_are_only_used_when_nothing_is_walkable(city):
    # near the stations (400 m): walking legs only, never an uncovered leg
    result = planner.plan(city, pt(-400, 0), pt(6400, 0), fake_walker)
    assert all(l["type"] != "uncovered" for r in result["routes"] for l in r["legs"])


def test_walker_failure_propagates(city):
    def broken(*a):
        raise places.WalkError("timeout")
    with pytest.raises(places.WalkError):
        planner.plan(city, pt(-1000, -300), {"station_id": 3}, broken)


# ------------------------------------------------------------- geocoding service

PHOTON = {"features": [
    {"geometry": {"coordinates": [31.2357, 30.0444]}, "properties": {"name": "Tahrir Square", "city": "Cairo", "countrycode": "EG"}},
    {"geometry": {"coordinates": [2.35, 48.85]}, "properties": {"name": "Paris", "countrycode": "FR"}},
    {"geometry": {"coordinates": [31.24, 30.05]}, "properties": {"street": "Ramses", "housenumber": "5", "countrycode": "EG"}},
    {"geometry": {"coordinates": [31.2357, 30.0444]}, "properties": {"name": "Tahrir Square", "city": "Cairo", "countrycode": "EG"}},
]}


def test_places_are_limited_to_egypt_and_deduplicated():
    found = places.parse_photon(PHOTON)
    assert [p["label"] for p in found] == ["Tahrir Square, Cairo", "5 Ramses"]


def test_paris_gives_no_results():
    assert places.parse_photon({"features": [PHOTON["features"][1]]}) == []
    assert places.parse_photon({"features": []}) == []


def test_search_service_error(monkeypatch):
    places._cache.clear()
    def boom(*a, **k):
        raise urllib.error.URLError("down")
    monkeypatch.setattr(places.urllib.request, "urlopen", boom)
    with pytest.raises(places.GeocoderDown):
        places.search_places("Tahrir")


def test_search_is_cached(monkeypatch):
    places._cache.clear()
    calls = []
    monkeypatch.setattr(places, "_fetch_json", lambda r: calls.append(r) or PHOTON)
    places.search_places("Tahrir")
    places.search_places("tahrir  ")
    assert len(calls) == 1
    assert "bbox=" in calls[0].full_url and "countrycode" not in calls[0].full_url


def test_walk_router_errors(monkeypatch):
    places._cache.clear()
    monkeypatch.delenv("ORS_API_KEY", raising=False)
    with pytest.raises(places.WalkError) as e:
        places.walk_route(30.0, 31.2, 30.01, 31.2)
    assert e.value.kind == "not_configured"
    monkeypatch.setenv("ORS_API_KEY", "test-key")
    def slow(*a, **k):
        raise TimeoutError()
    monkeypatch.setattr(places.urllib.request, "urlopen", slow)
    with pytest.raises(places.WalkError) as e:
        places.walk_route(30.0, 31.2, 30.01, 31.2)
    assert e.value.kind == "timeout"


def test_rate_limit(monkeypatch):
    places._hits.clear()
    monkeypatch.setitem(config.RATE_LIMITS, "plan", (3, 60))
    for _ in range(3):
        places.check_rate("plan", "1.2.3.4")
    with pytest.raises(places.RateLimited):
        places.check_rate("plan", "1.2.3.4")
    places.check_rate("plan", "5.6.7.8")  # another IP is not affected
