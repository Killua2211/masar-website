"""Build the CSV files from the saved Overpass responses in data/raw/.

No network needed, safe to re-run. One entry in MODES per transport mode.
Writes data/*.csv and data/TODO_missing.md.
Nothing is invented: a value the source does not give stays empty.
"""
import csv, json, math, os, re

DATA = os.path.join(os.path.dirname(__file__), "..", "data")

# One entry per mode: the saved Overpass file and the OSM route relations to use.
# Line 3 has two branches after Kit-kat, and the schema holds one ordered list
# per line, so each branch is its own line (same line_group).
MODES = [
    {
        "mode": "metro",
        "raw": "metro_routes.json",
        "lines": [
            # id, relation, name_en, name_ar, line_group
            (1, 421705, "Line 1", "الخط الأول", "Line 1"),
            (2, 421706, "Line 2", "الخط الثاني", "Line 2"),
            (3, 2063304, "Line 3 (Adly Mansour - Rod El Farag Axis)", "الخط الثالث (عدلى منصور - محور روض الفرج)", "Line 3"),
            (4, 17625746, "Line 3 (Adly Mansour - Cairo University branch)", "الخط الثالث (عدلى منصور - جامعة القاهرة)", "Line 3"),
        ],
    },
    {
        "mode": "monorail",
        "raw": "monorail_routes.json",
        "lines": [
            # Only the East Nile line is open (Wikipedia). West Nile is not loaded.
            (5, 13186211, "East Nile Monorail (Stadium - New Capital)", "خط مونوريل شرق النيل", "East Nile Monorail"),
        ],
    },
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
    e = re.sub(r"(subway|metro|monorail|station)", "", en.lower())
    e = re.sub(r"[^a-z]", "", e)
    a = re.sub(r"(محطة|مترو|مونوريل)", "", ar)
    a = re.sub(r"[^\u0621-\u064A]", "", a)
    return e, a


def metres(a, b):
    dlat = (a[0] - b[0]) * 111320
    dlon = (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0]))
    return math.hypot(dlat, dlon)


TIME_METHODS = ("estimate", "timetable", "measured")


def apply_times(lines, line_stations):
    """Copy the times from data/times_template.csv into the line_stations rows.
    Rows of the template with an empty min_from_prev are skipped."""
    path = os.path.join(DATA, "times_template.csv")
    if not os.path.exists(path):
        return
    line_id = {l[1]: l[0] for l in lines}  # line name_en -> id
    by_key = {(r[0], r[2]): r for r in line_stations}  # (line_id, seq) -> row
    with open(path, newline="", encoding="utf-8-sig") as f:
        for n, row in enumerate(csv.DictReader(f), start=2):
            if not row["min_from_prev"].strip():
                continue
            method = row["method"].strip()
            if method not in TIME_METHODS:
                raise SystemExit(f"times_template.csv row {n}: method must be one of {TIME_METHODS}, not '{method}'")
            target = by_key.get((line_id[row["line"]], int(row["seq"])))
            if target is None:
                raise SystemExit(f"times_template.csv row {n}: no such line/seq")
            target[3] = float(row["min_from_prev"])
            target[4] = method


OVERRIDES = {r["osm_id"]: r["name_en"] for r in csv.DictReader(open(os.path.join(DATA, "name_overrides.csv"), encoding="utf-8"))}


def main():
    stations, station_id, line_stations, lines, todo = [], {}, [], [], []

    for mode in MODES:
        raw = json.load(open(os.path.join(DATA, "raw", mode["raw"]), encoding="utf-8"))
        by = {(e["type"], e["id"]): e for e in raw["elements"]}
        for line_id, rel, line_en, line_ar, group in mode["lines"]:
            lines.append([line_id, line_en, line_ar, mode["mode"], "", "", "", group, "osm"])
            seq = 0
            for m in by[("relation", rel)]["members"]:
                if m["type"] != "node" or not m["role"].startswith("stop"):
                    continue
                node = by[("node", m["ref"])]
                if node["id"] not in station_id:
                    sid = len(station_id) + 1
                    station_id[node["id"]] = sid
                    en, ar = names(node["tags"])
                    en = OVERRIDES.get(str(node["id"]), en)  # names chosen by the team, see data/name_overrides.csv
                    stations.append([sid, en, ar, node["lat"], node["lon"], node["id"], "osm"])
                    where = f"https://www.openstreetmap.org/node/{node['id']}"
                    if not en:
                        todo.append(f"- Station {sid} ({ar}): English name missing in OSM. Add `name:en` or check the operator's station list. {where}")
                    if not ar:
                        todo.append(f"- Station {sid} ({en}): Arabic name missing in OSM. Check the operator's Arabic station list. {where}")
                seq += 1
                line_stations.append([line_id, station_id[node["id"]], seq, "", "", "osm"])
                if m["role"] == "stop_exit_only":
                    todo.append(f"- Line {line_id}, seq {seq}, station {station_id[node['id']]}: OSM marks this stop as exit-only. Check whether it is open for boarding.")

    # Transfers: stations on different lines that share a name or are within 150 m.
    lines_of = {}
    for lid, sid, *_ in line_stations:
        lines_of.setdefault(sid, set()).add(lid)
    transfers = []
    for a in stations:
        for b in stations:
            if a[0] >= b[0] or lines_of[a[0]] & lines_of[b[0]]:
                continue  # same station pair twice, or already on the same line
            ea, aa = norm(a[1], a[2])
            eb, ab = norm(b[1], b[2])
            dist = metres((a[3], a[4]), (b[3], b[4]))
            # A shared name only counts when the stations are also near each
            # other (500 m): two different places can both be called "Hesham Barakat".
            same_name = ((ea and ea == eb) or (aa and aa == ab)) and dist <= 500
            close = dist <= 150
            if not (same_name or close) and dist <= 300:
                todo.append(f"- Possible interchange to check by hand: stations {a[0]} ({a[1]}) and {b[0]} ({b[1]}) are {dist:.0f} m apart but have different names, so no transfer was created.")
            if same_name or close:
                why = "same name" if same_name else "within 150 m"
                for x, y in ((a, b), (b, a)):
                    transfers.append([x[0], y[0], "", f"osm (derived: {why})"])

    apply_times(lines, line_stations)

    todo += [
        "- lines.first_train / last_train (all lines): not stated for any line on Wikipedia. Check the operator's site https://www.cairometro.gov.eg (Egyptian Company for Metro Management and Operation) or its social pages. For the monorail, check the operator's page or the monorail's social pages.",
        "- lines.headway_min (lines 2 to 5): not stated on Wikipedia's line pages. Time it in the field or check the operator.",
        "- lines.headway_min (line 1): left empty on purpose. Wikipedia's Line 1 page says \"a frequency of 2.5 minutes\" (https://en.wikipedia.org/wiki/Line_1_(Cairo_Metro)), while a summary of the main Cairo Metro page (https://en.wikipedia.org/wiki/Cairo_Metro) seemed to say a headway of 3.5 to 4 minutes. Fill it in only when a source states it clearly.",
        "- line_stations.min_from_prev: filled from data/times_template.csv where it has a time (estimates for lines 1 to 4). Rows still empty need field timing.",
        "- transfers.walk_min (all rows): not published. Time it in the field.",
        "- Lines 3 and 4 share the Adly Mansour to Kit-kat stretch, because the schema holds one ordered list per line.",
        "- Monorail station status: https://en.wikipedia.org/wiki/Cairo_Monorail says the East Nile line is open (since 6 May 2026) and lists its 22 stations, but gives no status per station, and OSM has no status tags on them. All 22 are loaded as open. Check each station on the operator's page.",
    ]

    def write(name, header, rows):
        with open(os.path.join(DATA, name), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            w.writerows(rows)

    write("stations.csv", ["id", "name_en", "name_ar", "lat", "lon", "osm_id", "source"], stations)
    write("lines.csv", ["id", "name_en", "name_ar", "mode", "headway_min", "first_train", "last_train", "line_group", "source"], lines)
    write("line_stations.csv", ["line_id", "station_id", "seq", "min_from_prev", "time_method", "source"], line_stations)
    write("transfers.csv", ["from_station", "to_station", "walk_min", "source"], transfers)
    with open(os.path.join(DATA, "TODO_missing.md"), "w", encoding="utf-8") as f:
        f.write("# Missing data\n\nValues no source gave. Nothing here was guessed.\n\n" + "\n".join(todo) + "\n")
    print(len(lines), "lines,", len(stations), "stations,", len(line_stations), "line_stations,", len(transfers), "transfers,", len(todo), "TODO items")


main()
