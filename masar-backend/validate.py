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

            # 5. A time and its method go together.
            cur.execute("""
                SELECT line_id, seq FROM line_stations
                WHERE (min_from_prev IS NULL) <> (time_method IS NULL)
            """)
            for line_id, seq in cur.fetchall():
                problems.append(f"Line {line_id}, seq {seq}: min_from_prev and time_method must both be filled or both empty")

            # How many segments have each kind of time.
            cur.execute("""
                SELECT l.name_en,
                       COUNT(*) FILTER (WHERE ls.time_method = 'estimate'),
                       COUNT(*) FILTER (WHERE ls.time_method = 'timetable'),
                       COUNT(*) FILTER (WHERE ls.time_method = 'measured'),
                       COUNT(*) FILTER (WHERE ls.min_from_prev IS NULL)
                FROM line_stations ls JOIN lines l ON l.id = ls.line_id
                WHERE ls.seq > 1
                GROUP BY l.id, l.name_en ORDER BY l.id
            """)
            times_summary = cur.fetchall()

            # 4. Every transfer must link two existing stations.
            cur.execute("""
                SELECT t.from_station, t.to_station FROM transfers t
                WHERE NOT EXISTS (SELECT 1 FROM stations s WHERE s.id = t.from_station)
                   OR NOT EXISTS (SELECT 1 FROM stations s WHERE s.id = t.to_station)
            """)
            for a, b in cur.fetchall():
                problems.append(f"Transfer {a} -> {b}: a station does not exist")

    print("\nTravel times per line (segments = stops after the first):")
    print(f"  {'line':<52}{'estimate':>9}{'timetable':>10}{'measured':>9}{'empty':>7}")
    for name, est, tt, meas, empty in times_summary:
        print(f"  {name:<52}{est:>9}{tt:>10}{meas:>9}{empty:>7}")

    if problems:
        print(f"Found {len(problems)} problem(s):")
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
