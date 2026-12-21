"""Set headway_min and headway_source on the lines listed in HEADWAYS below. Nothing else is touched.

    python apply_headways.py            # dry run: before/after list, writes nothing
    python apply_headways.py --apply    # writes the changes in one transaction

Needs the column lines.headway_source. If it is missing the script prints the ALTER to run and stops:
    ALTER TABLE lines ADD COLUMN IF NOT EXISTS headway_source TEXT;
Line 5 to 8 (monorail, LRT) are deliberately absent: no operator source for them was read.
Uses DATABASE_URL.
"""
import os
import sys

import psycopg

ALTER = "ALTER TABLE lines ADD COLUMN IF NOT EXISTS headway_source TEXT;"

METRO1 = "https://www.cairometro.gov.eg/en/operations/1"
METRO2 = "https://www.cairometro.gov.eg/en/operations/2"
MOBILITY = "https://www.mobilitycairo.com/en/travel-information/travel-guide"

# line_id: (expected name_en, headway_min, source, what the page says)
# A line row is one service pattern, and the database holds one headway per row. Rows 3 and 4 each run the shared
# Adly Mansour - Kit Kat trunk plus one branch, and each pattern runs every 13 minutes off-peak (peak 9). The 6.5
# (peak 4.5) published for the trunk is the two patterns together, so it has no row of its own and is not stored.
HEADWAYS = {
    1: ("Line 1", 4, METRO1, 'operations/1: "The headway is 4 minutes"'),
    2: ("Line 2", 3, METRO2, 'operations/2: "headway 2.45 to 3 minutes all the day" (3 = top of the range)'),
    3: ("Line 3 (Adly Mansour - Rod El Farag Axis)", 13, MOBILITY,
        "travel guide: Kit-Kat to Rod El Farrag: 13:00 off-peak, 9:00 peak"),
    4: ("Line 3 (Adly Mansour - Cairo University branch)", 13, MOBILITY,
        "travel guide: Kit-Kat to Cairo University: 13:00 off-peak, 9:00 peak"),
}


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
        for lid, (name, mins, src, note) in HEADWAYS.items():
            _, old_min, old_src = rows[lid]
            print(f"#{lid} {name}\n   headway_min    : {old_min} -> {mins}\n   headway_source : {old_src} -> {src}\n   ({note})")
        print("\nNot touched: lines " + ", ".join(str(i) for i in sorted(set(rows) - set(HEADWAYS))) + " (no headway source).")
        if not apply:
            print("\nDry run only. Nothing written. Add --apply to write.")
            return
        for lid, (_, mins, src, _) in HEADWAYS.items():
            conn.execute("UPDATE lines SET headway_min = %s, headway_source = %s WHERE id = %s", (mins, src, lid))
        print(f"\nApplied {len(HEADWAYS)} updates.")


if __name__ == "__main__":
    main()
