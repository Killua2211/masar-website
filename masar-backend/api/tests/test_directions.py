"""Which way a train is going: the last station of the line in the direction of travel, from the stored station order.
Uses the real data/ CSV files, so every line and both directions are checked as shipped."""
import csv
from pathlib import Path

import pytest

from api import routing

DATA = Path(__file__).resolve().parents[2] / "data"


def rows(name):
    with open(DATA / name, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(v, kind=float):
    return kind(v) if v not in (None, "") else None


@pytest.fixture(scope="module")
def net():
    lines = [{"id": int(r["id"]), "name_en": r["name_en"], "name_ar": r["name_ar"], "mode": r["mode"],
              "headway_min": num(r["headway_min"]), "line_group": r["line_group"] or None} for r in rows("lines.csv")]
    stations = [{"id": int(r["id"]), "name_en": r["name_en"], "name_ar": r["name_ar"], "lat": float(r["lat"]), "lon": float(r["lon"])}
                for r in rows("stations.csv")]
    stops = [{"line_id": int(r["line_id"]), "station_id": int(r["station_id"]), "seq": int(r["seq"]),
              "min_from_prev": num(r["min_from_prev"]), "time_method": r["time_method"] or None} for r in rows("line_stations.csv")]
    transfers = [{"from_station": int(r["from_station"]), "to_station": int(r["to_station"]),
                  "walk_min": num(r["walk_min"]), "time_method": (r.get("time_method") or None)} for r in rows("transfers.csv")]
    return routing.build_network(lines, stations, stops, transfers)


def name(net, ids):
    return [net.all_stations[i]["name_en"] for i in ids]


def toward(net, line_id, ids):
    return [s["name_en"] for s in routing.leg_toward(net, line_id, ids)]


# (line id, first station, last station) as stored. Both directions of every line.
LINES = [(1, "Helwan", "New El-Marg"), (2, "Al-Mounib", "Shobra Al-Kheima"),
         (3, "Adly Mansour", "Rod El Farag Axis"), (4, "Adly Mansour", "Cairo University"),
         (5, "Cairo Stadium", "Justice City"), (6, "Arts and Culture City", "Adly Mansour"),
         (7, "Adly Mansour", "New Obour (Al-Maarefa)")]


@pytest.mark.parametrize("line_id,first,last", LINES)
def test_every_line_in_both_directions_points_at_its_last_station(net, line_id, first, last):
    order = net.order[line_id]
    assert name(net, [order[0], order[-1]]) == [first, last]
    assert routing.leg_direction(net, line_id, order) == "forward"
    assert routing.leg_direction(net, line_id, order[::-1]) == "backward"
    assert toward(net, line_id, order) == [last]
    assert toward(net, line_id, order[::-1]) == [first]
    # a short ride in the middle points the same way
    mid = order[2:6]
    if line_id in (3, 4):  # the shared stretch of Line 3 is its own test below
        return
    assert toward(net, line_id, mid) == [last] and toward(net, line_id, mid[::-1]) == [first]


def test_line_3_beyond_kit_kat_uses_the_terminus_of_the_branch_the_trip_is_on(net):
    kit = net.order[3][22]
    assert net.all_stations[kit]["name_en"] == "Kit-kat"
    rod = net.order[3][22:]            # Kit Kat -> Rod El Farag Axis
    cairo = net.order[4][22:]          # Kit Kat -> Cairo University
    assert toward(net, 3, rod) == ["Rod El Farag Axis"]
    assert toward(net, 4, cairo) == ["Cairo University"]
    # the other way, both go back to the start of the line
    assert toward(net, 3, rod[::-1]) == ["Adly Mansour"]
    assert toward(net, 4, cairo[::-1]) == ["Adly Mansour"]
    # a ride that starts before Kit Kat and ends past it is also on one branch only
    assert toward(net, 3, net.order[3][15:27]) == ["Rod El Farag Axis"]
    assert toward(net, 4, net.order[4][15:26]) == ["Cairo University"]


def test_line_3_on_the_shared_stretch_is_served_by_both_branches(net):
    trunk = net.order[3][:23]          # Adly Mansour -> Kit Kat, shared by both rows
    assert trunk == net.order[4][:23]
    assert toward(net, 3, trunk) == ["Rod El Farag Axis", "Cairo University"]
    assert toward(net, 4, trunk) == ["Rod El Farag Axis", "Cairo University"]  # whichever row the router picked
    assert toward(net, 3, trunk[::-1]) == ["Adly Mansour"] and toward(net, 4, trunk[::-1]) == ["Adly Mansour"]


def test_short_names_a_rider_says(net):
    assert routing._short_name(net.lines[4]) == ("Line 3", "الخط الثالث")
    assert routing._short_name(net.lines[1]) == ("Line 1", "الخط الأول")
    assert routing._short_name(net.lines[5])[0] == "East Nile Monorail"
    assert routing._short_name(net.lines[7])[0] == "LRT"


def station_by_name(net, en):
    return next(i for i, s in net.all_stations.items() if s["name_en"] == en)


def test_a_planned_trip_carries_direction_and_toward_on_every_ride_leg(net):
    # Cairo University -> Rod El Farag Axis: back to Kit Kat on the Cairo University branch (toward Adly Mansour),
    # then out on the Rod El Farag branch (toward Rod El Farag Axis). A real change of train at Kit Kat.
    cairo, rod = net.order[4][-1], net.order[3][-1]
    route = routing.find_routes(net, cairo, rod)[0]
    rides = [l for l in route["legs"]]
    assert [(l["line_short_en"], l["direction"], [t["name_en"] for t in l["toward"]]) for l in rides] == [
        ("Line 3", "backward", ["Adly Mansour"]), ("Line 3", "forward", ["Rod El Farag Axis"])]


def test_the_monorail_and_a_line_1_trip_in_both_directions(net):
    for a, b, want in ((net.order[5][0], net.order[5][-1], "Justice City"), (net.order[5][-1], net.order[5][0], "Cairo Stadium"),
                       (net.order[1][3], net.order[1][-3], "New El-Marg"), (net.order[1][-3], net.order[1][3], "Helwan")):
        leg = routing.find_routes(net, a, b)[0]["legs"][0]
        assert [t["name_en"] for t in leg["toward"]] == [want]
