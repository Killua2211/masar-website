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


def test_boarding_a_farther_station_on_the_same_ride_is_not_an_alternative():
    # One line S1 (far) - S2 (near) - S3. Walking to S1 and riding through S2 is dominated by walking to S2.
    stations = [st(1, -800), st(2, 0), st(3, 6000)]
    stops = [stop(1, 1, 1), stop(1, 2, 2, 3), stop(1, 3, 3, 10)]
    net = routing.build_network([line(1)], stations, stops, [])
    result = planner.plan(net, pt(0), {"station_id": 3}, fake_walker)
    assert [r["stations"][0]["id"] for r in result["routes"]] == [2]


def test_changing_lines_at_the_first_station_is_not_an_alternative():
    # Two stations 300 m apart, joined by a transfer. Line 1 stops at X1 only; line 2 runs from X2 to the destination.
    stations = [st(1, 0), st(2, 300), st(3, 6000)]
    stops = [stop(1, 1, 1), stop(2, 2, 1), stop(2, 3, 2, 10)]
    net = routing.build_network([line(1), line(2)], stations, stops, [{"from_station": 1, "to_station": 2, "walk_min": 4}])
    result = planner.plan(net, pt(-100), {"station_id": 3}, fake_walker)
    assert len(result["routes"]) == 1
    assert [l["type"] for l in result["routes"][0]["legs"]] == ["walk", "metro"]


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
    assert first["text_en"] == config.UNCOVERED_LONG_EN and first["text_ar"] == config.UNCOVERED_LONG_AR
    assert first["walk_estimate_min"] is None
    # only the nearest station is used when nothing is walkable, so no padded "alternatives"
    assert len(result["routes"]) == 1 and result["message"]["code"] == "only_one_route"


def test_a_start_two_km_away_shows_the_walking_time_and_the_short_ride_suggestion(city):
    result = planner.plan(city, pt(-2000, -300), {"station_id": 3}, fake_walker)
    [route] = result["routes"]
    first = route["legs"][0]
    assert first["type"] == "uncovered"
    assert first["walk_estimate_min"] and first["time_method"] == "estimate"
    assert first["minutes"] is None and first["geometry"] is None
    n = round(first["walk_estimate_min"])
    assert first["text_en"] == f"Walking this takes about {n} min. A short bus, microbus or taxi ride also works."
    assert str(n) in first["text_ar"] and "باص" in first["text_ar"] and "ميكروباص" in first["text_ar"] and "تاكسي" in first["text_ar"]
    # still uncovered for the total: not added, and the total stays a lower bound
    assert route["eta_is_lower_bound"] is True and "uncovered_leg" in route["lower_bound_reasons"]
    assert route["eta_min"] == route["breakdown"]["masar_min"] and route["breakdown"]["walk_min"] == 0


def counting(walker):
    calls = []
    def wrapped(*a):
        calls.append(a)
        return walker(*a)
    wrapped.calls = calls
    return wrapped


def test_over_3_km_straight_line_does_not_call_the_router(city):
    walker = counting(fake_walker)
    leg = planner.plan(city, pt(-3100, -300), {"station_id": 3}, walker)["routes"][0]["legs"][0]
    assert walker.calls == [] and leg["type"] == "uncovered" and leg["walk_estimate_min"] is None
    assert leg["text_en"] == config.UNCOVERED_LONG_EN


def test_3_km_or_less_straight_line_asks_the_router(city):
    walker = counting(fake_walker)
    planner.plan(city, pt(-2000, -300), {"station_id": 3}, walker)
    assert len(walker.calls) == 1


def test_a_long_walking_route_gets_the_bus_text_even_if_the_straight_line_is_short(city):
    # The Maadi case: 1.96 km straight line, but the router says the walk is 7,154 m (86 min).
    def long_walk(lat1, lon1, lat2, lon2):
        return {"distance_m": 7154, "minutes": 85.9, "geometry": [[lon1, lat1], [lon2, lat2]]}
    result = planner.plan(city, pt(-1955, -300), {"station_id": 3}, long_walk)
    leg = result["routes"][0]["legs"][0]
    assert leg["type"] == "uncovered" and leg["walk_estimate_min"] is None and leg["time_method"] is None
    assert leg["text_en"] == config.UNCOVERED_LONG_EN and leg["text_ar"] == config.UNCOVERED_LONG_AR
    assert "86 min" not in all_text(result) and "86 دقيقة" not in all_text(result) and "85.9" not in all_text(result)


def test_router_distance_decides_between_walk_and_short_uncovered(city):
    def fixed(meters):
        return lambda lat1, lon1, lat2, lon2: {"distance_m": meters, "minutes": meters / 80, "geometry": []}
    leg = lambda m: planner.plan(city, pt(-1000, -300), {"station_id": 3}, fixed(m))["routes"][0]["legs"][0]
    assert leg(1400)["type"] == "walk"
    short = leg(2200)
    assert short["type"] == "uncovered" and short["walk_estimate_min"] == pytest.approx(27.5) and "28 min" in short["text_en"]
    assert leg(3100)["walk_estimate_min"] is None


@pytest.mark.parametrize("error", [places.WalkError("unavailable", 429, "Rate limit exceeded"),
                                   places.WalkError("unavailable", 401, "Unauthorized"),
                                   places.WalkError("unavailable", 403, "Access disallowed"),
                                   places.WalkError("unavailable", 503, None), places.WalkError("timeout")])
def test_a_busy_router_falls_back_to_a_distance_estimate(city, error):
    def busy(*a):
        raise error
    result = planner.plan(city, pt(-1000, -300), {"station_id": 3}, busy)  # still returns
    route = result["routes"][0]
    leg = route["legs"][0]
    straight = leg["straight_line_m"]
    assert leg["type"] == "walk" and leg["time_method"] == "estimate" and leg["estimated_from_distance"] is True
    assert leg["minutes"] == pytest.approx(straight * 1.3 / 80 + 1, abs=0.15)
    assert config.WALK_FALLBACK_WARNING in route["warnings"]
    assert config.WALK_FALLBACK_WARNING == "Walking times were estimated from distance because the walking-route service was busy."


def test_other_walking_errors_still_stop_the_trip(city):
    for kind in ("not_configured", "no_route"):
        def broken(*a, kind=kind):
            raise places.WalkError(kind)
        with pytest.raises(places.WalkError):
            planner.plan(city, pt(-1000, -300), {"station_id": 3}, broken)


def test_at_most_two_stations_per_end_so_at_most_four_router_requests(city):
    walker = counting(fake_walker)
    planner.plan(city, pt(0, 0), pt(6000, 0), walker)
    assert len(walker.calls) <= 2 * config.STATIONS_PER_END == 4


def test_a_start_outside_egypt_is_outside_coverage(city):
    with pytest.raises(planner.OutsideCoverage) as e:
        planner.plan(city, pt(-1_500_000, 0), {"station_id": 3}, fake_walker)
    assert e.value.end == "from"
    assert 1_490_000 < e.value.meters < 1_510_000
    assert e.value.station["id"] in (1, 4, 7)


def test_destination_outside_coverage_is_reported_for_the_destination(city):
    with pytest.raises(planner.OutsideCoverage) as e:
        planner.plan(city, {"station_id": 1}, pt(1_500_000, 0), fake_walker)
    assert e.value.end == "to"


def test_a_start_twenty_km_away_still_gets_a_route(city):
    result = planner.plan(city, pt(-20000, 0), {"station_id": 9}, fake_walker)
    leg = result["routes"][0]["legs"][0]
    assert leg["type"] == "uncovered" and leg["text_en"] == config.UNCOVERED_LONG_EN


@pytest.mark.parametrize("north_m, kind", [(-400, "walk"), (-8000, "uncovered")])
def test_the_station_next_to_you_is_one_leg_with_no_ride(city, north_m, kind):
    result = planner.plan(city, pt(north_m, 0), {"station_id": 7}, fake_walker)
    route = result["routes"][0]
    assert result["status"] == "ok" and [l["type"] for l in route["legs"]] == [kind]
    assert [s["id"] for s in route["stations"]] == [7] and route["transfers"] == 0
    back = planner.plan(city, {"station_id": 7}, pt(north_m, 0), fake_walker)
    assert [l["role"] for l in back["routes"][0]["legs"]] == ["egress"]


def test_from_another_city_the_route_goes_through_the_railway_station_gateway(city):
    city.stations[3]["name_en"] = config.GATEWAY_STATION_NAME  # not the station nearest in a straight line
    far = pt(-300_000, 0)
    there = planner.plan(city, far, {"station_id": 1}, fake_walker)["routes"][0]
    assert there["stations"][0]["id"] == 3 and there["legs"][0]["text_en"] == config.LONG_DISTANCE_TO_EN
    back = planner.plan(city, {"station_id": 1}, far, fake_walker)["routes"][0]
    assert back["stations"][-1]["id"] == 3 and back["legs"][-1]["text_ar"] == config.LONG_DISTANCE_FROM_AR
    assert planner.plan(city, far, pt(-320_000, 0), fake_walker)["status"] == "direct"


def test_two_places_near_each_other_and_far_from_every_station_are_not_sent_through_the_network(city):
    result = planner.plan(city, pt(0, 20_000), pt(4000, 20_000), fake_walker)
    assert result["status"] == "direct" and 3900 < result["distance_m"] < 4100


def test_no_texts_name_a_bus_line_or_a_fare(city):
    results = [planner.plan(city, pt(-1000, -300), pt(7000, 0), fake_walker),   # walkable
               planner.plan(city, pt(-2000, -300), pt(7000, 0), fake_walker),   # short uncovered (walking time shown)
               planner.plan(city, pt(-5000, -300), pt(7000, 0), fake_walker),   # long uncovered
               planner.plan(city, {"station_id": 1}, {"station_id": 3}, fake_walker)]
    for result in results:
        text = all_text(result)
        for leg in (l for r in result["routes"] for l in r["legs"] if l["type"] == "uncovered"):
            text = text.replace(leg["text_en"], "").replace(leg["text_ar"], "")  # the fixed, generic sentences
        assert not re.search(r"bus|microbus|minibus|taxi|fare|EGP|pound|ticket|جنيه|تذكرة|أجرة|باص|تاكسي", text, re.I), text
    # the fixed sentences themselves: general words only, and the one number is the walking time
    for sentence in (config.UNCOVERED_SHORT_EN, config.UNCOVERED_SHORT_AR, config.UNCOVERED_LONG_EN, config.UNCOVERED_LONG_AR):
        assert not re.search(r"\d|line|خط|EGP|pound|جنيه", sentence.replace("{n}", ""), re.I)
        assert sentence.count("{n}") <= 1
    assert "bus, microbus or taxi" in config.UNCOVERED_LONG_EN and "bus, microbus or taxi" in config.UNCOVERED_SHORT_EN


def test_uncovered_ends_are_only_used_when_nothing_is_walkable(city):
    # near the stations (400 m): walking legs only, never an uncovered leg
    result = planner.plan(city, pt(-400, 0), pt(6400, 0), fake_walker)
    assert all(l["type"] != "uncovered" for r in result["routes"] for l in r["legs"])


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
    first = len(calls)  # one search, plus one without the Cairo bias when it names no district
    places.search_places("tahrir  ")
    assert len(calls) == first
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


def test_the_fastest_route_is_kept_even_with_more_transfers():
    # Fast but with 2 transfers (10 min) against a direct slower line (14 min): the direct one is "fewest transfers",
    # the fast one must still be returned and labelled "fastest".
    stations = [st(1, 0), st(2, 1000), st(3, 2000), st(4, 3000), st(5, 4000)]
    stops = [stop(1, 1, 1), stop(1, 2, 2, 3),                 # line 1: 1-2
             stop(2, 2, 1), stop(2, 3, 2, 2),                 # line 2: 2-3
             stop(3, 3, 1), stop(3, 5, 2, 3),                 # line 3: 3-5 (5 is the destination)
             stop(4, 1, 1), stop(4, 5, 2, 14)]                # line 4: direct 1-5
    transfers = [{"from_station": 2, "to_station": 2, "walk_min": 1}, {"from_station": 3, "to_station": 3, "walk_min": 1}]
    net = routing.build_network([line(i) for i in (1, 2, 3, 4)], [st(1, 0), st(2, 1000), st(3, 2000), st(5, 4000)], stops, transfers)
    result = planner.plan(net, {"station_id": 1}, {"station_id": 5}, fake_walker)
    labels = sum((r["labels"] for r in result["routes"]), [])
    assert "fastest" in labels and "fewest_transfers" in labels
    assert result["routes"][0]["labels"][0] == "fastest"


def test_walk_error_carries_the_status_but_never_the_key(monkeypatch):
    import io
    places._cache.clear()
    monkeypatch.setenv("ORS_API_KEY", "secret-key-123")
    body = io.BytesIO(b'{"error": {"code": 2003, "message": "Access to this API has been disallowed (secret-key-123)"}}')
    def forbidden(*a, **k):
        raise urllib.error.HTTPError("https://x", 403, "Forbidden", {}, body)
    monkeypatch.setattr(places.urllib.request, "urlopen", forbidden)
    with pytest.raises(places.WalkError) as e:
        places.walk_route(30.0, 31.2, 30.01, 31.2)
    assert e.value.kind == "unavailable" and e.value.status == 403
    assert "secret-key-123" not in (e.value.message or "") and "[key]" in e.value.message
