"""Import line headways (minutes between trains) from a CSV. Nothing is guessed.

    python import_headways.py data/headways_filled.csv            # dry run, writes nothing
    python import_headways.py data/headways_filled.csv --apply    # writes, in one transaction

CSV columns: line_id, headway_min, headway_method, source_url, notes
  headway_method: measured, timetable or estimate
  source_url:     required for EVERY row (an http(s) link to where the number comes from)

Rejected (the whole import stops, and every bad row is listed): headway of 0, negative or above 15
minutes, a missing or non-http source_url, a bad method, an unknown line, a repeated line.
Values already in the database are never replaced silently: they are listed as OVERWRITE.
Needs the columns lines.headway_method and lines.headway_source (see the ALTER printed if they are missing).
Uses DATABASE_URL.
"""
import csv
import os
import sys

import psycopg

METHODS = {"measured", "timetable", "estimate"}
ALTER = ("ALTER TABLE lines ADD COLUMN IF NOT EXISTS headway_method TEXT "
         "CHECK (headway_method IN ('measured','timetable','estimate')), "
         "ADD COLUMN IF NOT EXISTS headway_source TEXT;")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    apply = "--apply" in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("ERROR: DATABASE_URL is not set.")
    rows = list(csv.DictReader(open(args[0], encoding="utf-8-sig")))
    need = {"line_id", "headway_min", "headway_method", "source_url"}
    if not rows or not need <= set(rows[0]):
        sys.exit(f"ERROR: the CSV needs the columns {sorted(need)} and at least one row.")

    with psycopg.connect(url) as conn:
        cols = {r[0] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'lines'").fetchall()}
        if not {"headway_method", "headway_source"} <= cols:
            sys.exit("ERROR: lines.headway_method / headway_source do not exist yet. Run this in Neon first:\n  " + ALTER)
        known = {r[0]: r[1:] for r in conn.execute("SELECT id, headway_min, name_en FROM lines").fetchall()}

        bad, good, seen = [], [], set()
        for i, r in enumerate(rows, start=2):
            where = f"row {i} (line {r['line_id']})"
            try:
                line_id, mins = int(r["line_id"]), float(r["headway_min"])
            except ValueError:
                bad.append(f"{where}: line_id and headway_min must be numbers")
                continue
            src = (r.get("source_url") or "").strip()
            if line_id not in known:
                bad.append(f"{where}: no such line")
            elif line_id in seen:
                bad.append(f"{where}: line appears twice")
            elif not 0 < mins <= 15:
                bad.append(f"{where}: headway {mins} is outside 0 to 15 minutes")
            elif r["headway_method"] not in METHODS:
                bad.append(f"{where}: headway_method must be one of {sorted(METHODS)}")
            elif not src.lower().startswith(("http://", "https://")):
                bad.append(f"{where}: source_url is missing or not a link")
            else:
                good.append((line_id, mins, r["headway_method"], src))
            seen.add(line_id)
        if bad:
            print(f"REJECTED {len(bad)} row(s), nothing imported:")
            for b in bad:
                print("  ", b)
            sys.exit(1)

        for line_id, mins, method, src in good:
            old, name = known[line_id]
            note = "" if old is None else f"  OVERWRITE: was {old}" if old != mins else "  (unchanged)"
            print(f"line {line_id} {name}: {mins} min, {method}, {src}{note}")
        if not apply:
            print("Dry run only. Nothing written. Add --apply to write.")
            return
        for line_id, mins, method, src in good:
            conn.execute("UPDATE lines SET headway_min = %s, headway_method = %s, headway_source = %s WHERE id = %s",
                         (mins, method, src, line_id))
    print(f"Imported {len(good)} headways.")


if __name__ == "__main__":
    main()
