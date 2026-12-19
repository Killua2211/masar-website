-- MASAR database schema (PostgreSQL)
-- Run with: psql "$DATABASE_URL" -f schema.sql
-- Safe to run more than once: it drops and recreates the tables.

DROP TABLE IF EXISTS transfers;
DROP TABLE IF EXISTS line_stations;
DROP TABLE IF EXISTS stations;
DROP TABLE IF EXISTS lines;

-- One row per transit line (e.g. Metro Line 1).
CREATE TABLE lines (
    id          INTEGER PRIMARY KEY,
    name_en     TEXT NOT NULL,
    name_ar     TEXT NOT NULL,
    mode        TEXT NOT NULL CHECK (mode IN ('metro', 'monorail', 'lrt', 'brt')),
    headway_min INTEGER NOT NULL CHECK (headway_min > 0),  -- minutes between vehicles
    first_train TIME NOT NULL,
    last_train  TIME NOT NULL
);

-- One row per physical station.
CREATE TABLE stations (
    id      INTEGER PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    lat     DOUBLE PRECISION NOT NULL,
    lon     DOUBLE PRECISION NOT NULL
);

-- Which stations a line stops at, in order (seq = 1, 2, 3 ...).
-- min_from_prev = travel minutes from the previous stop (NULL for the first stop).
CREATE TABLE line_stations (
    line_id       INTEGER NOT NULL REFERENCES lines(id),
    station_id    INTEGER NOT NULL REFERENCES stations(id),
    seq           INTEGER NOT NULL CHECK (seq >= 1),
    min_from_prev INTEGER CHECK (min_from_prev >= 0),
    PRIMARY KEY (line_id, seq)
);

-- Walking links between two stations (e.g. changing between lines).
CREATE TABLE transfers (
    from_station INTEGER NOT NULL REFERENCES stations(id),
    to_station   INTEGER NOT NULL REFERENCES stations(id),
    walk_min     INTEGER NOT NULL CHECK (walk_min >= 0),
    PRIMARY KEY (from_station, to_station)
);

-- Indexes so searching stations by name is fast.
CREATE INDEX idx_stations_name_en ON stations (name_en);
CREATE INDEX idx_stations_name_ar ON stations (name_ar);

-- Speeds up "which lines stop at this station?"
CREATE INDEX idx_line_stations_station ON line_stations (station_id);
