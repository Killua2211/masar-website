"""Tests for area search ("Stations in Nasr City"). Uses a small areas file made for the test."""
import csv

import pytest

from api import areas as area_search

HEADER = ["area_en", "area_ar", "aliases", "station_ids", "status", "source"]
ROWS = [
    ["Nasr City", "مدينة نصر", "Madinet Nasr|مدينه نصر", "93|94", "team-reviewed", "reviewed by A. Tester, 2026-12-20"],
    ["Maadi", "المعادي", "", "10|11|12", "team-reviewed", "reviewed by A. Tester, 2026-12-20"],
    ["Zamalek", "الزمالك", "", "76|77", "suggested", "drafted from OSM points"],
    ["Helwan", "حلوان", "", "1|2", "name-only", "drafted from station names"],
]


@pytest.fixture
def areas(tmp_path):
    path = tmp_path / "areas.csv"
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(HEADER)
        w.writerows(ROWS)
    return area_search.load_areas(path)


def names(found):
    return [a["area_en"] for a in found]


def test_only_team_reviewed_rows_are_loaded(areas):
    assert sorted(names(areas)) == ["Maadi", "Nasr City"]


def test_suggested_and_name_only_rows_never_match(areas):
    assert area_search.find_areas(areas, "Zamalek") == []
    assert area_search.find_areas(areas, "الزمالك") == []
    assert area_search.find_areas(areas, "Helwan") == []


def test_nasr_city_in_english(areas):
    found = area_search.find_areas(areas, "Nasr City")
    assert names(found) == ["Nasr City"] and found[0]["station_ids"] == [93, 94]


def test_nasr_city_in_arabic(areas):
    assert names(area_search.find_areas(areas, "مدينة نصر")) == ["Nasr City"]


def test_maadi_ignoring_case_and_spaces(areas):
    assert names(area_search.find_areas(areas, "  MAADI ")) == ["Maadi"]


def test_an_alias_matches(areas):
    assert names(area_search.find_areas(areas, "madinet nasr")) == ["Nasr City"]
    assert names(area_search.find_areas(areas, "مدينه نصر")) == ["Nasr City"]


def test_arabic_spelling_variants_and_vowel_marks_are_ignored(areas):
    assert names(area_search.find_areas(areas, "المَعَادِي")) == ["Maadi"]   # with vowel marks
    assert names(area_search.find_areas(areas, "مدينة نصر")) == names(area_search.find_areas(areas, "مدينه نصر"))  # teh marbuta / heh


def test_part_of_a_name_matches(areas):
    assert names(area_search.find_areas(areas, "nas")) == ["Nasr City"]
    assert names(area_search.find_areas(areas, "city")) == ["Nasr City"]


def test_text_that_matches_no_area(areas):
    assert area_search.find_areas(areas, "Atlantis") == []
    assert area_search.find_areas(areas, "x") == []


def test_a_missing_file_means_no_areas(tmp_path):
    assert area_search.load_areas(tmp_path / "nope.csv") == []


def test_the_real_file_has_no_reviewed_rows_until_a_person_reviews_them():
    rows = area_search.load_areas()
    path = area_search.DEFAULT_FILE
    with open(path, encoding="utf-8", newline="") as f:
        statuses = {r["status"] for r in csv.DictReader(f)}
    assert statuses <= {"suggested", "name-only", "team-reviewed"}
    assert all(r["station_ids"] for r in csv.DictReader(open(path, encoding="utf-8", newline="")))
    assert len(rows) == sum(1 for r in csv.DictReader(open(path, encoding="utf-8", newline="")) if r["status"] == "team-reviewed")


def test_the_endpoint_lists_open_stations_for_a_matching_area(areas, monkeypatch):
    from api import main

    class Req:
        headers = {}
        client = None

    class Conn:
        def execute(self, sql, params=None):
            self.last = sql
            if "line_stations" in sql:
                return self
            return self
        def fetchall(self):
            if "line_stations" in self.last:
                return []
            return [{"id": 93, "name_en": "7th District", "name_ar": "الحي السابع", "lat": 30.07, "lon": 31.34, "status": "open"},
                    {"id": 94, "name_en": "Marshal Ahmed Ismail", "name_ar": "المشير أحمد إسماعيل", "lat": 30.08, "lon": 31.33, "status": "open"}]
        def __enter__(self): return self
        def __exit__(self, *a): return False

    class Pool:
        def connection(self): return Conn()

    monkeypatch.setattr(main, "get_pool", lambda: Pool())
    monkeypatch.setattr(main, "_areas", areas)
    body = main.search_areas(Req(), "Nasr City")
    assert [a["area_en"] for a in body["areas"]] == ["Nasr City"]
    assert [s["id"] for s in body["areas"][0]["stations"]] == [93, 94]
    assert main.search_areas(Req(), "مدينة نصر")["areas"][0]["area_ar"] == "مدينة نصر"
    assert main.search_areas(Req(), "Atlantis") == {"areas": []}
