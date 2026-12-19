"""Draft data/areas.csv: well-known areas and the stations in them. Nothing is written to the database.

    python scripts/draft_areas.py

A station is put in an area for one of two reasons only, and the reason is written into the "source" column:
  1. NAME  - the station's own name contains the area name (checked with the patterns below).
  2. OSM   - an OpenStreetMap place point (place=suburb or neighbourhood, data/raw/place_points.json) with the area's
             name is within 1.5 km of the station. Rows that use this are marked status = "suggested".
Rows with only NAME matches are marked "name-only". Every row is still a draft: nothing is used by the API until
a person from Cairo checks it and writes status = "team-reviewed" (and their name and the date in source).
The area list itself (which areas, their Arabic names, the name patterns) is hand-picked below and also needs that check.
"""
import csv
import json
import math
import re
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
MAX_M = 1500

# (English name, Arabic name, regex for station names (English or Arabic), OSM point names that mean this area)
AREAS = [
    ("Nasr City", "مدينة نصر", None, ["Nasr City"]),
    ("Heliopolis", "مصر الجديدة", r"heliopolis|هليوبوليس|مصر الجديدة", ["Heliopolis"]),
    ("Maadi", "المعادي", r"maadi|المعادي|معادي", []),
    ("Zamalek", "الزمالك", None, ["Zamalek"]),
    ("Dokki", "الدقي", r"dokki|الدقي", ["Dokki"]),
    ("Mohandessin", "المهندسين", None, ["El Mohandesin"]),
    ("Agouza", "العجوزة", None, ["El Agouza"]),
    ("Imbaba", "إمبابة", r"imbaba|إمبابة|امبابة", ["Imbaba"]),
    ("Giza", "الجيزة", r"^giza$|^الجيزة$", []),
    ("Faisal", "فيصل", r"faisal|فيصل", []),
    ("Helwan", "حلوان", r"helwan|حلوان", []),
    ("Shubra El Kheima", "شبرا الخيمة", r"shobra al-kheima|shubra el.kheima|شبرا الخيمة", []),
    ("Ain Shams", "عين شمس", r"ain shams|عين شمس", ["Ain Shams"]),
    ("El Matareya", "المطرية", r"matareyya|matareya|المطرية", []),
    ("El Marg", "المرج", r"\bmarg\b|المرج", []),
    ("Zeitoun", "الزيتون", r"zaitoun|zeitoun|الزيتون", ["Al-Zaitoun"]),
    ("Abbassia", "العباسية", r"abbassia|abbasseya|العباسية|عباسية", ["Abbasseya"]),
    ("Sayyida Zeinab", "السيدة زينب", r"sayyeda zeinab|sayyida zeinab|السيدة زينب", ["Al-Sayyida Zeinab"]),
    ("Old Cairo", "مصر القديمة", None, ["Masr Al-Qadima", "Old Cairo"]),
    ("Islamic Cairo", "القاهرة الإسلامية", None, ["Islamic Cairo"]),
    ("Boulak", "بولاق", None, ["Boulak"]),
    ("Bulaq El Dakrour", "بولاق الدكرور", r"bulaq al-dakrour|boulak el dakrour|بولاق الدكرور", ["Bulaq Al-Dakrour"]),
    ("Tora", "طرة", r"\btora\b|\btorah\b|طرة|kozzika|كوتسيكا", []),
    ("Qobba", "القبة", r"qobba|kobba|القبة", []),
    ("Kit Kat", "الكيت كات", r"kit.?kat|كيت كات|الكيت كات", ["Kit Kat"]),
    ("Rod El Farag", "روض الفرج", r"rod el farag|rawd el.farag|روض الفرج", ["Rod El-Farag"]),
    ("Maasara", "المعصرة", r"maasara|المعصرة", ["Al-Maasara"]),
    ("Obour", "العبور", r"obour|العبور", []),
]
# (Greater Cairo bounding box is already applied by the Overpass query.)


def dist_m(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(a))


def main():
    stations = list(csv.DictReader(open(DATA / "stations.csv", encoding="utf-8")))
    points = json.load(open(DATA / "raw" / "place_points.json", encoding="utf-8"))["elements"]
    rows, report = [], []
    for en, ar, pattern, osm_names in AREAS:
        by_station = {}  # station id -> {"name": bool, "osm": [(point_id, point_name, metres)]}
        if pattern:
            rx = re.compile(pattern, re.I)
            for s in stations:
                if rx.search(s["name_en"] or "") or rx.search(s["name_ar"] or ""):
                    by_station.setdefault(s["id"], {"name": True, "osm": []})["name"] = True
        aliases, used_points = set(), []
        for p in points:
            t = p["tags"]
            if t.get("name:en") not in osm_names:
                continue
            used_points.append(p)
            aliases.update(x for x in (t.get("name:en"), t.get("name"), t.get("name:ar")) if x)
            for s in stations:
                m = dist_m(float(s["lat"]), float(s["lon"]), p["lat"], p["lon"])
                if m <= MAX_M:
                    entry = by_station.setdefault(s["id"], {"name": False, "osm": []})
                    entry["osm"].append((p["id"], t.get("name:en"), round(m)))
        if not by_station:
            continue
        ids = sorted(by_station, key=int)
        parts = []
        name_ids = [i for i in ids if by_station[i]["name"]]
        if name_ids:
            parts.append("NAME: station name contains the area: " + ", ".join(name_ids))
        for p in used_points:
            near = []
            for i in ids:
                hits = [m for pid, _, m in by_station[i]["osm"] if pid == p["id"]]
                if hits:
                    near.append(f"{i} ({hits[0]} m)")
            if near:
                parts.append(f"OSM place={p['tags']['place']} point {p['id']} '{p['tags'].get('name:en')}': " + ", ".join(near))
        uses_osm = any(by_station[i]["osm"] for i in ids)
        aliases.discard(en)
        aliases.discard(ar)
        rows.append({"area_en": en, "area_ar": ar, "aliases": "|".join(sorted(aliases)), "station_ids": "|".join(ids),
                     "status": "suggested" if uses_osm else "name-only",
                     "source": "drafted by scripts/draft_areas.py, not reviewed. " + "; ".join(parts)})
        report.append((en, ids, parts))
    with open(DATA / "areas.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, ["area_en", "area_ar", "aliases", "station_ids", "status", "source"])
        w.writeheader()
        w.writerows(rows)
    names = {s["id"]: s["name_en"] for s in stations}
    for r in rows:
        print(f"\n{r['area_en']} / {r['area_ar']}  [{r['status']}]  aliases: {r['aliases'] or '-'}")
        for i in r["station_ids"].split("|"):
            print(f"   {i:>3} {names[i]}")
        print("   " + r["source"].split("not reviewed. ")[1])
    print(f"\n{len(rows)} areas written to data/areas.csv")


main()
