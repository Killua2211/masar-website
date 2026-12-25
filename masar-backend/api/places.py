"""Geocoding (Photon) and walking routes (OpenRouteService), called from the server only.

The key is read from the ORS_API_KEY environment variable and is never returned or printed.
Results are cached and each IP address is rate limited. Only the standard library is used.
"""
import json
import math
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from . import config


class GeocoderDown(Exception):
    pass


class WalkError(Exception):
    """kind: not_configured, timeout, unavailable, no_route"""

    def __init__(self, kind, status=None, message=None):
        super().__init__(kind)
        self.kind = kind
        self.status = status    # HTTP status the walking service answered with, if any
        self.message = message  # first line of its error message (never contains the key)


class RateLimited(Exception):
    pass


# --------------------------------------------------------------- caching and limits

_lock = threading.Lock()
_cache = {}
_hits = {}


def cache_get(key):
    with _lock:
        item = _cache.get(key)
        if item and item[0] > time.monotonic():
            return item[1]
        _cache.pop(key, None)
    return None


def cache_put(key, value, seconds):
    with _lock:
        if len(_cache) >= config.CACHE_MAX_ENTRIES:
            _cache.pop(next(iter(_cache)))  # drop the oldest entry
        _cache[key] = (time.monotonic() + seconds, value)


def check_rate(name, ip):
    """Sliding window per IP. In memory, so each server instance counts on its own."""
    limit, seconds = config.RATE_LIMITS[name]
    now = time.monotonic()
    with _lock:
        recent = [t for t in _hits.get((name, ip), []) if t > now - seconds]
        if len(recent) >= limit:
            _hits[(name, ip)] = recent
            raise RateLimited()
        recent.append(now)
        _hits[(name, ip)] = recent
        if len(_hits) > 5000:  # forget idle IPs
            for k in [k for k, v in _hits.items() if not v or v[-1] < now - 300]:
                _hits.pop(k, None)


last_limits = {}  # the walking service's rate-limit headers from its latest answer (numbers only, no key)


def _fetch_json(request):
    with urllib.request.urlopen(request, timeout=config.HTTP_TIMEOUT_S) as response:
        _remember_limits(response.headers)
        return json.load(response)


def _remember_limits(headers):
    found = {k.lower(): v for k, v in headers.items() if "ratelimit" in k.lower() or "rate-limit" in k.lower() or k.lower() == "retry-after"}
    if found:
        with _lock:
            last_limits.clear()
            last_limits.update(found)


# -------------------------------------------------------------------- geocoding

def search_places(q, lang="en"):
    """Places in Egypt matching q, Cairo and Giza first. Raises GeocoderDown if Photon fails."""
    q = " ".join(q.split())[:100]
    lang = "en" if lang == "en" else None  # Photon has no Arabic option: other languages get the local names
    key = ("geo", q.lower(), lang)
    cached = cache_get(key)
    if cached is not None:
        return cached
    west, south, east, north = config.EGYPT_BBOX
    params = urllib.parse.urlencode({
        "q": q, "limit": config.SEARCH_LIMIT * 3, "bbox": f"{west},{south},{east},{north}",
        "lat": config.CAIRO_LAT, "lon": config.CAIRO_LON, "location_bias_scale": 0.3})
    if lang:
        params += "&lang=" + lang
    request = urllib.request.Request(config.PHOTON_URL + "?" + params, headers={"User-Agent": "MASAR-student-project/1.0"})
    try:
        data = _fetch_json(request)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        raise GeocoderDown()
    # Many people type a final ه for ة (القاهره, جامعه). Search the corrected spelling too and list it first.
    fixed = re.sub(r"ه(?=\s|$)", "ة", q)
    if fixed != q:
        try:
            better = _fetch_json(urllib.request.Request(request.full_url.replace(
                urllib.parse.urlencode({"q": q}), urllib.parse.urlencode({"q": fixed}), 1), headers=dict(request.header_items())))
            data = {"features": better.get("features", []) + data.get("features", [])}
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            pass  # the spelling as typed still answers
    data = {"features": _named_district(q, request, data) + data.get("features", [])}
    places = parse_photon(data)
    cache_put(key, places, config.GEOCODE_CACHE_S)
    return places


def _is_district(feature, q):
    p = feature.get("properties", {})
    return p.get("osm_key") == "place" and p.get("osm_value") != "house" and (p.get("name") or "").casefold() == q.casefold()


def _named_district(q, request, data):
    """Districts with exactly the typed name, to be listed first. The Cairo bias hides a town or district elsewhere that has the typed name behind Cairo streets named after it
    (Sidi Gaber, in Alexandria). The biased answer may have it far down the list; when it does
    not have it at all, ask once more without the bias."""
    listed = [f for f in data.get("features", []) if _is_district(f, q)]
    if listed:
        return listed
    url = urllib.parse.urlsplit(request.full_url)
    params = [(k, v) for k, v in urllib.parse.parse_qsl(url.query) if k not in ("lat", "lon", "location_bias_scale")]
    plain = urllib.request.Request(urllib.parse.urlunsplit(url._replace(query=urllib.parse.urlencode(params))),
                                   headers=dict(request.header_items()))
    try:
        found = _fetch_json(plain).get("features", [])
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return []
    return [f for f in found if _is_district(f, q)]


def _metres(lat1, lon1, lat2, lon2):
    """Straight-line distance in metres (haversine)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(a))


def is_useful_place(props):
    """Every place with a name of its own, of any kind, and every numbered address. What is left out has neither, so
    it could only be shown as the name of its street."""
    if props.get("name") or props.get("housenumber"):
        return True
    return props.get("osm_key") is None or props.get("osm_value") == "house"


def parse_photon(data):
    """Photon GeoJSON -> a short list of {label, lat, lon}. Anything outside Egypt is dropped."""
    places = []
    for f in (data or {}).get("features", []):
        p, coords = f.get("properties", {}), f.get("geometry", {}).get("coordinates")
        if not coords or p.get("countrycode", "EG") != "EG" or not is_useful_place(p):
            continue
        name = p.get("name") or " ".join(x for x in (p.get("housenumber"), p.get("street")) if x)
        if not name:
            continue
        parts = [name] + [x for x in (p.get("district"), p.get("city") or p.get("county"), p.get("state")) if x and x != name]
        label = ", ".join(dict.fromkeys(parts))
        for wrong, right in config.PLACE_LABEL_FIXES.items():
            label = label.replace(wrong, right)
        label = ", ".join(dict.fromkeys(x.strip() for x in label.split(",")))  # "Giza, Giza" after a fix -> "Giza"
        # The same label within PLACE_DEDUPE_M of an earlier result is the same place. Farther apart it is
        # another place with the same name, and stays.
        lat, lon = coords[1], coords[0]
        if any(q["label"].casefold() == label.casefold() and _metres(lat, lon, q["lat"], q["lon"]) <= config.PLACE_DEDUPE_M
               for q in places):
            continue
        places.append({"label": label, "lat": coords[1], "lon": coords[0]})
        if len(places) >= config.SEARCH_LIMIT:
            break
    return places


# ---------------------------------------------------------------- walking routes

def _first_line(error, api_key):
    """First line of the walking service's error body, with the key removed, for diagnosing failures."""
    try:
        body = error.read(500).decode("utf-8", "replace")
        try:
            data = json.loads(body)
            body = str(data.get("error", {}).get("message") if isinstance(data.get("error"), dict) else data.get("error") or data)
        except ValueError:
            pass
        line = (body.strip().splitlines() or [""])[0]
    except Exception:
        return None
    return line.replace(api_key, "[key]")[:160]


# Optional shared cache of walking results (set by the API when a database is available). It is best effort:
# any error, such as the walk_cache table not existing yet, switches it off for WALK_STORE_RETRY_S and the trip
# is planned as usual from the router.
walk_store = None
_store_off_until = 0.0


def _store(call, *args):
    global _store_off_until
    if walk_store is None or time.monotonic() < _store_off_until:
        return None
    try:
        return getattr(walk_store, call)(*args)
    except Exception:
        _store_off_until = time.monotonic() + config.WALK_STORE_RETRY_S
        return None


def walk_route(lat1, lon1, lat2, lon2, cache=False):
    """Walking route from the router: {distance_m, minutes, geometry}. Raises WalkError.

    Privacy: with cache=False (the default) nothing about these coordinates is kept after the call, neither in
    memory nor in the walk_cache table. Only a walk between two stations may pass cache=True."""
    # Test flag: behave as if the router refused. "1" or "429": rate limited; "401" or "403": key refused or revoked.
    forced = os.environ.get("MASAR_FORCE_WALK_FALLBACK")
    if forced in ("1", "401", "403", "429"):
        raise WalkError("unavailable", 429 if forced == "1" else int(forced), "forced for testing")
    key = ("walk", round(lat1, 5), round(lon1, 5), round(lat2, 5), round(lon2, 5))
    if cache:
        cached = cache_get(key)
        if cached is not None:
            return cached
        stored = _store("get", lat1, lon1, lat2, lon2)
        if stored is not None:
            cache_put(key, stored, config.WALK_CACHE_S)
            return stored
    api_key = os.environ.get("ORS_API_KEY")
    if not api_key:
        raise WalkError("not_configured")
    body = json.dumps({"coordinates": [[lon1, lat1], [lon2, lat2]]}).encode()
    request = urllib.request.Request(config.ORS_URL, data=body, method="POST", headers={
        "Authorization": api_key, "Content-Type": "application/json", "User-Agent": "MASAR-student-project/1.0"})
    try:
        data = _fetch_json(request)
    except urllib.error.HTTPError as e:
        _remember_limits(e.headers)
        # 404 / 2010: no walkable road near one of the points. 429 (busy), 401 and 403 (key refused or revoked) and
        # every other code: the service can't help, so the planner falls back to a distance estimate. The request is
        # made once and never retried: a refused key will not start working a second later.
        raise WalkError("no_route" if e.code in (404, 400) else "unavailable", e.code, _first_line(e, api_key))
    except TimeoutError:
        raise WalkError("timeout")
    except urllib.error.URLError as e:
        raise WalkError("timeout" if isinstance(e.reason, TimeoutError) else "unavailable")
    except (OSError, ValueError):
        raise WalkError("unavailable")
    try:
        feature = data["features"][0]
        summary = feature["properties"]["summary"]
        result = {"distance_m": round(summary["distance"]), "minutes": round(summary["duration"] / 60, 1),
                  "geometry": feature["geometry"]["coordinates"]}
    except (KeyError, IndexError, TypeError):
        raise WalkError("unavailable")
    if cache:
        cache_put(key, result, config.WALK_CACHE_S)
        _store("put", lat1, lon1, lat2, lon2, result)
    return result
