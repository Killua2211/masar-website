"""Write data/transfers_template.csv: one row per interchange (one direction only),
read from the transfers table. Run:  python scripts/make_transfers_template.py
DATABASE_URL must be set. Does not change the database."""
import csv, os, psycopg

QUERY = """
SELECT t.from_station, t.to_station,
       COALESCE(a.name_en, a.name_ar),
       COALESCE(b.name_en, b.name_ar),
       (SELECT string_agg(DISTINCT COALESCE(l.line_group, l.name_en), ' / ' ORDER BY COALESCE(l.line_group, l.name_en))
          FROM line_stations ls JOIN lines l ON l.id = ls.line_id WHERE ls.station_id = t.from_station),
       (SELECT string_agg(DISTINCT COALESCE(l.line_group, l.name_en), ' / ' ORDER BY COALESCE(l.line_group, l.name_en))
          FROM line_stations ls JOIN lines l ON l.id = ls.line_id WHERE ls.station_id = t.to_station)
FROM transfers t
JOIN stations a ON a.id = t.from_station
JOIN stations b ON b.id = t.to_station
WHERE t.from_station < t.to_station          -- one row per interchange, not both directions
ORDER BY 3, t.from_station, t.to_station
"""
HEADER = ["from_station", "to_station", "line_from", "line_to",
          "walk_min", "method", "measured_by", "date", "notes"]

out = os.path.join(os.path.dirname(__file__), "..", "data", "transfers_template.csv")
with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
    rows = conn.execute(QUERY).fetchall()
with open(out, "w", newline="", encoding="utf-8-sig") as f:  # BOM so Excel shows Arabic
    w = csv.writer(f)
    w.writerow(HEADER)
    for _a, _b, from_name, to_name, line_from, line_to in rows:
        w.writerow([from_name, to_name, line_from, line_to, "", "", "", "", ""])
print(len(rows), "interchanges written")
