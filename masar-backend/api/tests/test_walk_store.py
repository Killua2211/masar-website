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
