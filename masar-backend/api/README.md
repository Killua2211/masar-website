# MASAR API

FastAPI service that reads the Postgres data (Neon) and finds routes.
Libraries: fastapi, uvicorn, psycopg, psycopg-pool, networkx, pytest (see `../requirements.txt`).

## Files

- `main.py`: the web endpoints, the connection pool and CORS.
- `routing.py`: builds the graph and finds routes. No web or database code. The ETA is in one function, `eta_for_path`.
- `tests/test_routing.py`: tests on a tiny fake network.

## Run locally

From the `masar-backend` folder:

```
pip install -r requirements.txt
export DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
python -m pytest
python -m uvicorn api.main:app --reload
```

Open http://127.0.0.1:8000/docs for the interactive docs. In PowerShell use `$env:DATABASE_URL = "..."`.
The graph is built once at startup. After reloading the data (`load_data.py`), restart the server.

## Endpoints (all public for now)

- `GET /stations?q=sadat`: search by English or Arabic name, max 20 results.
- `GET /lines`: all lines with mode, headway and first/last train.
- `GET /lines/{id}/stations`: the stations of one line in order, with `min_from_prev`.
- `GET /route?from_id=11&to_id=19`: up to 3 alternatives (fastest, fewest transfers, next best). Each has the ordered stations, the line on each leg, `transfers`, `eta_min` and `warnings`.
- `GET /health`: runs `SELECT 1`, so it also wakes the Neon database. Use it before demos.

## How routes are timed

- One graph node per (station, line). Riding to the next stop costs that stop's `min_from_prev`.
- A stop with no `min_from_prev` has no edge. Missing time is never treated as 0.
  If that blocks every route, `/route` returns **422** naming the missing segments.
- Changing between lines of the same `line_group` (the two branches of Line 3) is free and not a transfer.
- A real transfer costs `walk_min` (from `transfers`) plus half the new line's `headway_min`.
  If either is missing it is left out of the total and listed in `warnings`.
- Other errors: 404 unknown station or no connection, 400 same station.

Right now `min_from_prev` is empty in the data, so `/route` returns 422 for every pair until segments are timed in the field.

## CORS

Allowed origins: `http://localhost:5173`, `http://127.0.0.1:5173` and the Vercel site (see `DEFAULT_ORIGINS` in `main.py`).
Add more with the `CORS_ORIGINS` environment variable (comma separated).

## Deploy to Render

The repo root has a `render.yaml` Blueprint (free plan, root directory `masar-backend`). Secrets are not in it: you type `DATABASE_URL` and `CORS_ORIGINS` in the dashboard.

1. Push the repo to GitHub. In Render: New, Web Service, pick the repo.
2. Root directory: `masar-backend`
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn api.main:app --host 0.0.0.0 --port $PORT`
5. Environment variables:
   - `DATABASE_URL`: your Neon connection string (the pooled one is fine).
   - `CORS_ORIGINS`: your Vercel site and any other site, comma separated (optional if it is already in `DEFAULT_ORIGINS`).
6. After deploy, check `https://<your-service>.onrender.com/health`.

Render's free plan sleeps when idle, so the first request after a pause is slow.
