"""Fill data/times_template.csv with ESTIMATED travel times.

For each segment: raw time = straight-line distance / REF_SPEED + DWELL at the
station it arrives at (if that station is not the end of the line). Then every
segment on a line is multiplied by ONE factor so the line total equals the
published end-to-end time. Line 3 has two totals that share the trunk, so one
factor is fitted to both by least squares.

Run:  python scripts/estimate_times.py     (needs DATABASE_URL; only reads the database)
"""
import csv, math, os
import psycopg

DWELL = 0.5          # minutes at every intermediate station, before scaling
REF_SPEED = 35.0     # km/h, only sets the starting ratio of riding vs dwell time
URL_M1 = "https://www.cairometro.gov.eg/en/operations/1"
URL_M2 = "https://www.cairometro.gov.eg/en/operations/2"
URL_M3 = "https://www.mobilitycairo.com/en/travel-information/travel-guide"

# Fit groups: lines that share one factor -> {line id: published total (min)}, source
GROUPS = [
    ({1: 79.0}, URL_M1),
    ({2: 38.0}, URL_M2),
    ({3: 60.0, 4: 58.0}, URL_M3),
]
QUERY = """
SELECT cur.line_id, cur.seq, a.lat, a.lon, b.lat, b.lon,
       (SELECT MAX(seq) FROM line_stations x WHERE x.line_id = cur.line_id) AS last_seq
FROM line_stations cur
JOIN line_stations prev ON prev.line_id = cur.line_id AND prev.seq = cur.seq - 1
JOIN stations a ON a.id = prev.station_id
JOIN stations b ON b.id = cur.station_id
ORDER BY cur.line_id, cur.seq
"""


def haversine_km(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat, dlon = p2 - p1, math.radians(lon2 - lon1)
    h = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(h))


def main():
    here = os.path.dirname(__file__)
    path = os.path.join(here, "..", "data", "times_template.csv")
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        db = conn.execute(QUERY).fetchall()
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(db), "template and database differ; regenerate the template"

    raw, dist = {}, {}
    for i, (line_id, seq, la, lo, lb, lob, last_seq) in enumerate(db):
        assert int(rows[i]["seq"]) == seq
        d = haversine_km(la, lo, lb, lob)
        dist[i] = d
        raw[i] = d / REF_SPEED * 60 + (DWELL if seq < last_seq else 0.0)  # no dwell at the terminal

    line_of = [d[0] for d in db]
    factor, source, published = {}, {}, {}
    for totals, url in GROUPS:
        raw_total = {l: sum(raw[i] for i in raw if line_of[i] == l) for l in totals}
        k = sum(totals[l] * raw_total[l] for l in totals) / sum(raw_total[l] ** 2 for l in totals)
        for l in totals:
            factor[l], source[l], published[l] = k, url, totals[l]

    flagged, summary = [], {}
    for i, row in enumerate(rows):
        l = line_of[i]
        if l not in factor:
            continue  # no published total (monorail): left empty
        minutes = round(raw[i] * factor[l], 2)
        row["min_from_prev"] = minutes
        row["method"] = "estimate"
        row["measured_by"] = "claude-estimate"
        row["notes"] = (f"Source of line total: {source[l]}. Assumed {DWELL} min dwell per intermediate "
                        f"station (before scaling), scale factor {factor[l]:.3f}; distance is straight-line (haversine).")
        summary.setdefault(l, []).append((minutes, i))
        if minutes < 0.8 or minutes > 5:
            flagged.append((row["line"], row["seq"], row["from_station_en"], row["to_station_en"], minutes, round(dist[i], 2)))

    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    names = {1: "Line 1", 2: "Line 2", 3: "Line 3 (Rod El Farag)", 4: "Line 3 (Cairo University)"}
    print(f"dwell {DWELL} min, reference speed {REF_SPEED} km/h")
    for l, items in summary.items():
        vals = [m for m, _ in items]
        lo, hi = min(items), max(items)
        print(f"{names[l]}: published {published[l]:g} | computed {sum(vals):.1f} | factor {factor[l]:.3f} | "
              f"shortest {lo[0]} ({rows[lo[1]]['from_station_en']} -> {rows[lo[1]]['to_station_en']}) | "
              f"longest {hi[0]} ({rows[hi[1]]['from_station_en']} -> {rows[hi[1]]['to_station_en']})")
    print("\nFlagged (<0.8 or >5 min):")
    for f_ in flagged:
        print("  ", f_)


main()
