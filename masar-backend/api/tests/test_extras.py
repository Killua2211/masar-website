"""Buses and trains from the GTFS files in data/gtfs. These read the real files: no database, no internet."""
import datetime

from api import extras

DAY = datetime.date(2026, 12, 26)  # a Saturday inside both feeds' calendars
LUXOR, ASWAN = (25.6872, 32.6396), (24.0889, 32.8998)
ZAYED, MALL = (30.0444, 30.9786), (30.0068, 30.9736)


def test_two_places_without_a_metro_get_a_microbus():
    best = extras.options(ZAYED, MALL, DAY, 9 * 60)["bus"][0]
    assert best["legs"] and best["total_min"] < extras.walk_min(extras.distance_m(ZAYED, MALL))
    for leg in best["legs"]:
        assert leg["board_en"] and leg["alight_ar"] and leg["every_min"] >= 1
    assert best["walk_to_m"] <= extras.BUS_WALK_M and best["walk_from_m"] <= extras.BUS_WALK_M


def test_bus_options_are_not_repeated():
    found = extras.options(ZAYED, MALL, DAY, 9 * 60)["bus"]
    keys = [tuple((l["number_en"], l["board_en"], l["alight_en"]) for l in o["legs"]) for o in found]
    assert len(keys) == len(set(keys))


def test_cities_get_trains_in_departure_order_after_the_time_asked():
    trains = extras.options(LUXOR, ASWAN, DAY, 9 * 60)["train"]
    times = [t["legs"][0]["depart"]["time"] for t in trains]
    assert len(trains) == 3 and times == sorted(times) and times[0] > "09:00"
    assert trains[0]["legs"][0]["board_en"] == "Luxor" and trains[0]["legs"][-1]["alight_en"] == "Aswan"
    assert not extras.options(LUXOR, ASWAN, DAY, 9 * 60)["bus"]  # no bus data there: nothing is made up


def test_a_short_trip_is_not_sent_by_national_rail():
    assert extras.options(ZAYED, MALL, DAY, 9 * 60)["train"] == []


def test_nothing_runs_outside_the_feed_calendar():
    result = extras.options(LUXOR, ASWAN, datetime.date(2035, 1, 1), 600)
    assert result == {"bus": [], "bus_later": False, "train": []}


def test_a_late_train_arriving_after_midnight_says_it_is_the_next_day():
    trains = extras.options(ASWAN, (30.0626, 31.2497), DAY, 20 * 60)["train"]
    assert trains and trains[0]["legs"][-1]["arrive"]["day"] >= 1


def test_at_an_hour_with_no_buses_it_says_they_run_later():
    night = extras.options(ZAYED, MALL, DAY, 3 * 60)
    assert night["bus"] == [] and night["bus_later"] is True
    assert extras.options(ZAYED, MALL, DAY, 9 * 60)["bus_later"] is False


def test_the_closed_abu_qir_branch_is_not_offered():
    abu_qir, misr = (31.2766, 30.0940), (31.1934, 29.9068)
    for train in extras.options(abu_qir, misr, DAY, 9 * 60)["train"]:
        assert "Qeer" not in train["legs"][0]["board_en"] and "Mamora" not in train["legs"][0]["board_en"]


def test_alexandria_trips_come_from_the_2022_survey_and_say_so():
    asafra, mansheya = (31.2708, 30.0036), (31.1995, 29.8947)
    best = extras.options(asafra, mansheya, DAY, 9 * 60)["bus"][0]
    assert best["surveyed"] == 2022 and best["legs"][0]["number_en"] in ("Microbus", "Bus", "Minibus", "Tomnaya")
    assert extras.options(ZAYED, MALL, DAY, 9 * 60)["bus"][0]["surveyed"] is None
