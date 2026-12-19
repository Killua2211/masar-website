"""Geocoding (Photon) and walking routes (OpenRouteService), called from the server only.

The key is read from the ORS_API_KEY environment variable and is never returned or printed.
Results are cached and each IP address is rate limited. Only the standard library is used.
"""
import json
import os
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
        "q": q, "limit": config.SEARCH_LIMIT * 2, "bbox": f"{west},{south},{east},{north}",
        "lat": config.CAIRO_LAT, "lon": config.CAIRO_LON, "location_bias_scale": 0.3})
    if lang:
        params += "&lang=" + lang
    request = urllib.request.Request(config.PHOTON_URL + "?" + params, headers={"User-Agent": "MASAR-student-project/1.0"})
    try:
        data = _fetch_json(request)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        raise GeocoderDown()
    places = parse_photon(data)
    cache_put(key, places, config.GEOCODE_CACHE_S)
    return places


def parse_photon(data):
    """Photon GeoJSON -> a short list of {label, lat, lon}. Anything outside Egypt is dropped."""
    places, seen = [], set()
    for f in (data or {}).get("features", []):
        p, coords = f.get("properties", {}), f.get("geometry", {}).get("coordinates")
        if not coords or p.get("countrycode", "EG") != "EG":
            continue
        name = p.get("name") or " ".join(x for x in (p.get("housenumber"), p.get("street")) if x)
        if not name:
            continue
        parts = [name] + [x for x in (p.get("district"), p.get("city") or p.get("county"), p.get("state")) if x and x != name]
        label = ", ".join(dict.fromkeys(parts))
        for wrong, right in config.PLACE_LABEL_FIXES.items():
            label = label.replace(wrong, right)
        label = ", ".join(dict.fromkeys(x.strip() for x in label.split(",")))  # "Giza, Giza" after a fix -> "Giza"
        # The same label twice is one result (the person cannot tell them apart), wherever the points are.
        key = label.casefold()
        if key in seen:
            continue
        seen.add(key)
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


def walk_route(lat1, lon1, lat2, lon2):
    """Walking route from the router: {distance_m, minutes, geometry}. Raises WalkError."""
    key = ("walk", round(lat1, 5), round(lon1, 5), round(lat2, 5), round(lon2, 5))
    cached = cache_get(key)
    if cached is not None:
        return cached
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
        # 404 / 2010: no walkable road near one of the points. Other codes: the service is unhappy.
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
    cache_put(key, result, config.WALK_CACHE_S)
    return result
