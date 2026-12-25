"""MASAR API. Run from the masar-backend folder:  uvicorn main:app --reload
(the file main.py next to this folder is the Vercel entry point and imports `app` from here)

Environment variables:
  DATABASE_URL   Neon POOLED connection string (required)
  CORS_ORIGINS   extra allowed website origins, comma separated (optional)

Serverless note: nothing is opened at startup. The first request that needs the
database opens ONE connection and the first /route request builds the graph.
Both are kept in memory, so warm requests on the same instance reuse them.
"""
import datetime
import os
import re
import threading
import time
from urllib.parse import unquote

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from . import areas as area_search, config, extras, places, plan as planner, routing

# Only these websites may call the API from a browser.
DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://masar-website-zeta.vercel.app",
]
extra = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
ALLOWED_ORIGINS = DEFAULT_ORIGINS + extra


def load_network(pool):
    """Read the tables once and build the routing graph."""
    with pool.connection() as conn:
        # Load everything. routing.build_network keeps only open lines and stations, and breaks
        # a line's chain at any station that is not open.
        lines = conn.execute("SELECT * FROM lines").fetchall()
        stations = conn.execute("SELECT * FROM stations").fetchall()
        line_stations = conn.execute("SELECT * FROM line_stations").fetchall()
        transfers = conn.execute("SELECT * FROM transfers").fetchall()
    return routing.build_network(lines, stations, line_stations, transfers)


# Per-instance cache: filled on first use, reused while the instance stays warm.
_lock = threading.Lock()
_pool = None
_network = None
_network_at = 0.0
NETWORK_MAX_AGE_S = 600  # rebuild after 10 minutes so data fixes (names, status) show up without a redeploy


def get_pool():
    """One connection per instance. check_connection replaces it if Neon closed it while idle."""
    global _pool
    with _lock:
        if _pool is None:
            url = os.environ.get("DATABASE_URL")
            if not url:
                raise RuntimeError("DATABASE_URL is not set")
            # prepare_threshold=None keeps it working with Neon's pooled connection string.
            _pool = ConnectionPool(url, min_size=1, max_size=1, open=False,
                                   check=ConnectionPool.check_connection,
                                   kwargs={"row_factory": dict_row, "prepare_threshold": None})
            _pool.open(wait=True, timeout=30)
        return _pool


def get_network():
    """Build the route graph on the first /route request, then reuse it."""
    global _network, _network_at
    with _lock:
        cached = _network if time.monotonic() - _network_at < NETWORK_MAX_AGE_S else None
    if cached is None:
        built = load_network(get_pool())
        with _lock:
            _network, _network_at = built, time.monotonic()
        cached = built
    return cached


app = FastAPI(title="MASAR API")

# Sent with every API answer. The API returns only JSON, so nothing may be loaded, framed or sniffed.
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "geolocation=(self)",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
}


async def guard(request: Request, call_next):
    """Reject NUL characters anywhere in the address or query with a 400 (the database cannot store them),
    and add the security headers to every answer."""
    if "\x00" in unquote(request.url.path) or "\x00" in unquote(request.url.query):
        response = JSONResponse({"detail": {"kind": "bad_request", "message": config.BAD_INPUT_EN,
                                            "message_ar": config.BAD_INPUT_AR}}, status_code=400)
    else:
        response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers[name] = value
    return response


app.add_middleware(BaseHTTPMiddleware, dispatch=guard)  # added before CORS, so CORS wraps it and still adds its headers
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class DbWalkStore:
    """Walking results shared between server instances, in the walk_cache table (30-day expiry)."""

    @staticmethod
    def _key(lat1, lon1, lat2, lon2):
        d = config.WALK_STORE_DECIMALS
        return round(lat1, d), round(lon1, d), round(lat2, d), round(lon2, d)

    def get(self, lat1, lon1, lat2, lon2):
        with get_pool().connection() as conn:
            row = conn.execute(
                """SELECT distance_m, minutes, geometry FROM walk_cache
                   WHERE from_lat = %s AND from_lon = %s AND to_lat = %s AND to_lon = %s AND expires_at > now()""",
                self._key(lat1, lon1, lat2, lon2)).fetchone()
        return None if row is None else {"distance_m": row["distance_m"], "minutes": float(row["minutes"]), "geometry": row["geometry"]}

    def put(self, lat1, lon1, lat2, lon2, result):
        with get_pool().connection() as conn:
            conn.execute(
                """INSERT INTO walk_cache (from_lat, from_lon, to_lat, to_lon, distance_m, minutes, geometry)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (from_lat, from_lon, to_lat, to_lon) DO UPDATE
                   SET distance_m = EXCLUDED.distance_m, minutes = EXCLUDED.minutes, geometry = EXCLUDED.geometry,
                       fetched_at = now(), expires_at = now() + interval '30 days'""",
                (*self._key(lat1, lon1, lat2, lon2), result["distance_m"], result["minutes"], Jsonb(result["geometry"])))


places.walk_store = DbWalkStore()


@app.get("/health")
def health():
    """The API is up. Does not touch the database (use /health/db for that)."""
    return {"status": "ok"}


@app.get("/health/db")
def health_db(request: Request):
    """Runs a trivial query, so calling it also wakes the Neon database. Tight limit: it costs a database call."""
    _limit("health_db", request)
    try:
        with get_pool().connection() as conn:
            conn.execute("SELECT 1")
    except Exception:
        raise HTTPException(503, "Database is not reachable.")
    return {"status": "ok", "database": "ok"}


@app.get("/stations")
def search_stations(request: Request, q: str | None = Query(default=None, min_length=1, max_length=100)):
    """With q: search by English or Arabic name (max 20). Without q: every open station
    (used by the website to find the station nearest to the user, in the browser)."""
    _limit("browse", request)
    with get_pool().connection() as conn:
        if q is None:
            stations = conn.execute(
                """SELECT id, name_en, name_ar, lat, lon, status FROM stations
                   WHERE status = 'open' ORDER BY name_en NULLS LAST, id""").fetchall()
        else:
            # Escape % and _ so the user's text is matched literally.
            like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            stations = conn.execute(
                """SELECT id, name_en, name_ar, lat, lon, status FROM stations
                   WHERE status = 'open' AND (name_en ILIKE %s OR name_ar ILIKE %s)
                   ORDER BY name_en NULLS LAST, id LIMIT 20""",
                (like, like)).fetchall()
        _add_lines(conn, stations)
        return stations


def _add_lines(conn, stations):
    """Add "lines" to each station: the lines it is on, so the same name on two lines can be told apart."""
    by_station = {}
    if stations:
        rows = conn.execute(
            """SELECT ls.station_id, l.id, l.name_en, l.name_ar, l.line_group
               FROM line_stations ls JOIN lines l ON l.id = ls.line_id AND l.status = 'open'
               WHERE ls.station_id = ANY(%s) ORDER BY l.id""",
            ([s["id"] for s in stations],)).fetchall()
        for r in rows:
            label_en = r["line_group"] or r["name_en"]
            label_ar = re.sub(r"\s*\(.*\)\s*$", "", r["name_ar"] or "") or None  # "الخط الثالث (…)" -> "الخط الثالث"
            labels = by_station.setdefault(r["station_id"], {})
            labels.setdefault(label_en, {"name_en": label_en, "name_ar": label_ar})
    for st in stations:
        st["lines"] = list(by_station.get(st["id"], {}).values())


_areas = None  # read once, when the first request needs it (a missing file just means no areas)


def get_areas():
    global _areas
    if _areas is None:
        _areas = area_search.load_areas()
    return _areas


@app.get("/areas")
def search_areas(request: Request, q: str = Query(min_length=1, max_length=100)):
    """Team-reviewed areas whose name or alias matches the typed text, each with its open stations."""
    _limit("browse", request)
    matches = area_search.find_areas(get_areas(), q)[:5]
    if not matches:
        return {"areas": []}
    wanted = sorted({i for a in matches for i in a["station_ids"]})
    with get_pool().connection() as conn:
        rows = conn.execute(
            """SELECT id, name_en, name_ar, lat, lon, status FROM stations
               WHERE status = 'open' AND id = ANY(%s) ORDER BY name_en NULLS LAST, id""", (wanted,)).fetchall()
        _add_lines(conn, rows)
    by_id = {r["id"]: r for r in rows}
    out = []
    for a in matches:
        stations = [by_id[i] for i in a["station_ids"] if i in by_id]
        if stations:
            out.append({"area_en": a["area_en"], "area_ar": a["area_ar"], "stations": stations})
    return {"areas": out}


@app.get("/lines")
def list_lines(request: Request):
    _limit("browse", request)
    with get_pool().connection() as conn:
        return conn.execute(
            """SELECT id, name_en, name_ar, mode, headway_min, first_train, last_train, line_group, status
               FROM lines ORDER BY id""").fetchall()


@app.get("/lines/{line_id}/stations")
def line_stations(request: Request, line_id: int):
    _limit("browse", request)
    with get_pool().connection() as conn:
        line = conn.execute("SELECT id, name_en, name_ar, mode FROM lines WHERE id = %s", (line_id,)).fetchone()
        if line is None:
            raise HTTPException(404, f"Line {line_id} does not exist.")
        stations = conn.execute(
            """SELECT ls.seq, ls.min_from_prev, ls.time_method, s.id, s.name_en, s.name_ar, s.lat, s.lon
               FROM line_stations ls JOIN stations s ON s.id = ls.station_id
               WHERE ls.line_id = %s ORDER BY ls.seq""", (line_id,)).fetchall()
    return {"line": line, "stations": stations}


@app.get("/route")
def route(request: Request, from_id: int, to_id: int):
    """Up to 3 alternatives: the fastest, the fewest transfers, then the next best."""
    _limit("route", request)
    if from_id == to_id:
        raise HTTPException(400, "from_id and to_id are the same station.")
    try:
        routes = routing.find_routes(get_network(), from_id, to_id, limit=3)
    except routing.UnknownStation as e:
        raise HTTPException(404, str(e))
    except routing.NotVerified as e:
        raise HTTPException(404, {"kind": "unverified", "message": e.message, "stations": e.stations})
    except routing.NoRoute as e:
        raise HTTPException(404, str(e))
    except routing.MissingTimes as e:
        raise HTTPException(422, {"message": e.message, "missing_segments": e.segments})

    warnings = []
    for r in routes:
        for w in r["warnings"]:
            if w not in warnings:
                warnings.append(w)
    return {"from_id": from_id, "to_id": to_id, "routes": routes, "ranking_is_firm": routing.ranking_is_firm(routes),
            "warnings": warnings}


def _client_ip(request: Request):
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def _limit(name, request):
    try:
        places.check_rate(name, _client_ip(request))
    except places.RateLimited:
        raise HTTPException(429, {"kind": "rate_limited", "message": config.TOO_MANY_EN, "message_ar": config.TOO_MANY_AR})


@app.get("/places")
def find_places(request: Request, q: str = Query(min_length=1, max_length=100), lang: str = "en"):
    """Search places in Egypt (Cairo and Giza first) through Photon. Needs at least 3 characters."""
    _limit("places", request)
    if len(q.strip()) < config.SEARCH_MIN_CHARS:
        raise HTTPException(400, {"kind": "too_short", "message": f"Type at least {config.SEARCH_MIN_CHARS} characters."})
    try:
        return {"places": places.search_places(q, lang)}
    except places.GeocoderDown:
        raise HTTPException(503, {"kind": "search_down", "message": "The place search is not available right now."})


@app.get("/walk-limits")
def walk_limits(request: Request):
    """The walking service's own rate-limit headers (limit, remaining, reset), from one tiny real request.
    Shows quotas only; the key is never part of it."""
    _limit("plan", request)
    try:
        places.walk_route(30.0444, 31.2357, 30.0450, 31.2360)  # about 70 m in central Cairo
    except places.WalkError as e:
        return {"ok": False, "kind": e.kind, "upstream_status": e.status, "limits": dict(places.last_limits)}
    return {"ok": True, "limits": dict(places.last_limits)}


def _end(prefix, station, lat, lon, label):
    if station is not None:
        return {"station_id": station}
    if lat is None or lon is None:
        raise HTTPException(400, {"kind": "bad_request", "message": f"Give {prefix}_station or both {prefix}_lat and {prefix}_lon."})
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise HTTPException(400, {"kind": "bad_request", "message": "Coordinates are out of range."})
    return {"lat": lat, "lon": lon, "label": (label or "")[:150] or None}


class PlanBody(BaseModel):
    """The trip as a JSON body, so coordinates are not part of any URL (URLs end up in server logs)."""
    from_station: int | None = None
    from_lat: float | None = None
    from_lon: float | None = None
    from_label: str | None = None
    to_station: int | None = None
    to_lat: float | None = None
    to_lon: float | None = None
    to_label: str | None = None


class OptionsBody(BaseModel):
    """In a body, not a URL: coordinates must not end up in server logs."""
    from_lat: float = Field(ge=-90, le=90)
    from_lon: float = Field(ge=-180, le=180)
    to_lat: float = Field(ge=-90, le=90)
    to_lon: float = Field(ge=-180, le=180)
    date: datetime.date                      # today in Cairo, sent by the browser
    minute: int = Field(ge=0, lt=1440)       # minutes since Cairo midnight


@app.post("/options")
def other_options(request: Request, body: OptionsBody):
    """Buses, microbuses and national trains for a trip. Needs no database."""
    _limit("options", request)
    return extras.options((body.from_lat, body.from_lon), (body.to_lat, body.to_lon), body.date, body.minute)


@app.post("/plan")
def plan_journey_post(request: Request, body: PlanBody):
    """Door-to-door trip. Preferred form: the coordinates travel in the body."""
    clean = lambda s: s.replace("\x00", "") if s else s
    return plan_journey(request, body.from_station, body.from_lat, body.from_lon, clean(body.from_label),
                        body.to_station, body.to_lat, body.to_lon, clean(body.to_label))


@app.get("/plan", deprecated=True)
def plan_journey(request: Request,
                 from_station: int | None = None, from_lat: float | None = None, from_lon: float | None = None,
                 from_label: str | None = None,
                 to_station: int | None = None, to_lat: float | None = None, to_lon: float | None = None,
                 to_label: str | None = None):
    """Door-to-door: walk (or uncovered leg) + MASAR route + walk. Each end is a station or a point.
    GET is deprecated (coordinates in the URL) and will be removed after the next release; use POST."""
    _limit("plan", request)
    origin = _end("from", from_station, from_lat, from_lon, from_label)
    dest = _end("to", to_station, to_lat, to_lon, to_label)
    if origin.get("station_id") is not None and origin.get("station_id") == dest.get("station_id"):
        raise HTTPException(400, {"kind": "bad_request", "message": "Start and destination are the same station."})

    def walker(lat1, lon1, lat2, lon2):
        return places.walk_route(lat1, lon1, lat2, lon2)

    try:
        return planner.plan(get_network(), origin, dest, walker)
    except planner.OutsideCoverage as e:
        return {"status": "outside_coverage", "end": e.end, "point": e.point,
                "nearest_station": e.station, "distance_m": e.meters}
    except routing.UnknownStation as e:
        raise HTTPException(404, {"kind": "unknown_station", "message": str(e)})
    except routing.NotVerified as e:
        return {"status": "unverified", "message": e.message, "stations": e.stations}
    except routing.NoRoute as e:
        return {"status": "no_route", "message": str(e)}
    except routing.MissingTimes as e:
        return {"status": "missing_times", "message": e.message, "missing_segments": e.segments}
    except places.WalkError as e:
        status = 504 if e.kind == "timeout" else 503
        detail = {"kind": "walk_" + e.kind,
                  "message": "The walking-route service did not answer, so the walking part can't be shown."}
        if e.status:
            detail["upstream_status"] = e.status
            detail["upstream_message"] = e.message
        raise HTTPException(status, detail)
