"""Write data/areas_review.csv: a sheet a teammate can fill in (ok / wrong / unsure) for each drafted area.
Read-only on the data. Run from masar-backend:  python scripts/export_areas_review.py
UTF-8 with BOM so Excel shows the Arabic correctly."""
import csv
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
names = {r["id"]: r["name_en"] for r in csv.DictReader(open(DATA / "stations.csv", encoding="utf-8"))}
rows = list(csv.DictReader(open(DATA / "areas.csv", encoding="utf-8")))
with open(DATA / "areas_review.csv", "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(["area", "area (Arabic)", "stations", "source", "ok / wrong / unsure"])
    for r in rows:
        stations = "; ".join(f"{names[i]} (#{i})" for i in r["station_ids"].split("|") if i)
        w.writerow([r["area_en"], r["area_ar"], stations, r["source"], ""])
print(f"{len(rows)} areas written to data/areas_review.csv")
