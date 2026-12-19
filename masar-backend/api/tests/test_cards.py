"""Route card details: Arabic line names, place-label fixes and duplicates, the raised limits."""
from api import config, places, routing
from api.tests.test_plan import city  # noqa: F401  (the small fake city)


def feature(name, lat, lon, **props):
    return {"properties": {"name": name, "countrycode": "EG", **props}, "geometry": {"coordinates": [lon, lat]}}


def test_aj_jiza_is_written_giza():
    data = {"features": [feature("Pyramids Road", 30.0, 31.2, state="Aj Jiza")]}
    assert places.parse_photon(data)[0]["label"] == "Pyramids Road, Giza"


def test_a_state_that_becomes_the_same_word_is_not_repeated():
    data = {"features": [feature("Giza", 30.0, 31.2, state="Aj Jiza")]}
    assert places.parse_photon(data)[0]["label"] == "Giza"


def test_the_same_label_within_300_m_is_one_result():
    data = {"features": [feature("Cairo Tower", 30.0459, 31.2243, district="Zamalek"),
                         feature("cairo tower", 30.0461, 31.2250, district="Zamalek"),   # about 70 m away, other case
                         feature("Cairo Tower Garden", 30.0459, 31.2243)]}
    assert [p["label"] for p in places.parse_photon(data)] == ["Cairo Tower, Zamalek", "Cairo Tower Garden"]


def test_the_same_name_farther_than_300_m_stays_as_a_different_place():
    # Two places called the same, about 1 km apart.
    data = {"features": [feature("Pyramids Gardens", 29.9693, 31.1011, city="Giza"),
                         feature("Pyramids Gardens", 29.9685, 31.0911, city="Giza")]}
    found = places.parse_photon(data)
    assert [p["label"] for p in found] == ["Pyramids Gardens, Giza", "Pyramids Gardens, Giza"]
    assert places._metres(found[0]["lat"], found[0]["lon"], found[1]["lat"], found[1]["lon"]) > config.PLACE_DEDUPE_M


def test_just_inside_and_just_outside_300_m():
    inside = {"features": [feature("X", 30.0, 31.0), feature("X", 30.0 + 280 / 111000, 31.0)]}
    outside = {"features": [feature("X", 30.0, 31.0), feature("X", 30.0 + 330 / 111000, 31.0)]}
    assert len(places.parse_photon(inside)) == 1
    assert len(places.parse_photon(outside)) == 2


def test_route_legs_carry_the_arabic_line_name(city):  # noqa: F811
    city.lines[1]["name_ar"] = "الخط الأول"
    leg = routing.find_routes(city, 1, 3)[0]["legs"][0]
    assert leg["line_name"] and leg["line_name_ar"] == "الخط الأول"


def test_the_raised_limits():
    assert config.RATE_LIMITS["plan"] == (60, 60)
    assert config.RATE_LIMITS["places"] == (90, 60)
