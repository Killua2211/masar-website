"""The shared walking cache table is optional: plans work when it does not exist yet, when it is empty, and when full."""
import pytest

from api import config, places, plan as planner
from api.tests.test_plan import city, pt  # noqa: F401

RESULT = {"distance_m": 400, "minutes": 5.0, "geometry": [[31.2, 30.0], [31.201, 30.001]]}


class Store:
    def __init__(self, rows=None, fail=None):
        self.rows, self.fail, self.gets, self.puts = rows or {}, fail, 0, 0

    def get(self, *key):
        self.gets += 1
        if self.fail:
            raise self.fail
        return self.rows.get(tuple(round(x, 4) for x in key))

    def put(self, *args):
        self.puts += 1
        if self.fail:
            raise self.fail
        self.rows[tuple(round(x, 4) for x in args[:4])] = args[4]


@pytest.fixture(autouse=True)
def router(monkeypatch):
    places._cache.clear()
    monkeypatch.setenv("ORS_API_KEY", "test-key-not-real")
    calls = []

    def fake_fetch(request):
        calls.append(1)
        return {"features": [{"properties": {"summary": {"distance": 400, "duration": 300}},
                              "geometry": {"coordinates": RESULT["geometry"]}}]}
    monkeypatch.setattr(places, "_fetch_json", fake_fetch)
    monkeypatch.setattr(places, "_store_off_until", 0.0)
    yield calls
    monkeypatch.setattr(places, "walk_store", None)
    places._cache.clear()


def test_a_missing_table_does_not_stop_a_walk(monkeypatch, router):
    missing = Store(fail=RuntimeError('relation "walk_cache" does not exist'))
    monkeypatch.setattr(places, "walk_store", missing)
    assert places.walk_route(30.0, 31.2, 30.001, 31.201, cache=True)["distance_m"] == 400
    assert places.walk_route(30.0, 31.2, 30.002, 31.202, cache=True)["distance_m"] == 400
    assert router
    assert missing.gets == 1, "after the first error the table is skipped, not asked again for every walk"


def test_a_trip_still_plans_when_the_table_is_missing(monkeypatch, city, router):  # noqa: F811
    monkeypatch.setattr(places, "walk_store", Store(fail=RuntimeError("no table")))
    result = planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)
    assert result["routes"] and result["routes"][0]["legs"][0]["type"] == "walk"


def test_an_empty_table_is_asked_then_filled_for_a_station_to_station_walk(monkeypatch, router):
    store = Store()
    monkeypatch.setattr(places, "walk_store", store)
    places.walk_route(30.0, 31.2, 30.001, 31.201, cache=True)
    assert store.gets == 1 and store.puts == 1 and len(store.rows) == 1
    places._cache.clear()
    assert places.walk_route(30.0, 31.2, 30.001, 31.201, cache=True)["distance_m"] == 400
    assert len(router) == 1, "the second walk came from the table"


def test_a_trip_from_an_arbitrary_coordinate_writes_no_row_and_keeps_nothing(monkeypatch, city, router):  # noqa: F811
    store = Store()
    monkeypatch.setattr(places, "walk_store", store)
    places._cache.clear()
    result = planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)       # from a typed place or GPS point
    assert result["routes"][0]["legs"][0]["type"] == "walk"
    assert router, "the router was used for the walk"
    assert store.puts == 0 and store.gets == 0 and store.rows == {}, "the table was touched"
    assert places._cache == {}, "the memory cache kept the point"
    # and the same for the other end of the trip
    planner.plan(city, {"station_id": 1}, pt(6000, -300), places.walk_route)
    assert store.puts == 0 and store.rows == {} and places._cache == {}


def test_planner_marks_only_station_to_station_walks_as_cacheable():
    seen = []
    def walker(*a, cache=False):
        seen.append(cache)
        return {"distance_m": 10, "minutes": 1.0, "geometry": []}
    station = {"id": 1, "lat": 30.0, "lon": 31.0}
    other = {"id": 2, "lat": 30.001, "lon": 31.0}
    point = {"lat": 30.0005, "lon": 31.0, "label": "typed"}
    planner._walk(walker, (station, other), 100)
    planner._walk(walker, (point, station), 100)
    planner._walk(walker, (station, point), 100)
    assert seen == [True, False, False]


def test_a_stored_walk_is_used_without_the_router(monkeypatch, router):
    store = Store({(30.0, 31.2, 30.001, 31.201): RESULT})
    monkeypatch.setattr(places, "walk_store", store)
    assert places.walk_route(30.0, 31.2, 30.001, 31.201, cache=True) == RESULT
    assert not router
    # without cache=True the table is not even asked
    store.gets = 0
    places.walk_route(30.0, 31.2, 30.001, 31.201)
    assert store.gets == 0 and router


def test_no_store_at_all_still_works(monkeypatch, city, router):  # noqa: F811
    monkeypatch.setattr(places, "walk_store", None)
    assert planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)["routes"]


def test_the_forced_fallback_flag_acts_like_a_busy_router(monkeypatch, city, router):  # noqa: F811
    monkeypatch.setenv("MASAR_FORCE_WALK_FALLBACK", "1")
    result = planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)
    leg = result["routes"][0]["legs"][0]
    assert leg["estimated_from_distance"] is True and leg["time_method"] == "estimate"
    assert config.WALK_FALLBACK_WARNING in result["routes"][0]["warnings"]
    assert not router, "the router was not called"


@pytest.mark.parametrize("code", [401, 403, 429])
def test_a_refused_key_or_busy_router_is_asked_once_and_never_retried(monkeypatch, code):
    import urllib.error
    asked = []

    def refuse(request):
        asked.append(1)
        raise urllib.error.HTTPError("https://router", code, "refused", {}, None)
    monkeypatch.setattr(places, "_fetch_json", refuse)
    with pytest.raises(places.WalkError) as e:
        places.walk_route(30.0, 31.2, 30.01, 31.2)
    assert e.value.kind == "unavailable" and e.value.status == code
    assert len(asked) == 1, "the refused request was retried"


@pytest.mark.parametrize("code", [401, 403, 429])
def test_a_trip_with_a_walking_leg_still_answers_200_when_the_key_is_refused(monkeypatch, city, router, code):  # noqa: F811
    """Through the HTTP endpoint, with the test flag (the live router is never called)."""
    import json
    from api import main
    from api.tests.test_security import call
    monkeypatch.setenv("MASAR_FORCE_WALK_FALLBACK", str(code))
    monkeypatch.setattr(main, "get_network", lambda: city)
    body = json.dumps({"from_lat": city.stations[1]["lat"] - 0.002, "from_lon": city.stations[1]["lon"], "to_station": 3}).encode()
    status, _, text = call("/plan", method="POST", body=body, headers={"content-type": "application/json"})
    result = json.loads(text)
    assert status == 200 and result["status"] == "ok"
    leg = result["routes"][0]["legs"][0]
    assert leg["type"] == "walk" and leg["estimated_from_distance"] is True and leg["time_method"] == "estimate"
    assert config.WALK_FALLBACK_WARNING in result["routes"][0]["warnings"]
    assert not router, "the router was called"
    assert "forced for testing" not in text and "upstream" not in text


@pytest.mark.parametrize("code", [401, 403])
def test_after_one_refusal_the_router_is_skipped_for_the_rest_of_the_trip(monkeypatch, city, caplog, code):  # noqa: F811
    asked = []

    def refuse(request):
        import urllib.error
        asked.append(1)
        raise urllib.error.HTTPError("https://router", code, "refused", {}, None)
    monkeypatch.setattr(places, "_fetch_json", refuse)
    monkeypatch.setenv("ORS_API_KEY", "test-key-not-real")
    with caplog.at_level("WARNING", logger="masar.plan"):
        result = planner.plan(city, pt(0, 0), pt(6000, 0), places.walk_route)  # walking at both ends, several stations
    walk_legs = [l for r in result["routes"] for l in r["legs"] if l["type"] == "walk"]
    assert len(walk_legs) >= 2 and all(l["estimated_from_distance"] for l in walk_legs)
    assert len(asked) == 1, "the router was asked again after it refused the key"
    notes = [r.getMessage() for r in caplog.records if r.name == "masar.plan"]
    assert notes == [f"walking router answered {code}; not asking it again for the rest of this trip"]
    assert "test-key" not in notes[0]


def test_the_next_trip_asks_the_router_again(monkeypatch, city, router):  # noqa: F811
    import urllib.error
    state = {"refuse": True}
    original = places._fetch_json

    def maybe(request):
        if state["refuse"]:
            raise urllib.error.HTTPError("https://router", 403, "refused", {}, None)
        return original(request)
    monkeypatch.setattr(places, "_fetch_json", maybe)
    first = planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)
    assert first["routes"][0]["legs"][0]["estimated_from_distance"] is True
    state["refuse"] = False
    places._cache.clear()
    second = planner.plan(city, pt(0, 0), {"station_id": 3}, places.walk_route)
    assert second["routes"][0]["legs"][0]["estimated_from_distance"] is False
