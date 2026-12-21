"""Route finding for MASAR. No database or web code in this file.

The graph has one node per (station, line): "this station, on this line".
Edges:
  ride      travel to the next stop on the same line (cost = min_from_prev)
  branch    change between two lines of the same line_group (cost 0, not a transfer)
  transfer  walk between stations (cost = walk_min + half the new line's headway)

A missing value is never treated as zero for travel time: that edge is left out.
For transfers a missing walk_min or headway_min is left out of the total and
reported in "warnings".
"""
import networkx as nx

TRANSFER_PENALTY = 10_000  # only used to rank "fewest transfers" first


class UnknownStation(Exception):
    pass


class NoRoute(Exception):
    pass


class NotVerified(Exception):
    """The stations are linked, but only through stations that are not open (unverified, planned...)."""

    def __init__(self, stations, message):
        super().__init__(message)
        self.stations = stations
        self.message = message


class MissingTimes(Exception):
    """Stations are connected, but some travel times are missing."""

    def __init__(self, segments, message):
        super().__init__(message)
        self.segments = segments
        self.message = message


class Network:
    def __init__(self):
        self.timed = nx.DiGraph()    # only edges we can time
        self.untimed = nx.DiGraph()  # every edge, used to explain missing times
        self.stations = {}           # id -> station row
        self.lines = {}              # id -> line row
        self.full = nx.DiGraph()     # open lines with ALL their stations, used only to explain "not verified"
        self.all_stations = {}       # id -> station row, including stations that are not open
        self.order = {}              # line id -> station ids in the stored order (seq), open or not


# ---------------------------------------------------------------- building

def build_network(lines, stations, line_stations, transfers):
    """Build the graph from plain dict rows (the same shape as the DB tables)."""
    net = Network()
    net.all_stations = {s["id"]: s for s in stations}
    # Only open lines and open stations are used. A row without a "status" key counts as open
    # (handy for tests); a NULL, unverified, planned or under_construction status does not.
    is_open = lambda row: "status" not in row or row["status"] == "open"
    lines = [l for l in lines if is_open(l)]
    open_stations = {s["id"] for s in stations if is_open(s)}
    net.stations = {s["id"]: s for s in stations if s["id"] in open_stations}
    net.lines = {l["id"]: l for l in lines}
    group = {l["id"]: l.get("line_group") or f"line-{l['id']}" for l in lines}

    def add(u, v, **attrs):
        net.untimed.add_edge(u, v, **attrs)
        if attrs["kind"] != "ride" or attrs["minutes"] is not None:
            net.timed.add_edge(u, v, **attrs)

    def label(station_id):
        s = net.stations[station_id]
        return s.get("name_en") or s.get("name_ar") or str(station_id)

    # Rides along each line.
    by_line = {}
    for ls in line_stations:
        if ls["line_id"] in net.lines:
            by_line.setdefault(ls["line_id"], []).append(ls)
    lines_at = {}  # station id -> line ids
    for line_id, stops in by_line.items():
        stops.sort(key=lambda r: r["seq"])
        net.order[line_id] = [stop["station_id"] for stop in stops]
        for stop in stops:
            if stop["station_id"] not in open_stations:
                continue
            lines_at.setdefault(stop["station_id"], []).append(line_id)
            net.timed.add_node((stop["station_id"], line_id))
            net.untimed.add_node((stop["station_id"], line_id))
        for prev, cur in zip(stops, stops[1:]):
            # The chain breaks at a station that is not open: never join the stations on either side of it.
            if prev["station_id"] not in open_stations or cur["station_id"] not in open_stations:
                continue
            a, b = (prev["station_id"], line_id), (cur["station_id"], line_id)
            minutes = cur["min_from_prev"]  # travel time prev -> cur, same both ways
            method = cur.get("time_method")  # estimate, timetable or measured
            for u, v in ((a, b), (b, a)):
                add(u, v, kind="ride", minutes=minutes, time_method=method, line_id=line_id,
                    from_label=label(u[0]), to_label=label(v[0]))

    # Same station on two lines of one line_group: free change, not a transfer.
    for station_id, line_ids in lines_at.items():
        for l1 in line_ids:
            for l2 in line_ids:
                if l1 != l2 and group[l1] == group[l2]:
                    add((station_id, l1), (station_id, l2), kind="branch")

    # Transfers between stations.
    for t in transfers:
        for l1 in lines_at.get(t["from_station"], []):
            for l2 in lines_at.get(t["to_station"], []):
                u, v = (t["from_station"], l1), (t["to_station"], l2)
                if group[l1] == group[l2]:
                    add(u, v, kind="branch")  # same line_group: no penalty
                else:
                    add(u, v, kind="transfer", walk_min=t["walk_min"],
                        headway_min=net.lines[l2].get("headway_min"),
                        from_label=label(t["from_station"]), to_label=label(t["to_station"]),
                        new_line=net.lines[l2].get("name_en") or str(l2),
                        time_method=t.get("time_method"))
    _build_full(net, line_stations, transfers, group)
    return net


def _build_full(net, line_stations, transfers, group):
    """Same links, but ignoring station status. Never used for routes, only to explain why none was found."""
    full, at = net.full, {}
    by_line = {}
    for ls in line_stations:
        if ls["line_id"] in net.lines:
            by_line.setdefault(ls["line_id"], []).append(ls)
    for line_id, stops in by_line.items():
        stops.sort(key=lambda r: r["seq"])
        for stop in stops:
            at.setdefault(stop["station_id"], []).append(line_id)
            full.add_node((stop["station_id"], line_id))
        for prev, cur in zip(stops, stops[1:]):
            a, b = (prev["station_id"], line_id), (cur["station_id"], line_id)
            full.add_edge(a, b)
            full.add_edge(b, a)
    for station_id, line_ids in at.items():
        for l1 in line_ids:
            for l2 in line_ids:
                if l1 != l2 and group[l1] == group[l2]:
                    full.add_edge((station_id, l1), (station_id, l2))
    for t in transfers:
        for l1 in at.get(t["from_station"], []):
            for l2 in at.get(t["to_station"], []):
                full.add_edge((t["from_station"], l1), (t["to_station"], l2))


# --------------------------------------------------------------------- ETA

WALK_ESTIMATE_WARNING = "Walking times between stations are estimates."


def edge_minutes(attrs):
    """Minutes for one edge, plus warnings about values that were left out."""
    kind = attrs["kind"]
    if kind == "ride":
        return attrs["minutes"], []
    if kind != "transfer":  # branch, start, end
        return 0, []
    minutes, warnings = 0.0, []
    where = f"{attrs['from_label']} -> {attrs['to_label']}"
    if attrs["walk_min"] is None:
        warnings.append(f"Walking time missing for the transfer {where}: left out of the ETA.")
    else:
        minutes += attrs["walk_min"]
        if attrs.get("time_method") == "estimate":
            warnings.append(WALK_ESTIMATE_WARNING)
    if attrs["headway_min"] is None:
        warnings.append(f"Headway missing for {attrs['new_line']}: waiting time at {attrs['to_label']} left out of the ETA.")
    else:
        minutes += attrs["headway_min"] / 2
    return minutes, warnings


ESTIMATE_WARNING = "Travel times on this route are estimates."
WALK_ESTIMATE_WARNING = "Walking times between stations are estimates."


def eta_for_path(graph, path):
    """The ETA function. path = list of nodes. Returns (eta_min, transfers, warnings)."""
    total, transfers, warnings = 0.0, 0, []
    uses_estimate = False
    for u, v in zip(path, path[1:]):
        attrs = graph[u][v]
        minutes, warns = edge_minutes(attrs)
        total += minutes
        if attrs["kind"] == "transfer":
            transfers += 1
        if attrs["kind"] == "ride" and attrs.get("time_method") == "estimate":
            uses_estimate = True
        for w in warns:
            if w not in warnings:
                warnings.append(w)
    if uses_estimate:
        warnings.append(ESTIMATE_WARNING)
    return round(total, 1), transfers, warnings


# ------------------------------------------------------------------ search

def _weight_fastest(u, v, attrs):
    return edge_minutes(attrs)[0]


def _weight_fewest(u, v, attrs):
    extra = TRANSFER_PENALTY if attrs["kind"] == "transfer" else 0
    return edge_minutes(attrs)[0] + extra


def _with_ends(graph, from_id, to_id):
    g = graph.copy()
    for node in graph.nodes:
        if node[0] == from_id:
            g.add_edge("START", node, kind="start")
        if node[0] == to_id:
            g.add_edge(node, "END", kind="end")
    return g


def _missing_segments(net, from_id, to_id):
    """If the stations are connected when times are ignored, return the untimed
    segments that block the timed route (fewest missing segments first)."""
    g = _with_ends(net.untimed, from_id, to_id)
    if "START" not in g or "END" not in g:
        return None

    def w(u, v, d):
        return 1 if d["kind"] == "ride" and d["minutes"] is None else 0.001

    try:
        path = nx.shortest_path(g, "START", "END", weight=w)
    except nx.NetworkXNoPath:
        return None
    segments, seen = [], set()
    for u, v in zip(path, path[1:]):
        d = g[u][v]
        if d["kind"] == "ride" and d["minutes"] is None:
            key = (d["line_id"], frozenset((u[0], v[0])))
            if key not in seen:
                seen.add(key)
                segments.append({"line_id": d["line_id"], "from": d["from_label"], "to": d["to_label"]})
    return segments


def _unverified_between(net, from_id, to_id):
    """Names of the not-open stations on the best link between the two stations, or [] if they are not linked at all."""
    g = net.full
    g = g.copy()
    for node in net.full.nodes:
        if node[0] == from_id:
            g.add_edge("START", node)
        if node[0] == to_id:
            g.add_edge(node, "END")
    if "START" not in g or "END" not in g:
        return []

    def w(u, v, d):
        return 1 + (100 if v != "END" and v[0] not in net.stations else 0)

    try:
        path = nx.shortest_path(g, "START", "END", weight=w)
    except nx.NetworkXNoPath:
        return []
    names, seen = [], set()
    for node in path[1:-1]:
        sid = node[0]
        if sid not in net.stations and sid not in seen:
            seen.add(sid)
            row = net.all_stations.get(sid, {})
            names.append(row.get("name_en") or row.get("name_ar") or str(sid))
    return names


def find_routes(net, from_id, to_id, limit=3):
    if from_id not in net.stations:
        raise UnknownStation(f"Station {from_id} does not exist.")
    if to_id not in net.stations:
        raise UnknownStation(f"Station {to_id} does not exist.")

    g = _with_ends(net.timed, from_id, to_id)
    try:
        if "START" not in g or "END" not in g:
            raise nx.NetworkXNoPath
        fastest = nx.shortest_path(g, "START", "END", weight=_weight_fastest)
    except nx.NetworkXNoPath:
        segments = _missing_segments(net, from_id, to_id)
        if segments:
            names = "; ".join(
                f"{s['from']} -> {s['to']} on {net.lines[s['line_id']]['name_en']}" for s in segments)
            raise MissingTimes(
                segments,
                f"No route can be timed: travel time (min_from_prev) is missing for: {names}.")
        blocked = _unverified_between(net, from_id, to_id)
        if blocked:
            raise NotVerified(blocked, "Some stations between these two aren't verified yet: " + ", ".join(blocked) + ".")
        raise NoRoute("There is no connection between these two stations.")

    candidates = [("fastest", fastest),
                  ("fewest_transfers", nx.shortest_path(g, "START", "END", weight=_weight_fewest))]
    # More alternatives: next-best routes by time (looked at only up to a cap).
    for i, path in enumerate(nx.shortest_simple_paths(g, "START", "END", weight=_weight_fastest)):
        if i >= 60:
            break
        candidates.append(("alternative", path))

    results, seen = [], {}
    for label_, path in candidates:
        nodes = path[1:-1]
        key = _route_key(net, g, nodes)
        if key in seen:
            if label_ != "alternative":
                seen[key]["labels"].append(label_)
            continue
        if len(results) >= limit:
            continue
        result = _describe(net, g, path, label_)
        seen[key] = result
        results.append(result)
    return results


def _route_key(net, g, nodes):
    """Two routes are the same journey when they pass the same stations in the same order and ride the same
    lines (branches of one line_group count as one line). Which transfer row or branch hop is used does not matter."""
    stations = []
    for station_id, _ in nodes:
        if not stations or stations[-1] != station_id:
            stations.append(station_id)
    rides = set()
    for a, b in zip(nodes, nodes[1:]):
        if g[a][b]["kind"] == "ride":
            line = net.lines[a[1]]
            rides.add(line.get("line_group") or a[1])
    return tuple(stations), frozenset(rides)


def is_lower_bound(graph, path):
    """True when a transfer on the path has no walk time or no headway, so the real trip takes at least the ETA."""
    for u, v in zip(path, path[1:]):
        d = graph[u][v]
        if d["kind"] == "transfer" and (d["walk_min"] is None or d["headway_min"] is None):
            return True
    return False


def ranking_is_firm(routes):
    """False when the two best routes are less than 1 minute apart and either one is only a lower bound:
    then "fastest" is not a firm result."""
    if len(routes) < 2:
        return True
    a, b = routes[0], routes[1]
    close = abs(a["eta_min"] - b["eta_min"]) < 1
    return not (close and (a["eta_is_lower_bound"] or b["eta_is_lower_bound"]))


def _station_ref(net, station_id):
    s = net.all_stations.get(station_id) or net.stations[station_id]
    return {"id": station_id, "name_en": s.get("name_en"), "name_ar": s.get("name_ar")}


def leg_direction(net, line_id, station_ids):
    """"forward" if the stations are in the stored order of the line, "backward" if reversed, None for fewer than 2."""
    order = net.order.get(line_id, [])
    at = [order.index(i) for i in station_ids if i in order]
    if len(at) < 2 or at[0] == at[-1]:
        return None
    return "forward" if at[-1] > at[0] else "backward"


def leg_toward(net, line_id, station_ids):
    """The last station of the line in the direction of travel, as shown on the platform signs: [station, ...].
    Normally one. Lines in the same line_group that share these stations in the same direction run trains too, so a
    ride that stays on the shared stretch (Line 3 up to Kit Kat) is served by the trains of every branch and lists
    each branch's last station. A ride that goes beyond the shared stretch is on one branch: one station."""
    direction = leg_direction(net, line_id, station_ids)
    if direction is None:
        return []
    group = net.lines[line_id].get("line_group") or f"line-{line_id}"
    out = []
    for other_id in sorted(net.lines):
        if (net.lines[other_id].get("line_group") or f"line-{other_id}") != group:
            continue
        order = net.order.get(other_id, [])
        if any(i not in order for i in station_ids) or leg_direction(net, other_id, station_ids) != direction:
            continue
        end = order[-1] if direction == "forward" else order[0]
        if end not in out:
            out.append(end)
    return [_station_ref(net, i) for i in out]


def _short_name(line):
    """The name a rider says: "Line 3", not "Line 3 (Adly Mansour - Cairo University branch)"."""
    import re
    en = line.get("line_group") or line.get("name_en")
    ar = re.sub(r"\s*\(.*?\)", "", line.get("name_ar") or "").strip() or line.get("name_ar")
    return en, ar


def _describe(net, g, path, label_):
    nodes = path[1:-1]
    eta, transfers, warnings = eta_for_path(g, path)

    legs, stations = [], []
    for i, (station_id, line_id) in enumerate(nodes):
        if not stations or stations[-1] != station_id:
            stations.append(station_id)
        if i == 0 or legs[-1]["line_id"] != line_id or g[nodes[i - 1]][nodes[i]]["kind"] != "ride":
            change = None
            if i > 0:
                d = g[nodes[i - 1]][nodes[i]]
                change = {"type": d["kind"]}
                if d["kind"] == "transfer":
                    change["walk_min"] = d["walk_min"]
                    change["walk_method"] = d.get("time_method")
                    change["wait_min"] = None if d["headway_min"] is None else d["headway_min"] / 2
            line = net.lines[line_id]
            legs.append({"line_id": line_id, "line_name": line["name_en"], "line_name_ar": line.get("name_ar") or None, "mode": line["mode"],
                         "type": line["mode"], "change_from_previous": change, "minutes": 0, "time_method": None,
                         "stations": [_station(net, station_id)], "_methods": set()})
        else:
            ride = g[nodes[i - 1]][nodes[i]]
            legs[-1]["stations"].append(_station(net, station_id))
            legs[-1]["minutes"] = round(legs[-1]["minutes"] + ride["minutes"], 1)
            legs[-1]["_methods"].add(ride.get("time_method"))

    # A leg's time_method is the one method of its segments, or "mixed" if they differ.
    for leg in legs:
        ids = [x["id"] for x in leg["stations"]]
        leg["direction"] = leg_direction(net, leg["line_id"], ids)
        leg["toward"] = leg_toward(net, leg["line_id"], ids)
        leg["line_short_en"], leg["line_short_ar"] = _short_name(net.lines[leg["line_id"]])
        methods = leg.pop("_methods")
        leg["time_method"] = (next(iter(methods)) if len(methods) == 1 else "mixed") if methods else None

    return {"labels": [label_], "eta_min": eta, "eta_is_lower_bound": is_lower_bound(g, path),
            "transfers": transfers, "warnings": warnings,
            "stations": [_station(net, s) for s in stations], "legs": legs}


def _station(net, station_id):
    s = net.stations[station_id]
    return {"id": station_id, "name_en": s.get("name_en"), "name_ar": s.get("name_ar"),
            "lat": s.get("lat"), "lon": s.get("lon")}
