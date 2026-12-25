"""Door-to-door planning: access leg + MASAR route + egress leg. No web or database code here.

Each end is either a station or a point (a searched place). For a point, the nearest open stations by straight-line
distance decide the leg type:
  up to WALK_MAX_M             walking leg from the walking router, counted in the total
  WALK_MAX_M..SHORT_UNCOVERED_MAX_M   "uncovered" leg: the walking time is shown, but not counted in the total
  SHORT_UNCOVERED_MAX_M..UNCOVERED_MAX_M  "uncovered" leg: distance only, no time
  beyond UNCOVERED_MAX_M       outside MASAR coverage: no route
Beyond LONG_DISTANCE_M the end is in another part of Egypt: the route goes through the station by Cairo's main railway
station. If both ends are that far, the trip does not touch MASAR: no route.
Nothing here ever names a bus line, a microbus line or a fare.
"""
import logging
import math

from . import config, places, routing


log = logging.getLogger("masar.plan")
KEY_REFUSED = (401, 403)


def _once_refused(walker):
    """Wrap the walking router for ONE trip. After it answers 401 or 403 (key refused or revoked) it is not asked again
    for the rest of the trip: every later walk goes straight to the distance estimate. One log line, status only:
    never coordinates or places."""
    refused = []

    def walk(*args, **kwargs):
        if refused:
            raise places.WalkError("unavailable", refused[0], "skipped for the rest of this trip")
        try:
            return walker(*args, **kwargs)
        except places.WalkError as e:
            if e.status in KEY_REFUSED:
                refused.append(e.status)
                log.warning("walking router answered %s; not asking it again for the rest of this trip", e.status)
            raise
    return walk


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
    if nearest_m > config.LONG_DISTANCE_M:
        gateway = [(sid, m) for m, sid in ranked if net.stations[sid].get("name_en") == config.GATEWAY_STATION_NAME]
        if gateway:
            return gateway
    if nearest_m > config.WALK_MAX_M:
        # Nothing is walkable. The untimed "uncovered" leg makes routes from different stations impossible to compare
        # fairly (a farther station would look cheaper), so only the nearest station is used.
        return [(nearest_id, nearest_m)]
    return [(sid, m) for m, sid in ranked if m <= config.WALK_MAX_M][:config.STATIONS_PER_END]


def _direct_m(net, origin, dest):
    """The straight-line distance between two places when going to and from the network is at least that far: MASAR
    can only make such a trip longer. None when it may help, or when an end is a station."""
    if "lat" not in origin or "lat" not in dest:
        return None
    nearest = [min((distance_m(p["lat"], p["lon"], s["lat"], s["lon"]) for s in net.stations.values()
                    if s.get("lat") is not None), default=None) for p in (origin, dest)]
    if None in nearest:
        return None
    direct = distance_m(origin["lat"], origin["lon"], dest["lat"], dest["lon"])
    return direct if sum(nearest) >= direct else None


def _walk(walker, ends, straight_m):
    """Walking distance and time from the router. If the router is busy or down (429, 5xx, timeout), estimate from the
    straight-line distance instead and say so. Returns (distance_m, minutes, geometry, estimated_from_distance)."""
    try:
        coords = (ends[0]["lat"], ends[0]["lon"], ends[1]["lat"], ends[1]["lon"])
        # Only a walk between two stations may be remembered. A walk that starts or ends at a place the person
        # typed or at their position is used for this one answer and kept nowhere.
        w = walker(*coords, cache=True) if all("id" in end for end in ends) else walker(*coords)
        return w["distance_m"], w["minutes"], w["geometry"], False
    except places.WalkError as e:
        if e.kind not in ("timeout", "unavailable"):
            raise
        distance = straight_m * config.ROAD_FACTOR
        minutes = round(distance / config.WALK_M_PER_MIN + config.WALK_EXTRA_MIN, 1)
        return round(distance), minutes, None, True


def _access_leg(net, role, spec, station_id, straight_m, walker):
    """The leg between a searched place and a station. The straight line decides whether the router is called at all
    (over SHORT_UNCOVERED_MAX_M it is not); then the walking distance decides the type:
      up to WALK_MAX_M              walk (counted in the total)
      up to SHORT_UNCOVERED_MAX_M   uncovered, with the walking time and the short-ride text (not counted)
      more                          uncovered, bus text, no walking time"""
    station = routing._station(net, station_id)
    point = {"lat": spec["lat"], "lon": spec["lon"], "label": spec.get("label")}
    ends = (point, station) if role == "access" else (station, point)
    base = {"role": role, "from": ends[0], "to": ends[1], "straight_line_m": round(straight_m), "estimated_from_distance": False}
    if straight_m <= config.SHORT_UNCOVERED_MAX_M:
        distance, minutes, geometry, estimated = _walk(walker, ends, straight_m)
        base["estimated_from_distance"] = estimated
        if distance <= config.WALK_MAX_M:
            return {**base, "type": "walk", "distance_m": distance, "minutes": minutes, "time_method": "estimate",
                    "geometry": geometry}
        if distance <= config.SHORT_UNCOVERED_MAX_M:
            n = round(minutes)
            return {**base, "type": "uncovered", "distance_m": distance, "minutes": None, "time_method": "estimate",
                    "geometry": None, "walk_estimate_min": minutes,
                    "label_en": config.UNCOVERED_LABEL_EN, "label_ar": config.UNCOVERED_LABEL_AR,
                    "text_en": config.UNCOVERED_SHORT_EN.format(n=n), "text_ar": config.UNCOVERED_SHORT_AR.format(n=n)}
    if straight_m > config.LONG_DISTANCE_M:
        text_en, text_ar = ((config.LONG_DISTANCE_TO_EN, config.LONG_DISTANCE_TO_AR) if role == "access"
                            else (config.LONG_DISTANCE_FROM_EN, config.LONG_DISTANCE_FROM_AR))
    else:
        text_en, text_ar = config.UNCOVERED_LONG_EN, config.UNCOVERED_LONG_AR
    # Too far to walk (by the straight line, or by the router's walking distance): the bus text, and no walking time.
    return {**base, "type": "uncovered", "distance_m": round(straight_m), "minutes": None, "time_method": None,
            "geometry": None, "walk_estimate_min": None,
            "label_en": config.UNCOVERED_LABEL_EN, "label_ar": config.UNCOVERED_LABEL_AR,
            "text_en": text_en, "text_ar": text_ar}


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
    walker = _once_refused(walker)
    direct = _direct_m(net, origin, dest)
    if direct is not None:
        return {"status": "direct", "distance_m": round(direct)}
    starts = _candidates(net, "from", origin)
    ends = _candidates(net, "to", dest)

    # The station asked for is one of those next to the other end: go straight there, on foot or by road. No MASAR ride.
    for role, point, other, near in (("access", origin, dest, starts), ("egress", dest, origin, ends)):
        if "lat" in point and "station_id" in other:
            for station_id, straight_m in near:
                if station_id == other["station_id"]:
                    return _station_only(net, role, point, station_id, straight_m, walker)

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
        if any(l.get("estimated_from_distance") for l in legs):
            warnings.append(config.WALK_FALLBACK_WARNING)
        routes.append({
            "eta_min": round(m["eta_min"] + walk_min, 1), "eta_is_lower_bound": bool(reasons),
            "lower_bound_reasons": reasons, "transfers": m["transfers"], "warnings": warnings,
            "breakdown": {"walk_min": walk_min, "masar_min": m["eta_min"], "uncovered_legs": sum(l["type"] == "uncovered" for l in legs)},
            "stations": m["stations"], "legs": legs, "labels": []})

    # Routes with an untimed uncovered leg cannot be compared fairly with fully covered ones. If any route is fully
    # covered, only those are kept; if none is, only the routes through the nearest station at each end.
    def uncovered_count(r):
        return sum(l["type"] == "uncovered" for l in r["legs"])
    if any(uncovered_count(r) == 0 for r in routes):
        routes = [r for r in routes if uncovered_count(r) == 0]
    else:
        # Past walking distance every candidate is equally "the" station (one, or the gateway's rows).
        def allowed(cands):
            return {sid for sid, _ in cands} if cands[0][1] > config.WALK_MAX_M else {cands[0][0]}
        same = [r for r in routes if ("lat" not in origin or r["stations"][0]["id"] in allowed(starts))
                and ("lat" not in dest or r["stations"][-1]["id"] in allowed(ends))]
        routes = same or routes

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


def _station_only(net, role, spec, station_id, straight_m, walker):
    """A trip that is just the way between a place and its nearby station: one walk or "uncovered" leg."""
    leg = _access_leg(net, role, spec, station_id, straight_m, walker)
    uncovered = leg["type"] == "uncovered"
    walk_min = 0 if uncovered else leg["minutes"]
    warnings = [UNCOVERED_WARNING] if uncovered else [config_walk_warning()]
    if leg["estimated_from_distance"]:
        warnings.append(config.WALK_FALLBACK_WARNING)
    route = {"eta_min": walk_min, "eta_is_lower_bound": uncovered,
             "lower_bound_reasons": ["uncovered_leg"] if uncovered else [], "transfers": 0, "warnings": warnings,
             "breakdown": {"walk_min": walk_min, "masar_min": 0, "uncovered_legs": int(uncovered)},
             "stations": [routing._station(net, station_id)], "legs": [leg], "labels": ["fastest"]}
    return {"status": "ok", "routes": [route], "ranking_is_firm": True}


UNCOVERED_WARNING = "Part of this trip is not covered by MASAR: the time shown does not include it."


def config_walk_warning():
    return "Walking times are estimates."
