"""Add the LRT (from data/raw/lrt_routes.json) and a planned West Nile line to the CSVs.

Run once. It APPENDS to the CSV files (it does not regenerate them, so manual edits stay).
OSM has two nodes per LRT station (one per direction), so each station is loaded once,
using the first node found. Statuses go in status.csv.
"""
import csv, json, os

DATA = os.path.join(os.path.dirname(__file__), "..", "data")
ELBALAD = "https://www.elbalad.news/7127581"
WIKI = "https://en.wikipedia.org/wiki/Cairo_Monorail"
OPEN = {"Adly Mansour", "Badr", "Arts and Culture City", "Knowledge City"}  # confirmed open
RENAME = {"Knowledge City": ("New Obour (Al-Maarefa)", "Knowledge City")}  # name_en, alias_en
MAIN, BRANCH = 14350102, 14350100  # OSM relations: Adly Mansour -> Arts and Culture City / -> Knowledge City


def read(name):
    return list(csv.DictReader(open(os.path.join(DATA, name), encoding="utf-8")))


raw = json.load(open(os.path.join(DATA, "raw", "lrt_routes.json"), encoding="utf-8"))
by = {(e["type"], e["id"]): e for e in raw["elements"]}

stations = read("stations.csv")
fields = list(stations[0].keys())
if "alias_en" not in fields:
    fields.append("alias_en")
next_id = max(int(r["id"]) for r in stations) + 1
by_name, new_stations, new_ls, status = {}, [], [], []

for line_id, rel in ((6, MAIN), (7, BRANCH)):
    seq = 0
    for m in by[("relation", rel)]["members"]:
        if m["type"] != "node" or not m["role"].startswith("stop"):
            continue
        node = by[("node", m["ref"])]
        tags = node.get("tags", {})
        en = tags.get("name:en") or tags.get("name")
        if en not in by_name:
            name_en, alias = RENAME.get(en, (en, ""))
            row = {"id": next_id, "name_en": name_en, "name_ar": tags.get("name:ar") or tags.get("name"),
                   "lat": node["lat"], "lon": node["lon"], "osm_id": node["id"], "source": "osm", "alias_en": alias}
            by_name[en] = next_id
            new_stations.append(row)
            if en in OPEN:
                status.append(["station", next_id, "open", ELBALAD])
            else:
                status.append(["station", next_id, "unverified", "Operating status not confirmed (see data/TODO_missing.md)"])
            next_id += 1
        seq += 1
        new_ls.append([line_id, by_name[en], seq, "", "", "osm"])

for r in stations:
    r.setdefault("alias_en", "")
with open(os.path.join(DATA, "stations.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(stations + new_stations)

ar = "القطار الكهربائي الخفيف"
lines = [
    [6, "LRT (Adly Mansour - Arts and Culture City)", ar, "lrt", "", "", "", "LRT", "osm"],
    [7, "LRT (Adly Mansour - New Obour (Al-Maarefa) branch)", ar, "lrt", "", "", "", "LRT", "osm"],
    [8, "West Nile Monorail (planned)", "", "monorail", "", "", "", "", WIKI],
]
with open(os.path.join(DATA, "lines.csv"), "a", newline="", encoding="utf-8") as f:
    csv.writer(f).writerows(lines)
with open(os.path.join(DATA, "line_stations.csv"), "a", newline="", encoding="utf-8") as f:
    csv.writer(f).writerows(new_ls)
status = [["line", 6, "open", ELBALAD], ["line", 7, "open", ELBALAD],
          ["line", 8, "planned", WIKI + " (no estimated operation date)"]] + status
with open(os.path.join(DATA, "status.csv"), "a", newline="", encoding="utf-8") as f:
    csv.writer(f).writerows(status)
adly_lrt, arts_lrt = by_name["Adly Mansour"], by_name["Arts and Culture City"]
src = "added on team request: interchange confirmed by the Ministry; walk time not measured"
with open(os.path.join(DATA, "transfers.csv"), "a", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    for a, b in ((56, adly_lrt), (108, arts_lrt)):
        w.writerow([a, b, "", src]); w.writerow([b, a, "", src])
print(len(new_stations), "new stations,", len(new_ls), "line_stations; Adly LRT", adly_lrt, "Arts LRT", arts_lrt)
