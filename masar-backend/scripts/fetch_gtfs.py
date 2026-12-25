"""Download the open GTFS feeds for Egypt and check them. Python standard library only.

    python scripts/fetch_gtfs.py            download every feed, then check it
    python scripts/fetch_gtfs.py --check    check the files already downloaded

Feeds are saved in data/gtfs/. See data/gtfs/SOURCES.md for where each comes from and its licence.
This only collects the data: nothing here is loaded into the database or used by the planner.
"""
import collections
import csv
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "gtfs"
MDB = "https://files.mobilitydatabase.org/{}/latest.zip"
FEEDS = {
    "enr_rail": "https://raw.githubusercontent.com/salahalshafey/egypt-rail-map/HEAD/data/egypt_railways_gtfs.zip",
    "cairo_bus": MDB.format("mdb-3355"),
    "cairo_metro": MDB.format("mdb-3354"),
    "alex_bus": "https://data.transportforcairo.com/catalog/alexandria/gtfs-for-public-transport/alex_gtfs.zip",
    "port_said": MDB.format("mdb-3459"),   # no licence stated: kept out of git (.gitignore)
    "nowras_coaches": MDB.format("mdb-3720"),  # no licence stated: kept out of git
}
EGYPT = (21.7, 31.8, 24.6, 37.0)  # south, north, west, east


def read(z, name):
    """Rows of one GTFS table. Some feeds keep the files in a folder inside the zip."""
    match = [n for n in z.namelist() if n.split("/")[-1] == name]
    if not match:
        return None
    with z.open(match[0]) as f:
        return list(csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")))


def check(path):
    """(summary, problems) for one feed."""
    problems = []
    with zipfile.ZipFile(path) as z:
        tables = {n: read(z, f"{n}.txt") for n in ("routes", "stops", "trips", "stop_times", "calendar", "frequencies", "fare_attributes")}
    missing = [n for n in ("routes", "stops", "trips", "stop_times") if not tables[n]]
    if missing:
        return {}, [f"missing tables: {', '.join(missing)}"]
    stops = {s["stop_id"] for s in tables["stops"]}
    routes = {r["route_id"] for r in tables["routes"]}
    trips = {t["trip_id"] for t in tables["trips"]}
    south, north, west, east = EGYPT
    outside = sum(not (south <= float(s["stop_lat"]) <= north and west <= float(s["stop_lon"]) <= east) for s in tables["stops"])
    if outside:
        problems.append(f"{outside} stops are outside Egypt")
    for label, bad in (
        ("stop_times rows name a stop that does not exist", sum(r["stop_id"] not in stops for r in tables["stop_times"])),
        ("stop_times rows name a trip that does not exist", sum(r["trip_id"] not in trips for r in tables["stop_times"])),
        ("trips name a route that does not exist", sum(t["route_id"] not in routes for t in tables["trips"])),
    ):
        if bad:
            problems.append(f"{bad} {label}")
    ends = [c["end_date"] for c in tables["calendar"] or []]
    summary = {n: len(rows) for n, rows in tables.items() if rows}
    if ends:
        summary["valid_until"] = max(ends)
    by_agency = collections.Counter(r.get("agency_id") or "-" for r in tables["routes"])
    summary["routes_by_agency"] = dict(by_agency.most_common())
    return summary, problems


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    failed = False
    for name, url in FEEDS.items():
        path = OUT / f"{name}.zip"
        if "--check" not in sys.argv:
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "transit-data-fetch/1.0"})
                with urllib.request.urlopen(request, timeout=120) as response:
                    data = response.read()
                zipfile.ZipFile(io.BytesIO(data)).testzip()  # do not replace a good file with an error page
                path.write_bytes(data)
            except (OSError, zipfile.BadZipFile) as error:
                print(f"{name}: download failed ({error}); keeping the old file if there is one")
                failed = True
        if not path.exists():
            continue
        summary, problems = check(path)
        print(f"{name}: {summary}")
        for problem in problems:
            print(f"  PROBLEM: {problem}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
