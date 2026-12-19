"""MASAR API. Run from the masar-backend folder:  uvicorn api.main:app --reload

Environment variables:
  DATABASE_URL   Postgres connection string (required)
  CORS_ORIGINS   extra allowed website origins, comma separated (optional)
"""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from . import routing

# Only these websites may call the API from a browser.
DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://masar-website-gwl9sne2h-mohammedanwarabdelnaby-4055.vercel.app",
]
extra = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
ALLOWED_ORIGINS = DEFAULT_ORIGINS + extra


def load_network(pool):
    """Read the tables once and build the routing graph."""
    with pool.connection() as conn:
        lines = conn.execute("SELECT * FROM lines").fetchall()
        stations = conn.execute("SELECT * FROM stations").fetchall()
        line_stations = conn.execute("SELECT * FROM line_stations").fetchall()
        transfers = conn.execute("SELECT * FROM transfers").fetchall()
    return routing.build_network(lines, stations, line_stations, transfers)


@asynccontextmanager
async def lifespan(app: FastAPI):
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    # prepare_threshold=None keeps it working with Neon's pooled connection string.
    pool = ConnectionPool(url, min_size=1, max_size=5, open=False,
                          kwargs={"row_factory": dict_row, "prepare_threshold": None})
    pool.open(wait=True, timeout=30)
    app.state.pool = pool
    app.state.network = load_network(pool)  # graph is built once, at startup
    yield
    pool.close()


app = FastAPI(title="MASAR API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health(request: Request):
    """Runs a trivial query, so calling it also wakes the Neon database."""
    try:
        with request.app.state.pool.connection() as conn:
            conn.execute("SELECT 1")
    except Exception:
        raise HTTPException(503, "Database is not reachable.")
    return {"status": "ok", "database": "ok"}


@app.get("/stations")
def search_stations(request: Request, q: str = Query(min_length=1, max_length=100)):
    """Search by English or Arabic name. Max 20 results."""
    # Escape % and _ so the user's text is matched literally.
    like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    with request.app.state.pool.connection() as conn:
        return conn.execute(
            """SELECT id, name_en, name_ar, lat, lon FROM stations
               WHERE name_en ILIKE %s OR name_ar ILIKE %s
               ORDER BY name_en NULLS LAST, id LIMIT 20""",
            (like, like)).fetchall()


@app.get("/lines")
def list_lines(request: Request):
    with request.app.state.pool.connection() as conn:
        return conn.execute(
            """SELECT id, name_en, name_ar, mode, headway_min, first_train, last_train, line_group
               FROM lines ORDER BY id""").fetchall()


@app.get("/lines/{line_id}/stations")
def line_stations(request: Request, line_id: int):
    with request.app.state.pool.connection() as conn:
        line = conn.execute("SELECT id, name_en, name_ar, mode FROM lines WHERE id = %s", (line_id,)).fetchone()
        if line is None:
            raise HTTPException(404, f"Line {line_id} does not exist.")
        stations = conn.execute(
            """SELECT ls.seq, ls.min_from_prev, s.id, s.name_en, s.name_ar, s.lat, s.lon
               FROM line_stations ls JOIN stations s ON s.id = ls.station_id
               WHERE ls.line_id = %s ORDER BY ls.seq""", (line_id,)).fetchall()
    return {"line": line, "stations": stations}


@app.get("/route")
def route(request: Request, from_id: int, to_id: int):
    """Up to 3 alternatives: the fastest, the fewest transfers, then the next best."""
    if from_id == to_id:
        raise HTTPException(400, "from_id and to_id are the same station.")
    try:
        routes = routing.find_routes(request.app.state.network, from_id, to_id, limit=3)
    except routing.UnknownStation as e:
        raise HTTPException(404, str(e))
    except routing.NoRoute as e:
        raise HTTPException(404, str(e))
    except routing.MissingTimes as e:
        raise HTTPException(422, {"message": e.message, "missing_segments": e.segments})

    warnings = []
    for r in routes:
        for w in r["warnings"]:
            if w not in warnings:
                warnings.append(w)
    return {"from_id": from_id, "to_id": to_id, "routes": routes, "warnings": warnings}
