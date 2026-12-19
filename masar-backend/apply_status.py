"""Update ONLY the status columns from data/status.csv. Nothing else is touched.

    python apply_status.py            # dry run: shows what would change, writes nothing
    python apply_status.py --apply    # writes the changes in one transaction

Uses DATABASE_URL. It never runs TRUNCATE, INSERT or DELETE.
"""
import csv
import os
import sys
from pathlib import Path

import psycopg

OK = {"open", "under_construction", "planned", "unverified"}
TABLES = {"line": "lines", "station": "stations"}


def fail(msg):
    print("ERROR:", msg)
    sys.exit(1)


def main():
    apply = "--apply" in sys.argv
    url = os.environ.get("DATABASE_URL")
    if not url:
        fail("DATABASE_URL is not set.")
    rows = list(csv.DictReader(open(Path(__file__).parent / "data" / "status.csv", encoding="utf-8")))

    for i, r in enumerate(rows, start=2):
        if r["kind"] not in TABLES:
            fail(f"status.csv row {i}: kind must be line or station, got {r['kind']!r}")
        if r["status"] not in OK:
            fail(f"status.csv row {i}: status {r['status']!r} is not one of {sorted(OK)}")

    with psycopg.connect(url) as conn:
        changes, overwrites, missing = [], [], []
        for r in rows:
            table = TABLES[r["kind"]]
            old = conn.execute(f"SELECT status, status_source FROM {table} WHERE id = %s", (int(r["id"]),)).fetchone()
            if old is None:
                missing.append(f"{r['kind']} {r['id']}")
            elif (old[0], old[1]) != (r["status"], r["status_source"]):
                changes.append((table, r))
                if old[0] is not None and old[0] != r["status"]:
                    overwrites.append(f"{r['kind']} {r['id']}: {old[0]} -> {r['status']}")
        if missing:
            fail("ids not in the database: " + ", ".join(missing))

        print(f"{len(rows)} rows in status.csv, {len(changes)} would change, {len(overwrites)} overwrite a different status.")
        for o in overwrites:
            print("  OVERWRITE", o)
        if not apply:
            print("Dry run only. Nothing written. Add --apply to write.")
            return
        for table, r in changes:
            conn.execute(f"UPDATE {table} SET status = %s, status_source = %s WHERE id = %s",
                         (r["status"], r["status_source"], int(r["id"])))
    print(f"Applied {len(changes)} updates.")


if __name__ == "__main__":
    main()
