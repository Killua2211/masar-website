"""WARNING: this script TRUNCATEs lines, stations, line_stations and transfers and reloads
them from the CSVs, so anything that exists only on the database is lost.
To change only statuses use apply_status.py.

Load the CSV files in data/ into PostgreSQL.

Usage:
    export DATABASE_URL="postgresql://user:password@host/dbname"
    python load_data.py

Safe to run twice: it empties the tables first, then reloads everything
inside ONE transaction. If anything fails, nothing is changed.
"""
import csv
import os
import sys

import psycopg

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")


def read_csv(filename):
    """Return the rows of data/<filename> as a list of dicts.
    Empty cells become None (which Postgres stores as NULL)."""
    path = os.path.join(DATA_DIR, filename)
    with open(path, newline="", encoding="utf-8") as f:
        rows = []
        for row in csv.DictReader(f):
            rows.append({k: (v.strip() if v.strip() != "" else None) for k, v in row.items()})
    return rows


def fail(message):
    print(f"ERROR: {message}")
    sys.exit(1)


def check_references(lines, stations, line_stations, transfers):
    """Make sure every id used in one CSV exists in the CSV it points to."""
    line_ids = {r["id"] for r in lines}
    station_ids = {r["id"] for r in stations}

    for i, r in enumerate(line_stations, start=2):  # row 1 is the header
        if (r["min_from_prev"] is None) != (r["time_method"] is None):
            fail(f"line_stations.csv row {i}: min_from_prev and time_method must both be filled or both empty")
        if r["line_id"] not in line_ids:
            fail(f"line_stations.csv row {i}: line_id {r['line_id']} is not in lines.csv")
        if r["station_id"] not in station_ids:
            fail(f"line_stations.csv row {i}: station_id {r['station_id']} is not in stations.csv")

    for i, r in enumerate(transfers, start=2):
        for col in ("from_station", "to_station"):
            if r[col] not in station_ids:
                fail(f"transfers.csv row {i}: {col} {r[col]} is not in stations.csv")


def main():
    url = os.environ.get("DATABASE_URL")
    if not url:
        fail("DATABASE_URL is not set. Example: export DATABASE_URL='postgresql://user:pass@host/db'")

    lines = read_csv("lines.csv")
    stations = read_csv("stations.csv")
    line_stations = read_csv("line_stations.csv")
    transfers = read_csv("transfers.csv")

    check_references(lines, stations, line_stations, transfers)
    for r in lines:
        r.setdefault("headway_source", None)  # rows appended by older scripts may lack the column
        if (r["headway_min"] is None) != (r["headway_source"] is None):
            fail(f"lines.csv line {r['id']}: headway_min and headway_source must both be filled or both empty")
    for i, r in enumerate(transfers, start=2):
        if (r["walk_min"] is None) != (r["time_method"] is None):
            fail(f"transfers.csv row {i}: walk_min and time_method must both be filled or both empty")

    # status.csv says which lines/stations are open. Anything not listed stays empty (not checked yet).
    status = {(r["kind"], r["id"]): r for r in read_csv("status.csv")}
    for kind, rows in (("line", lines), ("station", stations)):
        for r in rows:
            st = status.get((kind, r["id"]), {})
            r["status"] = st.get("status") or None
            r["status_source"] = st.get("status_source") or None

    # "with" commits on success and rolls back if an error happens.
    with psycopg.connect(url) as conn:
        with conn.cursor() as cur:
            # 1. Clear old data (one statement so the foreign keys don't complain).
            cur.execute("TRUNCATE transfers, line_stations, stations, lines")

            # 2. Insert parents first, then the tables that point to them.
            cur.executemany(
                "INSERT INTO lines (id, name_en, name_ar, mode, headway_min, headway_source, first_train,"
                " last_train, line_group, status, status_source) VALUES (%(id)s, %(name_en)s, %(name_ar)s,"
                " %(mode)s, %(headway_min)s, %(headway_source)s, %(first_train)s, %(last_train)s, %(line_group)s,"
                " %(status)s, %(status_source)s)", lines)
            cur.executemany(
                "INSERT INTO stations (id, name_en, name_ar, lat, lon, alias_en, status, status_source)"
                " VALUES (%(id)s, %(name_en)s, %(name_ar)s, %(lat)s, %(lon)s, NULLIF(%(alias_en)s, ''), %(status)s, %(status_source)s)",
                stations)
            cur.executemany(
                "INSERT INTO line_stations (line_id, station_id, seq, min_from_prev, time_method)"
                " VALUES (%(line_id)s, %(station_id)s, %(seq)s, %(min_from_prev)s, %(time_method)s)",
                line_stations)
            cur.executemany(
                "INSERT INTO transfers (from_station, to_station, walk_min, time_method)"
                " VALUES (%(from_station)s, %(to_station)s, %(walk_min)s, %(time_method)s)",
                transfers)

    print(f"Loaded {len(lines)} lines, {len(stations)} stations, "
          f"{len(line_stations)} line_stations, {len(transfers)} transfers.")


if __name__ == "__main__":
    main()
