"""Buses, microbuses and national trains, read from the GTFS files in data/gtfs (see SOURCES.md there).

Separate from the metro planner: it needs no database, and a failure here leaves /plan working.
Bus times come from how often a route runs, so they are estimates. Train times are the published timetable.
"""
import csv
import datetime
import io
import math
import threading
import zipfile
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "gtfs"
WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

BUS_WALK_M = 1000        # farthest stop from either end, straight line
BUS_CHANGE_M = 250       # farthest walk between two stops when changing
BUS_CHANGE_MIN = 3
BUS_OPTIONS = 3
RAIL_NEAR_M = 30_000     # farthest railway station from either end
RAIL_STATIONS = 3        # nearest stations tried at each end
RAIL_MIN_TRIP_M = 15_000  # shorter trips are not a case for the national railway
RAIL_CHANGE_MIN = 10
RAIL_OPTIONS = 3
# Alexandria's Abu Qir branch (El Mamora to Abu Qir) has been closed for its rebuild as a metro since 2024, but the
# timetable copy still lists it.
RAIL_CLOSED_STOPS = {"51400", "51500", "51600", "51700"}


def distance_m(a, b):
    """Straight line in metres between two (lat, lon)."""
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def walk_min(metres):
    return metres * 1.3 / 80  # same estimate as the metro planner: roads are longer than a straight line


def _rows(z, name):
    if name not in z.namelist():
        return []
    return csv.DictReader(io.TextIOWrapper(z.open(name), encoding="utf-8-sig"))


def _minutes(hms):
    h, m, s = hms.split(":")
    return int(h) * 60 + int(m) + int(s) / 60


def _calendar(z):
    return {c["service_id"]: ([c[d] == "1" for d in WEEKDAYS], c["start_date"], c["end_date"]) for c in _rows(z, "calendar.txt")}


def _runs(calendar, service, date):
    days, start, end = calendar.get(service, (None, "", ""))
    return bool(days) and start <= date.strftime("%Y%m%d") <= end and days[date.weekday()]


# ---------------------------------------------------------------- bus and microbus

class BusNetwork:
    def __init__(self, path, surveyed=None):
        """surveyed: the year of a one-off survey. Its calendar has run out, so only the weekdays are used and every
        result carries the year, for the page to say how old it is."""
        self.surveyed = surveyed
        with zipfile.ZipFile(path) as z:
            self.calendar = _calendar(z)
            if surveyed:
                self.calendar = {k: (days, "00000000", "99999999") for k, (days, _, _) in self.calendar.items()}
            ar = defaultdict(dict)  # (table, field) -> record id or original text -> Arabic
            for t in _rows(z, "translations.txt"):
                if t["language"] == "ar":
                    ar[(t["table_name"], t["field_name"])][t["record_id"] or t["field_value"]] = t["translation"]

            def arabic(table, field, record_id, value):
                found = ar[(table, field)]
                return found.get(record_id) or found.get(value) or value

            self.stops = {s["stop_id"]: {"at": (float(s["stop_lat"]), float(s["stop_lon"])), "name_en": s["stop_name"],
                                         "name_ar": arabic("stops", "stop_name", s["stop_id"], s["stop_name"])}
                          for s in _rows(z, "stops.txt")}
            agencies = {a["agency_id"]: a["agency_name"] for a in _rows(z, "agency.txt")}
            prices = {f["fare_id"]: float(f["price"]) for f in _rows(z, "fare_attributes.txt")}
            fares = {f["route_id"]: prices.get(f["fare_id"]) for f in _rows(z, "fare_rules.txt")}
            routes = {}
            for r in _rows(z, "routes.txt"):
                name = lambda field: arabic("routes", field, r["route_id"], r[field])
                agency = agencies.get(r["agency_id"], "")
                routes[r["route_id"]] = {
                    "number_en": r["route_short_name"].strip(), "number_ar": name("route_short_name").strip(),
                    "name_en": r["route_long_name"], "name_ar": name("route_long_name"),
                    "operator_en": agency, "operator_ar": arabic("agency", "agency_name", r["agency_id"], agency),
                    "fare_egp": fares.get(r["route_id"])}

            times = defaultdict(list)
            for s in _rows(z, "stop_times.txt"):
                times[s["trip_id"]].append((int(s["stop_sequence"]), s["stop_id"], _minutes(s["arrival_time"])))
            windows = defaultdict(list)
            for f in _rows(z, "frequencies.txt"):
                windows[f["trip_id"]].append((_minutes(f["start_time"]), _minutes(f["end_time"]), int(f["headway_secs"]) / 60))
            patterns = {}
            for t in _rows(z, "trips.txt"):
                stops = sorted(times.get(t["trip_id"], []))
                if len(stops) < 2 or t["trip_id"] not in windows:
                    continue
                ids = tuple(s[1] for s in stops)
                p = patterns.get((t["route_id"], ids))
                if p is None:
                    p = patterns[(t["route_id"], ids)] = {"route": routes[t["route_id"]], "stops": ids,
                                                          "offsets": [s[2] - stops[0][2] for s in stops], "windows": []}
                p["windows"] += [(t["service_id"], *w) for w in windows[t["trip_id"]]]

        self.patterns = list(patterns.values())
        self.at_stop = defaultdict(list)  # stop id -> [(pattern number, position)]
        for n, p in enumerate(self.patterns):
            for i, stop in enumerate(p["stops"]):
                self.at_stop[stop].append((n, i))
        self.grid = defaultdict(list)
        for sid, s in self.stops.items():
            self.grid[self._cell(s["at"])].append(sid)

    @staticmethod
    def _cell(at):
        return int(at[0] * 100), int(at[1] * 100)  # about 1 km

    def near(self, at, metres):
        """{stop id: metres} for stops within `metres`."""
        reach = int(metres / 900) + 1
        row, col = self._cell(at)
        found = {}
        for r in range(row - reach, row + reach + 1):
            for c in range(col - reach, col + reach + 1):
                for sid in self.grid.get((r, c), ()):
                    d = distance_m(at, self.stops[sid]["at"])
                    if d <= metres:
                        found[sid] = d
        return found

    def headway(self, pattern, date, minute):
        """Minutes between departures at this time of day, or None when the route is not running."""
        found = [h for service, start, end, h in pattern["windows"]
                 if start <= minute < end and _runs(self.calendar, service, date)]
        return min(found) if found else None

    def options(self, origin, dest, date, minute):
        starts, ends = self.near(origin, BUS_WALK_M), self.near(dest, BUS_WALK_M)
        if not starts or not ends:
            return []
        running = {}

        def headway(n):
            if n not in running:
                running[n] = self.headway(self.patterns[n], date, minute)
            return running[n]

        # Best way to reach each stop with one ride from the origin, and to reach the destination from each stop.
        out, back = {}, {}
        for near_stops, table, forward in ((starts, out, True), (ends, back, False)):
            for stop, metres in near_stops.items():
                for n, i in self.at_stop.get(stop, ()):
                    every = headway(n)
                    if every is None:
                        continue
                    p = self.patterns[n]
                    for j in (range(i + 1, len(p["stops"])) if forward else range(i)):
                        ride = abs(p["offsets"][j] - p["offsets"][i])
                        cost = walk_min(metres) + every / 2 + ride
                        leg = (cost, metres, n, i if forward else j, j if forward else i, ride, every)
                        other = p["stops"][j]
                        legs = table.setdefault(other, {})
                        if n not in legs or cost < legs[n][0]:
                            legs[n] = leg

        found = {}  # route numbers used -> (total, legs, change walk)

        def keep(total, legs, change_m):
            # What the rider would do: two routes with the same kind of vehicle and the same stops are one option.
            key = tuple((self.patterns[l[2]]["route"]["number_en"], self.stops[self.patterns[l[2]]["stops"][l[3]]]["name_en"],
                         self.stops[self.patterns[l[2]]["stops"][l[4]]]["name_en"]) for l in legs)
            if key not in found or total < found[key][0]:
                found[key] = (total, legs, change_m)

        for stop, metres in ends.items():  # one ride
            for leg in out.get(stop, {}).values():
                keep(leg[0] + walk_min(metres), [leg], 0)
        best_first = {stop: min(legs.values()) for stop, legs in out.items()}
        for stop, first in best_first.items():  # one change
            for other, change_m in self.near(self.stops[stop]["at"], BUS_CHANGE_M).items():
                for second in back.get(other, {}).values():
                    if second[2] != first[2]:
                        keep(first[0] + walk_min(change_m) + BUS_CHANGE_MIN + second[0], [first, second], change_m)

        ranked = sorted(found.values(), key=lambda f: f[0])
        direct = distance_m(origin, dest)
        result = []
        for total, legs, change_m in ranked:
            if total >= walk_min(direct) or (result and total > result[0]["total_min"] * 1.5):
                break
            result.append(self._describe(total, legs, change_m, starts, ends))
            if len(result) == BUS_OPTIONS:
                break
        return result

    def _describe(self, total, legs, change_m, starts, ends):
        out = []
        for _, _, n, i, j, ride, every in legs:
            p = self.patterns[n]
            board, alight = self.stops[p["stops"][i]], self.stops[p["stops"][j]]
            out.append({**p["route"], "board_en": board["name_en"], "board_ar": board["name_ar"],
                        "alight_en": alight["name_en"], "alight_ar": alight["name_ar"], "stops": j - i,
                        "ride_min": round(ride), "every_min": max(1, round(every))})
        first, last = self.patterns[legs[0][2]], self.patterns[legs[-1][2]]
        return {"total_min": round(total), "legs": out, "surveyed": self.surveyed, "change_walk_m": round(change_m),
                "walk_to_m": round(starts[first["stops"][legs[0][3]]]), "walk_from_m": round(ends[last["stops"][legs[-1][4]]])}


# ---------------------------------------------------------------- national railway

class RailNetwork:
    def __init__(self, path):
        with zipfile.ZipFile(path) as z:
            self.calendar = _calendar(z)
            self.stops = {}
            for s in _rows(z, "stops.txt"):
                latin, _, quality = s.get("stop_desc", "").partition("|")
                self.stops[s["stop_id"]] = {"at": (float(s["stop_lat"]), float(s["stop_lon"])),
                                            "name_en": latin.strip() or s["stop_name"], "name_ar": s["stop_name"],
                                            "approximate": "low" in quality}
            for closed in RAIL_CLOSED_STOPS:
                self.stops.pop(closed, None)
            times = defaultdict(list)
            for s in _rows(z, "stop_times.txt"):
                if s["stop_id"] in RAIL_CLOSED_STOPS:
                    continue
                times[s["trip_id"]].append((int(s["stop_sequence"]), s["stop_id"],
                                            _minutes(s["arrival_time"]), _minutes(s["departure_time"])))
            self.trips = [{"number": t["trip_short_name"], "toward": t["trip_headsign"], "service": t["service_id"],
                           "calls": [c[1:] for c in sorted(times[t["trip_id"]])]}
                          for t in _rows(z, "trips.txt") if len(times.get(t["trip_id"], [])) > 1]

    def near(self, at):
        ranked = sorted((distance_m(at, s["at"]), sid) for sid, s in self.stops.items())
        return {sid: d for d, sid in ranked[:RAIL_STATIONS] if d <= RAIL_NEAR_M}

    def _day(self, date):
        """Trips around `date`, with times in minutes from its midnight (yesterday's trips can still be running)."""
        for shift in (-1, 0, 1):
            day = date + datetime.timedelta(days=shift)
            for trip in self.trips:
                if _runs(self.calendar, trip["service"], day):
                    yield trip, shift * 1440

    def options(self, origin, dest, date, minute):
        if distance_m(origin, dest) < RAIL_MIN_TRIP_M:
            return []
        starts, ends = self.near(origin), self.near(dest)
        for shared in set(starts) & set(ends):  # a station cannot serve both ends
            (starts if starts[shared] > ends[shared] else ends).pop(shared)
        if not starts or not ends:
            return []
        # Time to get to the station: about 2 minutes a kilometre by road, plus 10 to buy a ticket and find the platform.
        ready = {sid: minute + d / 500 + 10 for sid, d in starts.items()}
        day = list(self._day(date))

        direct = []
        for trip, shift in day:
            boarded = None
            for stop, arrive, depart in trip["calls"]:
                if boarded and stop in ends:
                    direct.append([self._leg(trip, boarded[0], stop, boarded[1], arrive + shift)])
                    break
                if stop in ready and ready[stop] <= depart + shift < ready[stop] + 1440:
                    boarded = (stop, depart + shift)  # the last start station this train calls at
        direct.sort(key=lambda j: (j[0]["depart"], j[0]["arrive"]))
        journeys, seen = [], set()
        for j in direct:
            if j[0]["number"] not in seen:
                seen.add(j[0]["number"])
                journeys.append(j)
        journeys = journeys[:RAIL_OPTIONS]
        if not journeys:
            changed = self._with_changes(day, ready, ends)
            journeys = [changed] if changed else []
        return [self._describe(j, starts, ends) for j in journeys]

    def _leg(self, trip, board, alight, depart, arrive):
        return {"number": trip["number"], "toward_ar": trip["toward"], "board": board, "alight": alight,
                "depart": depart, "arrive": arrive}

    def _with_changes(self, day, ready, ends):
        """Earliest arrival with up to two changes (connection scan)."""
        connections = []
        for n, (trip, shift) in enumerate(day):
            for (a, _, depart), (b, arrive, _) in zip(trip["calls"], trip["calls"][1:]):
                connections.append((depart + shift, arrive + shift, a, b, n))
        connections.sort()
        best = dict(ready)  # stop -> earliest time a train can be taken there
        how, boarded = {}, {}  # stop -> legs to get there; trip -> (legs before, board stop, time)
        for depart, arrive, a, b, n in connections:
            if depart > min(ready.values()) + 2 * 1440:
                break
            if n not in boarded:
                if best.get(a, 1e9) > depart or len(how.get(a, ())) > 2:
                    continue
                boarded[n] = (how.get(a, []), a, depart)
            before, board, left = boarded[n]
            if arrive + RAIL_CHANGE_MIN < best.get(b, 1e9):
                best[b] = arrive + RAIL_CHANGE_MIN
                how[b] = before + [self._leg(day[n][0], board, b, left, arrive)]
        reached = [(how[s][-1]["arrive"], len(how[s]), s) for s in ends if s in how]
        return how[min(reached)[2]] if reached else None

    def _describe(self, legs, starts, ends):
        def clock(minute):
            minute = int(round(minute))
            return {"time": f"{minute // 60 % 24:02d}:{minute % 60:02d}", "day": minute // 1440}

        out = []
        for leg in legs:
            a, b = self.stops[leg["board"]], self.stops[leg["alight"]]
            out.append({"number": leg["number"], "toward_ar": leg["toward_ar"],
                        "board_en": a["name_en"], "board_ar": a["name_ar"], "alight_en": b["name_en"], "alight_ar": b["name_ar"],
                        "depart": clock(leg["depart"]), "arrive": clock(leg["arrive"])})
        first, last = legs[0]["board"], legs[-1]["alight"]
        return {"legs": out, "duration_min": round(legs[-1]["arrive"] - legs[0]["depart"]),
                "to_station_m": round(starts[first]), "from_station_m": round(ends[last]),
                "approximate_location": self.stops[first]["approximate"] or self.stops[last]["approximate"]}


# ---------------------------------------------------------------- loading

_lock = threading.Lock()
_loaded = {}


BUS_FEEDS = (("cairo_bus.zip", None), ("alex_bus.zip", 2022))  # (file, survey year when the calendar is over)


def _network(cls, name, *args):
    with _lock:
        if name not in _loaded:
            _loaded[name] = cls(DATA / name, *args)  # read once per server instance
        return _loaded[name]


def options(origin, dest, date, minute):
    """origin, dest: (lat, lon). date: the Cairo date. minute: minutes since Cairo midnight."""
    buses = [_network(BusNetwork, name, year) for name, year in BUS_FEEDS]
    found = [o for net in buses for o in net.options(origin, dest, date, minute)]  # the cities do not overlap
    # Nothing now but something at 9 in the morning: the page says "not at this hour", not "there is no bus".
    return {"bus": found, "bus_later": not found and any(net.options(origin, dest, date, 9 * 60) for net in buses),
            "train": _network(RailNetwork, "enr_rail.zip").options(origin, dest, date, minute)}
