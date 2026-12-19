"""Door-to-door planning: access leg + MASAR route + egress leg. No web or database code here.

Each end is either a station or a point (a searched place). For a point, the nearest open stations by straight-line
distance decide the leg type:
  up to WALK_MAX_M             walking leg from the walking router, counted in the total
  WALK_MAX_M..SHORT_UNCOVERED_MAX_M   "uncovered" leg: the walking time is shown, but not counted in the total
  SHORT_UNCOVERED_MAX_M..UNCOVERED_MAX_M  "uncovered" leg: distance only, no time
  beyond UNCOVERED_MAX_M       outside MASAR coverage: no route
Nothing here ever names a bus line, a microbus line or a fare.
"""
import math

from . import config, routing


class OutsideCoverage(Exception):
    def __init__(self, end, point, station, meters):
        super().__init__(end)
        self.end, self.point, self.station, self.meters = end, point, station, meters


def distance_m(lat1, lon1, lat2, lon2):
    r = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _candidates(net, end, spec):
    """[(station_id, straight_line_m)] to try at this end, nearest first."""
    if "station_id" in spec:
        return [(spec["station_id"], 0.0)]
    ranked = sorted(((distance_m(spec["lat"], spec["lon"], s["lat"], s["lon"]), sid)
                     for sid, s in net.stations.items() if s.get("lat") is not None))
    if not ranked:
        raise routing.NoRoute("There are no open stations.")
    nearest_m, nearest_id = ranked[0]
    if nearest_m > config.UNCOVERED_MAX_M:
        raise OutsideCoverage(end, spec, routing._station(net, nearest_id), round(nearest_m))
    if nearest_m > config.WALK_MAX_M:
        # Nothing is walkable. The untimed "uncovered" leg makes routes from different stations impossible to compare
        # fairly (a farther station would look cheaper), so only the nearest station is used.
        return [(nearest_id, nearest_m)]
    return [(sid, m) for m, sid in ranked if m <= config.WALK_MAX_M][:config.STATIONS_PER_END]


def _access_leg(net, role, spec, station_id, straight_m, walker):
    station = routing._station(net, station_id)
    point = {"lat": spec["lat"], "lon": spec["lon"], "label": spec.get("label")}
    ends = (point, station) if role == "access" else (station, point)
    if straight_m <= config.WALK_MAX_M:
        w = walker(ends[0]["lat"], ends[0]["lon"], ends[1]["lat"], ends[1]["lon"])
        return {"type": "walk", "role": role, "from": ends[0], "to": ends[1], "distance_m": w["distance_m"],
                "straight_line_m": round(straight_m), "minutes": w["minutes"], "time_method": "estimate",
                "geometry": w["geometry"]}
    leg = {"type": "uncovered", "role": role, "from": ends[0], "to": ends[1], "distance_m": round(straight_m),
           "straight_line_m": round(straight_m), "minutes": None, "time_method": None, "geometry": None,
           "walk_estimate_min": None, "label_en": config.UNCOVERED_LABEL_EN, "label_ar": config.UNCOVERED_LABEL_AR}
    if straight_m <= config.SHORT_UNCOVERED_MAX_M:
        # Short enough to walk: show the router's walking time as information. "minutes" stays empty so the
        # total (a lower bound) never includes it.
        w = walker(ends[0]["lat"], ends[0]["lon"], ends[1]["lat"], ends[1]["lon"])
        n = round(w["minutes"])
        leg.update(walk_estimate_min=w["minutes"], time_method="estimate", distance_m=w["distance_m"],
                   text_en=config.UNCOVERED_SHORT_EN.format(n=n), text_ar=config.UNCOVERED_SHORT_AR.format(n=n))
    else:
        leg.update(text_en=config.UNCOVERED_LONG_EN, text_ar=config.UNCOVERED_LONG_AR)
    return leg


def _material_key(route):
    """Routes are the same journey when they board and leave at the same stations and ride the same sequence of
    lines. Which station or row is used for a transfer does not matter."""
    seq = []
    for leg in route["legs"]:
        if leg["type"] in ("walk", "uncovered"):
            continue
        name = leg.get("line_group") or leg["line_id"]
        if not seq or seq[-1] != name:
            seq.append(name)
    return route["stations"][0]["id"], route["stations"][-1]["id"], tuple(seq)


def plan(net, origin, dest, walker, now_lines=None):
    """origin / dest: {"station_id": 5} or {"lat":.., "lon":.., "label":..}. walker(lat1, lon1, lat2, lon2) -> dict.
    Returns a result dict; raises OutsideCoverage, routing errors or whatever the walker raises."""
    starts = _candidates(net, "from", origin)
    ends = _candidates(net, "to", dest)

    found, errors = [], []
    access_cache = {}
    for a_id, a_m in starts:
        for b_id, b_m in ends:
            if a_id == b_id:
                continue
            try:
                masar = routing.find_routes(net, a_id, b_id, limit=config.MAX_ROUTES)
            except (routing.NoRoute, routing.NotVerified, routing.MissingTimes) as e:
                errors.append(e)
                continue
            for m in masar:
                # Boarding at one station only to change at once to a line at a nearby station is never better than
                # walking to that nearby station: skip it (same at the other end).
                if "lat" in origin and len(m["legs"]) > 1 and len(m["legs"][0]["stations"]) == 1:
                    continue
                if "lat" in dest and len(m["legs"]) > 1 and len(m["legs"][-1]["stations"]) == 1:
                    continue
                found.append((a_id, a_m, b_id, b_m, m))
    if not found:
        if errors:
            raise errors[0]
        return {"status": "same_station"}

    routes = []
    for a_id, a_m, b_id, b_m, m in found:
        legs = []
        if "lat" in origin:
            if ("a", a_id) not in access_cache:
                access_cache[("a", a_id)] = _access_leg(net, "access", origin, a_id, a_m, walker)
            legs.append(access_cache[("a", a_id)])
        for leg in m["legs"]:
            line = net.lines[leg["line_id"]]
            legs.append({**leg, "type": leg["mode"], "line_group": line.get("line_group")})
        if "lat" in dest:
            if ("b", b_id) not in access_cache:
                access_cache[("b", b_id)] = _access_leg(net, "egress", dest, b_id, b_m, walker)
            legs.append(access_cache[("b", b_id)])
        walk_min = round(sum(l["minutes"] for l in legs if l["type"] == "walk"), 1)
        uncovered = any(l["type"] == "uncovered" for l in legs)
        reasons = []
        if m["eta_is_lower_bound"]:
            reasons.append("missing_transfer_time")
        if uncovered:
            reasons.append("uncovered_leg")
        warnings = list(m["warnings"])
        if walk_min and config_walk_warning() not in warnings:
            warnings.append(config_walk_warning())
        if uncovered:
            warnings.append(UNCOVERED_WARNING)
        routes.append({
            "eta_min": round(m["eta_min"] + walk_min, 1), "eta_is_lower_bound": bool(reasons),
            "lower_bound_reasons": reasons, "transfers": m["transfers"], "warnings": warnings,
            "breakdown": {"walk_min": walk_min, "masar_min": m["eta_min"], "uncovered_legs": sum(l["type"] == "uncovered" for l in legs)},
            "stations": m["stations"], "legs": legs, "labels": []})

    routes.sort(key=lambda r: (r["eta_min"], r["transfers"]))
    unique, seen = [], set()
    for r in routes:
        k = _material_key(r)
        if k not in seen:
            seen.add(k)
            unique.append(r)

    # A route that rides through the boarding (or exit) station of a route that is at least as fast is dominated:
    # the traveller could simply walk to that station. It is not a real alternative.
    undominated = []
    for r in unique:
        ids = [x["id"] for x in r["stations"]]
        if any(q["eta_min"] <= r["eta_min"] and (q["stations"][0]["id"] in ids[1:] or q["stations"][-1]["id"] in ids[:-1])
               for q in undominated):
            continue
        undominated.append(r)
    unique = undominated

    fastest = unique[0]
    kept = [fastest] + [r for r in unique[1:]
                        if r["eta_min"] <= fastest["eta_min"] * config.ALT_MAX_RATIO
                        and r["eta_min"] - fastest["eta_min"] <= config.ALT_MAX_EXTRA_MIN]
    fewest = min(kept, key=lambda r: (r["transfers"], r["eta_min"]))
    # The fastest route is always kept; the others may have at most one transfer more than the fewest-transfers route.
    kept = [r for r in kept if r is fastest or r["transfers"] - fewest["transfers"] <= config.ALT_MAX_EXTRA_TRANSFERS]
    fastest["labels"].append("fastest")
    fewest["labels"].append("fewest_transfers")
    for r in kept:
        if not r["labels"]:
            r["labels"].append("alternative")
    kept = kept[:config.MAX_ROUTES]

    result = {"status": "ok", "routes": kept, "ranking_is_firm": routing.ranking_is_firm(kept)}
    if len(kept) == 1:
        result["message"] = {"code": "only_one_route", "text_en": config.ONLY_ONE_EN, "text_ar": config.ONLY_ONE_AR}
    return result


UNCOVERED_WARNING = "Part of this trip is not covered by MASAR: the time shown does not include it."


def config_walk_warning():
    return "Walking times are estimates."
