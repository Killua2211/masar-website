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


def test_the_same_label_twice_is_listed_once_even_at_different_points():
    data = {"features": [feature("Cairo Tower", 30.0459, 31.2243, district="Zamalek"),
                         feature("Cairo Tower", 30.0461, 31.2250, district="Zamalek"),
                         feature("Cairo Tower", 30.0, 31.0, district="Zamalek"),
                         feature("Cairo Tower Garden", 30.0459, 31.2243)]}
    assert [p["label"] for p in places.parse_photon(data)] == ["Cairo Tower, Zamalek", "Cairo Tower Garden"]


def test_route_legs_carry_the_arabic_line_name(city):  # noqa: F811
    city.lines[1]["name_ar"] = "الخط الأول"
    leg = routing.find_routes(city, 1, 3)[0]["legs"][0]
    assert leg["line_name"] and leg["line_name_ar"] == "الخط الأول"


def test_the_raised_limits():
    assert config.RATE_LIMITS["plan"] == (60, 60)
    assert config.RATE_LIMITS["places"] == (90, 60)
