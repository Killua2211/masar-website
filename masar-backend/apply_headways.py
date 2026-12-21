"""Set headway_min and headway_source on the lines that have them in data/lines.csv. Nothing else is touched.
(load_data.py reads the same two columns, so a full reload gives the same result.)

    python apply_headways.py            # dry run: before/after list, writes nothing
    python apply_headways.py --apply    # writes the changes in one transaction

Needs the column lines.headway_source. If it is missing the script prints the ALTER to run and stops:
    ALTER TABLE lines ADD COLUMN IF NOT EXISTS headway_source TEXT;
Lines without a headway in lines.csv (monorail, LRT) are not touched. Peak figures and ranges: data/headways_notes.md.
Uses DATABASE_URL.
"""
import csv
import os
import sys
from pathlib import Path

import psycopg

ALTER = "ALTER TABLE lines ADD COLUMN IF NOT EXISTS headway_source TEXT;"

def read_headways():
    """{line_id: (name_en, headway_min, headway_source)} for every line in data/lines.csv that has a headway."""
    out = {}
    for r in csv.DictReader(open(Path(__file__).parent / "data" / "lines.csv", encoding="utf-8")):
        if r["headway_min"].strip():
            if not (r.get("headway_source") or "").strip():
                sys.exit(f"ERROR: lines.csv line {r['id']} has a headway but no headway_source.")
            out[int(r["id"])] = (r["name_en"], float(r["headway_min"]), r["headway_source"].strip())
    return out


HEADWAYS = read_headways()


def main():
    apply = "--apply" in sys.argv
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("ERROR: DATABASE_URL is not set.")
    with psycopg.connect(url) as conn:
        cols = {r[0] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'lines'").fetchall()}
        if "headway_source" not in cols:
            sys.exit("ERROR: lines.headway_source does not exist yet. Run this in Neon first:\n  " + ALTER)
        rows = {r[0]: r[1:] for r in conn.execute("SELECT id, name_en, headway_min, headway_source FROM lines").fetchall()}
        for lid, (name, *_rest) in HEADWAYS.items():
            if lid not in rows:
                sys.exit(f"ERROR: line {lid} is not in the database.")
            if rows[lid][0] != name:
                sys.exit(f"ERROR: line {lid} is '{rows[lid][0]}', expected '{name}'. Nothing written.")
        print(f"{len(HEADWAYS)} lines would change:\n")
        for lid, (name, mins, src) in HEADWAYS.items():
            _, old_min, old_src = rows[lid]
            print(f"#{lid} {name}\n   headway_min    : {old_min} -> {mins}\n   headway_source : {old_src} -> {src}")
        print("\nNot touched: lines " + ", ".join(str(i) for i in sorted(set(rows) - set(HEADWAYS))) + " (no headway source).")
        if not apply:
            print("\nDry run only. Nothing written. Add --apply to write.")
            return
        for lid, (_, mins, src) in HEADWAYS.items():
            conn.execute("UPDATE lines SET headway_min = %s, headway_source = %s WHERE id = %s", (mins, src, lid))
        print(f"\nApplied {len(HEADWAYS)} updates.")


if __name__ == "__main__":
    main()
