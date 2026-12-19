# MASAR backend: database

PostgreSQL database for the MASAR journey planner (Cairo and Giza: Metro, monorail, LRT, BRT).
This step covers the database only. There is no API yet.

## Files

- `schema.sql`: creates the tables (`lines`, `stations`, `line_stations`, `transfers`).
- `data/*.csv`: the data. Each file has 3 **sample** rows (names start with `SAMPLE`). Replace them with real data.
- `load_data.py`: loads the CSVs into the database. Safe to run twice (it clears the tables and reloads).
- `validate.py`: checks the data for mistakes.

## Setup

You need Python 3.9+ and a PostgreSQL database.

```
pip install -r requirements.txt
```

The only library is `psycopg` (the Postgres driver).

## Run locally

1. Install PostgreSQL and create a database:
   ```
   createdb masar
   ```
2. Set the connection string (bash shown; in PowerShell use `$env:DATABASE_URL = "..."`):
   ```
   export DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/masar"
   ```
3. Create the tables, load the data, check it:
   ```
   psql "$DATABASE_URL" -f schema.sql
   python load_data.py
   python validate.py
   ```

## Run against a free Neon database

1. Sign up at https://neon.com and create a project (the free plan is enough).
2. On the project dashboard click **Connect** and copy the connection string. It looks like
   `postgresql://user:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`.
3. Set it as `DATABASE_URL` and run the same three commands as above:
   ```
   export DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require"
   psql "$DATABASE_URL" -f schema.sql
   python load_data.py
   python validate.py
   ```
   No `psql`? Paste the contents of `schema.sql` into the Neon **SQL Editor** and run it.

Never commit your connection string. It contains your password.

## Adding real data

Edit the CSV files in `data/` (delete the SAMPLE rows), then run `python load_data.py` and `python validate.py` again.

- `lines.csv`: `mode` must be `metro`, `monorail`, `lrt` or `brt`. Times look like `05:00`.
- `stations.csv`: `lat` and `lon` in decimal degrees.
- `line_stations.csv`: `seq` counts 1, 2, 3 ... along the line. Leave `min_from_prev` empty on the first stop.
- `transfers.csv`: one row per direction (add A to B and B to A).

If a CSV points at a line or station that is missing, `load_data.py` stops and names the file and row. Nothing is changed in the database in that case.

## Updating only statuses

`python apply_status.py` shows what would change (dry run, writes nothing). Add `--apply` to write. It updates only the status and status_source columns from `data/status.csv`. `load_data.py` replaces everything, so do not use it on a database that has values not in the CSVs.

## Importing headways

Fill `data/headways_template.csv` (one row per line, every row needs a source_url, 0 to 15 minutes), then `python import_headways.py data/headways_filled.csv` (dry run) and add `--apply`. The script prints the one ALTER you must run first if `lines.headway_method` and `lines.headway_source` do not exist yet.
