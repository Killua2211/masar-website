"""Route card details: Arabic line names, place-label fixes and duplicates, the raised limits."""
import pytest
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


def _feature(name, key, value, kind="house", lon=31.2, lat=30.0):
    return {"geometry": {"coordinates": [lon, lat]},
            "properties": {"name": name, "countrycode": "EG", "city": "Cairo", "osm_key": key, "osm_value": value, "type": kind}}


@pytest.mark.parametrize("key,value", [
    ("place", "suburb"), ("place", "neighbourhood"), ("place", "square"), ("railway", "station"), ("railway", "stop"),
    ("building", "train_station"), ("amenity", "university"), ("amenity", "hospital"), ("tourism", "attraction"),
    ("tourism", "museum"), ("historic", "monument"), ("man_made", "tower"), ("leisure", "park"), ("shop", "mall"),
    ("highway", "primary"), ("aeroway", "aerodrome")])
def test_useful_destinations_are_kept(key, value):
    assert len(places.parse_photon({"features": [_feature("X", key, value)]})) == 1


@pytest.mark.parametrize("key,value", [
    ("amenity", "cafe"), ("amenity", "restaurant"), ("amenity", "bank"), ("amenity", "school"), ("amenity", "bus_station"),
    ("shop", "supermarket"), ("office", "insurance"), ("building", "residential"), ("tourism", "viewpoint")])
def test_every_named_place_is_offered(key, value):
    assert len(places.parse_photon({"features": [_feature("X", key, value)]})) == 1


def test_an_unnamed_thing_is_not_offered_as_its_street_but_a_numbered_address_is():
    def unnamed(**extra):
        return {"features": [{"geometry": {"coordinates": [31.2, 30.0]},
                              "properties": {"osm_key": "amenity", "osm_value": "bench", "street": "Nile Street", **extra}}]}
    assert places.parse_photon(unnamed()) == []
    assert places.parse_photon(unnamed(housenumber="12"))[0]["label"] == "12 Nile Street"


def test_up_to_ten_results_are_returned():
    features = [_feature(f"Cafe {i}", "amenity", "cafe") for i in range(15)]
    assert len(places.parse_photon({"features": features})) == 10


def test_a_result_with_no_osm_tag_is_kept_and_an_address_is_kept():
    assert len(places.parse_photon({"features": [{"geometry": {"coordinates": [31, 30]}, "properties": {"name": "A"}}]})) == 1
    assert len(places.parse_photon({"features": [_feature("12 Road", "place", "house")]})) == 1


def test_the_search_asks_photon_for_the_ui_language(monkeypatch):
    seen = []
    monkeypatch.setattr(places, "_fetch_json", lambda request: seen.append(request.full_url) or {"features": []})
    places._cache.clear()
    places.search_places("Zamalek", "en")
    first_arabic = len(seen)
    places.search_places("الزمالك", "ar")
    assert all("lang=en" in url for url in seen[:first_arabic])
    assert all("lang=" not in url for url in seen[first_arabic:])  # Photon has no Arabic: local (Arabic) names


def test_a_final_ha_is_also_searched_as_ta_marbuta_and_listed_first(monkeypatch):
    import urllib.parse

    def answer(request):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(request.full_url).query)["q"][0]
        return {"features": [_feature(q, "amenity", "university")]}

    monkeypatch.setattr(places, "_fetch_json", answer)
    places._cache.clear()
    labels = [p["label"] for p in places.search_places("جامعه القاهره", "ar")]
    assert labels[0].startswith("جامعة القاهرة") and labels[1].startswith("جامعه القاهره")


def test_a_district_outside_cairo_is_listed_before_cairo_streets_of_the_same_name(monkeypatch):
    def answer(request):
        if "location_bias_scale" in request.full_url:
            return {"features": [_feature("Sidi Gaber Street", "highway", "residential")]}
        return {"features": [_feature("Sidi Gaber", "place", "neighbourhood", lon=29.94, lat=31.22)]}

    monkeypatch.setattr(places, "_fetch_json", answer)
    places._cache.clear()
    labels = [p["label"] for p in places.search_places("Sidi Gaber", "en")]
    assert labels[0].startswith("Sidi Gaber,") and labels[1].startswith("Sidi Gaber Street")


def test_a_district_far_down_the_biased_answer_is_moved_up(monkeypatch):
    features = [_feature(f"Sidi Gaber Street {i}", "highway", "residential") for i in range(12)]
    features.append(_feature("Sidi Gaber", "place", "neighbourhood", lon=29.94, lat=31.22))
    monkeypatch.setattr(places, "_fetch_json", lambda request: {"features": features})
    places._cache.clear()
    assert places.search_places("Sidi Gaber", "en")[0]["label"].startswith("Sidi Gaber,")
