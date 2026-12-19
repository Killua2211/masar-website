"""Check the data in the database for mistakes.

Usage:
    export DATABASE_URL="postgresql://user:password@host/dbname"
    python validate.py

Prints every problem it finds. Exits with code 1 if there are any.
"""
import os
import sys

import psycopg

# A rectangle that roughly covers Cairo and Giza.
LAT_MIN, LAT_MAX = 29.75, 30.25
LON_MIN, LON_MAX = 31.05, 31.85  # east edge covers the New Administrative Capital


def main():
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("ERROR: DATABASE_URL is not set.")
        sys.exit(1)

    problems = []

    with psycopg.connect(url) as conn:
        with conn.cursor() as cur:
            # 1. seq numbers must be 1, 2, 3 ... with no gaps on every line.
            cur.execute("""
                SELECT line_id, COUNT(*), MIN(seq), MAX(seq)
                FROM line_stations GROUP BY line_id
            """)
            for line_id, count, first, last in cur.fetchall():
                if first != 1 or last != count:
                    problems.append(
                        f"Line {line_id}: seq numbers are not consecutive "
                        f"(count={count}, min={first}, max={last})")

            # 2. The same station must not appear twice on one line.
            cur.execute("""
                SELECT line_id, station_id, COUNT(*)
                FROM line_stations GROUP BY line_id, station_id HAVING COUNT(*) > 1
            """)
            for line_id, station_id, count in cur.fetchall():
                problems.append(f"Line {line_id}: station {station_id} appears {count} times")

            # 3. Every station must be inside the Cairo/Giza rectangle.
            cur.execute("""
                SELECT id, name_en, lat, lon FROM stations
                WHERE lat NOT BETWEEN %s AND %s OR lon NOT BETWEEN %s AND %s
            """, (LAT_MIN, LAT_MAX, LON_MIN, LON_MAX))
            for station_id, name, lat, lon in cur.fetchall():
                problems.append(f"Station {station_id} ({name}): ({lat}, {lon}) is outside Cairo/Giza")

            # 4. Every transfer must link two existing stations.
            cur.execute("""
                SELECT t.from_station, t.to_station FROM transfers t
                WHERE NOT EXISTS (SELECT 1 FROM stations s WHERE s.id = t.from_station)
                   OR NOT EXISTS (SELECT 1 FROM stations s WHERE s.id = t.to_station)
            """)
            for a, b in cur.fetchall():
                problems.append(f"Transfer {a} -> {b}: a station does not exist")

    if problems:
        print(f"Found {len(problems)} problem(s):")
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
