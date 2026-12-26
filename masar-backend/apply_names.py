"""Fix station names from data/name_overrides.csv. Touches ONLY name_en, name_ar and alias_en
of the stations listed there (matched by osm_id), plus Persian letters in any name_ar.

    python apply_names.py            # dry run: before/after list, writes nothing
    python apply_names.py --file name_overrides_operator.csv   # another overrides file from data/ (default name_overrides.csv)
    python apply_names.py --apply    # writes the changes in one transaction, and updates data/stations.csv

Empty cells in name_overrides.csv mean "leave as it is". It never runs TRUNCATE, INSERT or DELETE.
Uses DATABASE_URL.
"""
import csv
import os
import sys
from pathlib import Path

import psycopg

DATA = Path(__file__).parent / "data"
# Persian/Urdu letters that look like Arabic ones but are different characters.
PERSIAN = {"\u06a9": "\u0643", "\u06cc": "\u064a", "\u06c0": "\u0647", "\u06be": "\u0647", "\u06d5": "\u0647",
           "\u06af": None, "\u067e": None, "\u0686": None, "\u0698": None}  # None = report only


def normalize(text):
    return "".join(PERSIAN.get(c) or c for c in text)


def fail(msg):
    print("ERROR:", msg)
    sys.exit(1)


def main():
    apply = "--apply" in sys.argv
    fname = sys.argv[sys.argv.index("--file") + 1] if "--file" in sys.argv else "name_overrides.csv"
    url = os.environ.get("DATABASE_URL")
    if not url:
        fail("DATABASE_URL is not set.")
    # the database has no osm_id column: data/stations.csv maps osm_id -> station id
    id_of = {r["osm_id"]: int(r["id"]) for r in csv.DictReader(open(DATA / "stations.csv", encoding="utf-8"))}
    overrides = {}
    for r in csv.DictReader(open(DATA / fname, encoding="utf-8")):
        if r["osm_id"] not in id_of:
            fail(f"osm_id {r['osm_id']} in {fname} is not in stations.csv")
        overrides[id_of[r["osm_id"]]] = r

    with psycopg.connect(url) as conn:
        stations = conn.execute("SELECT id, name_en, name_ar, alias_en FROM stations ORDER BY id").fetchall()
        unknown = [str(o) for o in overrides if o not in {s[0] for s in stations}]
        if unknown:
            fail(f"station ids from {fname} that are not in the database: " + ", ".join(unknown))

        changes = []  # (id, new_en, new_ar, new_alias, [descriptions])
        for sid, en, ar, alias in stations:
            o = overrides.get(sid)
            new_en, new_ar, new_alias = en, ar, alias
            if o:
                new_en = o["name_en"] or en
                new_ar = o["name_ar"] or ar
                new_alias = o["alias_en"] or alias
            persian = normalize(new_ar or "")
            if persian != (new_ar or ""):
                new_ar = persian
                note = "persian letters -> arabic"
            else:
                note = ""
            if (new_en, new_ar, new_alias) != (en, ar, alias):
                changes.append((sid, en, ar, alias, new_en, new_ar, new_alias, note))
        leftover = [(s[0], s[2]) for s in stations if any(c in PERSIAN and PERSIAN[c] is None for c in (s[2] or ""))]

        print(f"{len(overrides)} override rows, {len(changes)} stations would change:\n")
        for sid, en, ar, alias, nen, nar, nal, note in changes:
            print(f"#{sid}" + (f"   [{note}]" if note else ""))
            if nen != en:
                print(f"   en : {en!r} -> {nen!r}")
            if nar != ar:
                print(f"   ar : {ar!r} -> {nar!r}")
            if nal != alias:
                print(f"   alias_en: {alias!r} -> {nal!r}")
        if leftover:
            print("\nOther non-Arabic letters left alone:", leftover)
        if not apply:
            print("\nDry run only. Nothing written. Add --apply to write.")
            return
        for sid, _, _, _, nen, nar, nal, _ in changes:
            conn.execute("UPDATE stations SET name_en = %s, name_ar = %s, alias_en = %s WHERE id = %s",
                         (nen, nar, nal, sid))
    # keep the CSV in step, so a future reload would not bring the old names back
    path = DATA / "stations.csv"
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    by_id = {c[0]: c for c in changes}
    for r in rows:
        c = by_id.get(int(r["id"]))
        if c:
            r["name_en"], r["name_ar"], r["alias_en"] = c[4], c[5], c[6] or ""
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"\nApplied {len(changes)} updates and updated data/stations.csv.")


if __name__ == "__main__":
    main()
