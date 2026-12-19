# MASAR API

FastAPI service that reads the Postgres data (Neon) and finds routes.
Libraries: fastapi, psycopg, psycopg-pool, networkx (`../requirements.txt`), plus uvicorn and pytest for local work (`../requirements-dev.txt`).

## Files

- `main.py`: the web endpoints, the lazy connection and graph cache, and CORS. (`../main.py` is the Vercel entry point; it only imports `app` from here.)
- `routing.py`: builds the graph and finds routes. No web or database code. The ETA is in one function, `eta_for_path`.
- `tests/test_routing.py`: tests on a tiny fake network.

## Run locally

From the `masar-backend` folder:

```
pip install -r requirements-dev.txt
export DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
python -m pytest
python -m uvicorn main:app --reload
```

Open http://127.0.0.1:8000/docs for the interactive docs. In PowerShell use `$env:DATABASE_URL = "..."`.
The first database call opens one connection and the first `/route` builds the graph; both stay in memory while the instance is warm. After reloading the data (`load_data.py`), restart the server (on Vercel, redeploy).

## Endpoints (all public for now)

- `GET /stations?q=sadat`: search by English or Arabic name, max 20 results.
- `GET /lines`: all lines with mode, headway and first/last train.
- `GET /lines/{id}/stations`: the stations of one line in order, with `min_from_prev`.
- `GET /route?from_id=11&to_id=19`: up to 3 alternatives (fastest, fewest transfers, next best). Each has the ordered stations, the line on each leg (with its `time_method`: estimate, timetable, measured or mixed), `transfers`, `eta_min` and `warnings`. If any segment is an estimate, a warning says so.
- `GET /health`: runs `SELECT 1`, so it also wakes the Neon database. Use it before demos.

## How routes are timed

- One graph node per (station, line). Riding to the next stop costs that stop's `min_from_prev`.
- A stop with no `min_from_prev` has no edge. Missing time is never treated as 0.
  If that blocks every route, `/route` returns **422** naming the missing segments.
- Changing between lines of the same `line_group` (the two branches of Line 3) is free and not a transfer.
- A real transfer costs `walk_min` (from `transfers`) plus half the new line's `headway_min`.
  If either is missing it is left out of the total and listed in `warnings`.
- Other errors: 404 unknown station or no connection, 400 same station.

Times: `min_from_prev` is filled for lines 1 to 4 with estimates (`time_method = estimate`). The monorail has no times yet, so `/route` returns 422 for it.

## CORS

Allowed origins: `http://localhost:5173`, `http://127.0.0.1:5173` and the Vercel site (see `DEFAULT_ORIGINS` in `main.py`).
Add more with the `CORS_ORIGINS` environment variable (comma separated).

## Deploy to Vercel (a separate project from the website)

Files: `../main.py` (entry point), `../vercel.json`, `../requirements.txt`, `../.python-version`.

1. In Vercel: Add New, Project, import the `masar-website` repo again (a second project).
2. Project name: `masar-api`. **Root Directory: `masar-backend`**. Framework Preset: FastAPI (or Other if it is not offered).
3. Environment Variables:
   - `DATABASE_URL`: your Neon **pooled** connection string (the host contains `-pooler`).
   - `CORS_ORIGINS`: your website address(es), comma separated, with `https://` and no trailing slash.
4. Deploy. Then open `https://<project>.vercel.app/health`. It should return `{"status":"ok","database":"ok"}`.

Each cold start opens a new database connection, and Neon may need a moment to wake. `/health` runs `SELECT 1`, so open it before a demo.
