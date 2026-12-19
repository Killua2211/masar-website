"""Build the metro part of the CSV files from the saved Overpass response.

Reads  data/raw/metro_routes.json  (no network needed, safe to re-run).
Writes data/*.csv and data/TODO_missing.md.
Nothing is invented: a value the source does not give stays empty.
"""
import csv, json, math, os, re

DATA = os.path.join(os.path.dirname(__file__), "..", "data")

# OSM route relations to use. Line 3 has two branches after Kit-kat, and the
# schema holds one ordered list per line, so each branch is its own line.
LINES = [
    # id, relation, name_en, name_ar, note
    (1, 421705, "Line 1", "الخط الأول"),
    (2, 421706, "Line 2", "الخط الثاني"),
    (3, 2063304, "Line 3 (Adly Mansour - Rod El Farag Axis)", "الخط الثالث (عدلى منصور - محور روض الفرج)"),
    (4, 17625746, "Line 3 (Adly Mansour - Cairo University branch)", "الخط الثالث (عدلى منصور - جامعة القاهرة)"),
]

INVISIBLE = dict.fromkeys(map(ord, "\u200e\u200f\u202a\u202b\u202c"), None)
ARABIC = re.compile(r"[\u0600-\u06FF]")


def clean(s):
    return s.translate(INVISIBLE).strip() if s else ""


def names(tags):
    en = clean(tags.get("name:en") or tags.get("int_name") or "")
    ar = clean(tags.get("name:ar") or "")
    plain = clean(tags.get("name") or "")
    if not ar and ARABIC.search(plain):
        ar = plain
    if not en and plain and not ARABIC.search(plain):
        en = plain
    return en, ar


def norm(en, ar):
    """Comparison key used only to detect interchanges."""
    e = re.sub(r"(subway|metro|station)", "", en.lower())
    e = re.sub(r"[^a-z]", "", e)
    a = re.sub(r"(محطة|مترو)", "", ar)
    a = re.sub(r"[^\u0621-\u064A]", "", a)
    return e, a


def metres(a, b):
    dlat = (a[0] - b[0]) * 111320
    dlon = (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0]))
    return math.hypot(dlat, dlon)


def main():
    raw = json.load(open(os.path.join(DATA, "raw", "metro_routes.json"), encoding="utf-8"))
    by = {(e["type"], e["id"]): e for e in raw["elements"]}

    stations, station_id, line_stations, todo = [], {}, [], []
    for line_id, rel, _, _ in LINES:
        seq = 0
        for m in by[("relation", rel)]["members"]:
            if m["type"] != "node" or not m["role"].startswith("stop"):
                continue
            node = by[("node", m["ref"])]
            if node["id"] not in station_id:
                sid = len(station_id) + 1
                station_id[node["id"]] = sid
                en, ar = names(node["tags"])
                stations.append([sid, en, ar, node["lat"], node["lon"], node["id"], "osm"])
                where = f"https://www.openstreetmap.org/node/{node['id']}"
                if not en:
                    todo.append(f"- Station {sid} ({ar}): English name missing in OSM. Add `name:en` or check the operator's station list. {where}")
                if not ar:
                    todo.append(f"- Station {sid} ({en}): Arabic name missing in OSM. Check the operator's Arabic station list. {where}")
            seq += 1
            line_stations.append([line_id, station_id[node["id"]], seq, "", "osm"])
            if m["role"] == "stop_exit_only":
                todo.append(f"- Line {line_id}, seq {seq}, station {station_id[node['id']]}: OSM marks this stop as exit-only. Check whether it is open for boarding.")

    # Transfers: stations on different lines that share a name or are within 150 m.
    lines_of = {}
    for lid, sid, *_ in line_stations:
        lines_of.setdefault(sid, set()).add(lid)
    transfers = []
    for a in stations:
        for b in stations:
            if a[0] >= b[0] or lines_of[a[0]] == lines_of[b[0]] and len(lines_of[a[0]]) > 1:
                continue
            if lines_of[a[0]] & lines_of[b[0]]:
                continue  # already on the same line
            ea, aa = norm(a[1], a[2])
            eb, ab = norm(b[1], b[2])
            same_name = (ea and ea == eb) or (aa and aa == ab)
            close = metres((a[3], a[4]), (b[3], b[4])) <= 150
            if same_name or close:
                why = "same name" if same_name else "within 150 m"
                for x, y in ((a, b), (b, a)):
                    transfers.append([x[0], y[0], "", f"osm (derived: {why})"])

    # Lines. Times and headways are not in OSM; see TODO.
    lines = [[lid, en, ar, "metro", "", "", "", "osm"] for lid, _, en, ar in LINES]
    todo += [
        "- lines.first_train / last_train (lines 1-4): not stated for any line on Wikipedia. Check the operator's site https://www.cairometro.gov.eg (Egyptian Company for Metro Management and Operation) or its social pages.",
        "- lines.headway_min (lines 2-4): not stated on Wikipedia's line pages. Time it in the field or check the operator.",
        "- lines.headway_min (line 1): Wikipedia's Line 1 page says a frequency of 2.5 minutes (https://en.wikipedia.org/wiki/Line_1_(Cairo_Metro)), but the column is a whole number, and the Cairo Metro page seems to say 3.5 to 4 minutes. Left empty until you confirm.",
        "- line_stations.min_from_prev (all rows): not published. Time it in the field.",
        "- transfers.walk_min (all rows): not published. Time it in the field.",
        "- Lines 3 and 4 share the Adly Mansour to Kit-kat stretch, because the schema holds one ordered list per line.",
    ]

    def write(name, header, rows):
        with open(os.path.join(DATA, name), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            w.writerows(rows)

    write("stations.csv", ["id", "name_en", "name_ar", "lat", "lon", "osm_id", "source"], stations)
    write("lines.csv", ["id", "name_en", "name_ar", "mode", "headway_min", "first_train", "last_train", "source"], lines)
    write("line_stations.csv", ["line_id", "station_id", "seq", "min_from_prev", "source"], line_stations)
    write("transfers.csv", ["from_station", "to_station", "walk_min", "source"], transfers)
    with open(os.path.join(DATA, "TODO_missing.md"), "w", encoding="utf-8") as f:
        f.write("# Missing data\n\nValues no source gave. Nothing here was guessed.\n\n" + "\n".join(todo) + "\n")
    print(len(lines), "lines,", len(stations), "stations,", len(line_stations), "line_stations,", len(transfers), "transfers,", len(todo), "TODO items")


main()
