"""Write data/times_template.csv: one row per segment (each pair of consecutive
stations on every line), read from the database. Run:  python scripts/make_times_template.py
DATABASE_URL must be set. Does not change the database."""
import csv, os, psycopg

QUERY = """
SELECT l.id, l.name_en AS line, l.line_group, cur.seq,
       COALESCE(a.name_en, a.name_ar) AS from_station_en,
       COALESCE(b.name_en, b.name_ar) AS to_station_en
FROM line_stations cur
JOIN line_stations prev ON prev.line_id = cur.line_id AND prev.seq = cur.seq - 1
JOIN lines l ON l.id = cur.line_id
JOIN stations a ON a.id = prev.station_id
JOIN stations b ON b.id = cur.station_id
ORDER BY l.id, cur.seq
"""
HEADER = ["line", "line_group", "seq", "from_station_en", "to_station_en",
          "min_from_prev", "method", "measured_by", "date", "notes"]

out = os.path.join(os.path.dirname(__file__), "..", "data", "times_template.csv")
with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
    rows = conn.execute(QUERY).fetchall()
# utf-8-sig adds a byte-order mark so Excel shows Arabic names correctly.
with open(out, "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(HEADER)
    for _id, line, group, seq, a, b in rows:
        w.writerow([line, group, seq, a, b, "", "", "", "", ""])
print(len(rows), "segments written")
