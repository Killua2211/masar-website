"""Tests for the ETA and route finding, using a tiny fake network (no database)."""
import pytest

from api import routing


def line(id, headway=None, group=None, name=None):
    return {"id": id, "name_en": name or f"L{id}", "mode": "metro", "headway_min": headway, "line_group": group}


def station(id):
    return {"id": id, "name_en": f"S{id}", "name_ar": None, "lat": 30.0 + id / 100, "lon": 31.2}


def stop(line_id, station_id, seq, minutes, method=None):
    return {"line_id": line_id, "station_id": station_id, "seq": seq, "min_from_prev": minutes,
            "time_method": method}


def test_single_line():
    # S1 --2-- S2 --3-- S3 on one line: 5 minutes, no transfers.
    net = routing.build_network(
        [line(1)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(1, 3, 3, 3)], [])
    [route] = routing.find_routes(net, 1, 3)
    assert route["eta_min"] == 5
    assert route["transfers"] == 0
    assert route["warnings"] == []
    assert [s["id"] for s in route["stations"]] == [1, 2, 3]
    assert len(route["legs"]) == 1
    assert route["legs"][0]["stations"][0]["lat"] == 30.01  # coordinates are returned for the map


def test_one_transfer_costs_walk_plus_half_headway():
    # L1: S1-S2 (4 min). Walk S2 -> S3 (3 min). L2 (headway 10): S3-S4 (6 min).
    net = routing.build_network(
        [line(1, headway=6), line(2, headway=10)],
        [station(i) for i in (1, 2, 3, 4)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 4), stop(2, 3, 1, None), stop(2, 4, 2, 6)],
        [{"from_station": 2, "to_station": 3, "walk_min": 3}])
    route = routing.find_routes(net, 1, 4)[0]
    assert route["transfers"] == 1
    assert route["eta_min"] == 4 + 3 + 10 / 2 + 6  # 18
    assert route["warnings"] == []
    assert [leg["line_id"] for leg in route["legs"]] == [1, 2]
    assert route["legs"][1]["change_from_previous"]["type"] == "transfer"


def test_branch_change_has_no_penalty():
    # Lines 1 and 2 are two branches of "Line A" and share S2.
    # S1-S2 on line 1 (3 min), then S2-S3 on line 2 (4 min). Not a transfer.
    net = routing.build_network(
        [line(1, headway=8, group="Line A"), line(2, headway=8, group="Line A")],
        [station(i) for i in (1, 2, 3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 3), stop(2, 2, 1, None), stop(2, 3, 2, 4)], [])
    route = routing.find_routes(net, 1, 3)[0]
    assert route["transfers"] == 0
    assert route["eta_min"] == 7
    assert route["warnings"] == []
    assert route["legs"][1]["change_from_previous"]["type"] == "branch"


def test_transfer_with_missing_walk_and_headway_warns_and_excludes_them():
    net = routing.build_network(
        [line(1), line(2, headway=None)],
        [station(i) for i in (1, 2, 3, 4)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 4), stop(2, 3, 1, None), stop(2, 4, 2, 6)],
        [{"from_station": 2, "to_station": 3, "walk_min": None}])
    route = routing.find_routes(net, 1, 4)[0]
    assert route["eta_min"] == 10  # 4 + 6, nothing guessed for the transfer
    assert route["transfers"] == 1
    assert len(route["warnings"]) == 2
    assert any("Walking time missing" in w for w in route["warnings"])
    assert any("Headway missing" in w for w in route["warnings"])


def test_missing_travel_time_is_never_zero():
    # The S2 -> S3 segment has no time. It must not be treated as 0 minutes.
    net = routing.build_network(
        [line(1)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(1, 3, 3, None)], [])
    with pytest.raises(routing.MissingTimes) as err:
        routing.find_routes(net, 1, 3)
    assert "S2 -> S3" in err.value.message
    assert err.value.segments == [{"line_id": 1, "from": "S2", "to": "S3"}]


def test_unknown_station_and_no_connection():
    net = routing.build_network([line(1), line(2)], [station(1), station(2), station(3), station(4)],
                                [stop(1, 1, 1, None), stop(1, 2, 2, 1), stop(2, 3, 1, None), stop(2, 4, 2, 1)], [])
    with pytest.raises(routing.UnknownStation):
        routing.find_routes(net, 1, 99)
    with pytest.raises(routing.NoRoute):
        routing.find_routes(net, 1, 4)


def test_fewest_transfers_vs_fastest():
    # Direct line 1: S1 -> S4 takes 20. Faster with a transfer: line 2 + walk, total 9.
    net = routing.build_network(
        [line(1, headway=4), line(2, headway=4)],
        [station(i) for i in (1, 2, 3, 4, 5)],
        [stop(1, 1, 1, None), stop(1, 4, 2, 20),
         stop(2, 1, 1, None), stop(2, 5, 2, 3), stop(2, 2, 3, 2)],
        [{"from_station": 2, "to_station": 4, "walk_min": 2}])
    routes = routing.find_routes(net, 1, 4)
    by_label = {label: r for r in routes for label in r["labels"]}
    assert by_label["fastest"]["transfers"] == 1
    assert by_label["fastest"]["eta_min"] < by_label["fewest_transfers"]["eta_min"]
    assert by_label["fewest_transfers"]["transfers"] == 0


def test_estimate_segments_add_a_warning_and_leg_method():
    net = routing.build_network(
        [line(1)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2, "estimate"), stop(1, 3, 3, 3, "estimate")], [])
    route = routing.find_routes(net, 1, 3)[0]
    assert route["eta_min"] == 5
    assert routing.ESTIMATE_WARNING in route["warnings"]
    assert route["warnings"].count(routing.ESTIMATE_WARNING) == 1
    assert route["legs"][0]["time_method"] == "estimate"


def test_no_estimate_warning_for_measured_times():
    net = routing.build_network(
        [line(1)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2, "measured"), stop(1, 3, 3, 3, "timetable")], [])
    route = routing.find_routes(net, 1, 3)[0]
    assert routing.ESTIMATE_WARNING not in route["warnings"]
    assert route["legs"][0]["time_method"] == "mixed"  # measured + timetable


def test_one_estimate_on_a_transfer_route_triggers_the_warning():
    # The estimate is only on line 2; the route still counts as estimated.
    net = routing.build_network(
        [line(1, headway=6), line(2, headway=10)],
        [station(i) for i in (1, 2, 3, 4)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 4, "measured"), stop(2, 3, 1, None), stop(2, 4, 2, 6, "estimate")],
        [{"from_station": 2, "to_station": 3, "walk_min": 3}])
    route = routing.find_routes(net, 1, 4)[0]
    assert routing.ESTIMATE_WARNING in route["warnings"]
    assert [leg["time_method"] for leg in route["legs"]] == ["measured", "estimate"]


def with_status(row, status):
    return {**row, "status": status}


def test_station_that_is_not_open_breaks_the_chain():
    # S1 -2- S2 -2- S3 -2- S4, but S2 is unverified: S1 and S3 must NOT be joined.
    stations = [with_status(station(i), "unverified" if i == 2 else "open") for i in (1, 2, 3, 4)]
    net = routing.build_network(
        [with_status(line(1), "open")], stations,
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(1, 3, 3, 2), stop(1, 4, 4, 2)], [])
    with pytest.raises(routing.NotVerified) as err:
        routing.find_routes(net, 1, 3)
    assert err.value.stations == ["S2"]
    assert "aren't verified yet" in err.value.message
    with pytest.raises(routing.NotVerified):
        routing.find_routes(net, 1, 4)
    [route] = routing.find_routes(net, 3, 4)  # the open side of the break still works
    assert route["eta_min"] == 2
    with pytest.raises(routing.UnknownStation):
        routing.find_routes(net, 1, 2)  # the unverified station itself is not routable


def test_planned_station_and_not_open_line_are_ignored():
    stations = [with_status(station(i), "planned" if i == 2 else "open") for i in (1, 2, 3)]
    net = routing.build_network(
        [with_status(line(1), "open"), with_status(line(2), "planned")], stations,
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(1, 3, 3, 2), stop(2, 1, 1, None), stop(2, 3, 2, 1)], [])
    with pytest.raises(routing.NotVerified):  # S2 is planned, and line 2 (which would skip it) is not open
        routing.find_routes(net, 1, 3)


def test_stations_that_are_truly_not_linked_still_say_no_connection():
    net = routing.build_network(
        [with_status(line(1), "open"), with_status(line(2), "open")],
        [with_status(station(i), "open") for i in (1, 2, 3, 4)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(2, 3, 1, None), stop(2, 4, 2, 2)], [])
    with pytest.raises(routing.NoRoute):
        routing.find_routes(net, 1, 4)


def test_routes_that_only_differ_in_the_line_used_on_a_shared_stretch_are_one_route():
    # S1 (line 1) -> transfer -> S2, which is on lines 2 and 3 (same group, they share S2 -> S3).
    net = routing.build_network(
        [line(1), line(2, group="G"), line(3, group="G")],
        [station(i) for i in (1, 2, 3)],
        [stop(1, 1, 1, None),
         stop(2, 2, 1, None), stop(2, 3, 2, 2),
         stop(3, 2, 1, None), stop(3, 3, 2, 2)],
        [{"from_station": 1, "to_station": 2, "walk_min": 1}])
    routes = routing.find_routes(net, 1, 3)
    assert len(routes) == 1  # via line 2 or line 3 is the same journey


def test_estimated_walk_time_adds_a_warning_and_counts():
    net = routing.build_network(
        [line(1), line(2)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(2, 2, 1, None), stop(2, 3, 2, 2)],
        [{"from_station": 2, "to_station": 2, "walk_min": 3.5, "time_method": "estimate"}])
    [route] = routing.find_routes(net, 1, 3)
    assert route["eta_min"] == 7.5  # 2 ride + 3.5 walk + 2 ride (no headway, so no waiting)
    assert "Walking times between stations are estimates." in route["warnings"]


def _two_line_net(walk, headway):
    return routing.build_network(
        [line(1), line(2, headway=headway)], [station(1), station(2), station(3)],
        [stop(1, 1, 1, None), stop(1, 2, 2, 2), stop(2, 2, 1, None), stop(2, 3, 2, 2)],
        [{"from_station": 2, "to_station": 2, "walk_min": walk}])


def test_eta_is_a_lower_bound_when_a_wait_or_walk_is_missing():
    [route] = routing.find_routes(_two_line_net(walk=1, headway=None), 1, 3)  # waiting time missing
    assert route["eta_is_lower_bound"] is True
    [route] = routing.find_routes(_two_line_net(walk=None, headway=6), 1, 3)  # walking time missing
    assert route["eta_is_lower_bound"] is True


def test_eta_is_not_a_lower_bound_when_everything_is_known_or_there_is_no_transfer():
    [route] = routing.find_routes(_two_line_net(walk=1, headway=6), 1, 3)
    assert route["eta_is_lower_bound"] is False
    assert route["eta_min"] == 8.0  # 2 + 1 walk + 3 wait + 2
    net = routing.build_network([line(1)], [station(1), station(2)], [stop(1, 1, 1, None), stop(1, 2, 2, 2)], [])
    [route] = routing.find_routes(net, 1, 2)
    assert route["eta_is_lower_bound"] is False


def test_ranking_is_not_firm_when_close_and_a_wait_is_missing():
    close = [{"eta_min": 10.0, "eta_is_lower_bound": True}, {"eta_min": 10.4, "eta_is_lower_bound": False}]
    assert routing.ranking_is_firm(close) is False
    far = [{"eta_min": 10.0, "eta_is_lower_bound": True}, {"eta_min": 12.0, "eta_is_lower_bound": False}]
    assert routing.ranking_is_firm(far) is True
    known = [{"eta_min": 10.0, "eta_is_lower_bound": False}, {"eta_min": 10.4, "eta_is_lower_bound": False}]
    assert routing.ranking_is_firm(known) is True
    assert routing.ranking_is_firm(close[:1]) is True
