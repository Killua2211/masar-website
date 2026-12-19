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
    name_ar     TEXT,
    mode        TEXT NOT NULL CHECK (mode IN ('metro', 'monorail', 'lrt', 'brt')),
    -- headway_min, first_train, last_train may be empty (NULL) until a source gives them
    headway_min REAL CHECK (headway_min > 0),  -- minutes between vehicles
    first_train TIME,
    last_train  TIME,
    headway_method TEXT CHECK (headway_method IN ('measured', 'timetable', 'estimate')),  -- where headway_min came from
    headway_source TEXT,  -- link to the source of headway_min
    line_group  TEXT,  -- optional: lines that share a name (e.g. two branches of Line 3)
    -- status: open / under_construction / planned. Empty (NULL) = not checked yet. Routing uses only 'open'. unverified = listed in OSM but operating status not confirmed.
    status        TEXT CHECK (status IN ('open', 'under_construction', 'planned', 'unverified')),
    status_source TEXT
);

-- One row per physical station.
CREATE TABLE stations (
    id      INTEGER PRIMARY KEY,
    name_en TEXT,  -- may be empty (NULL) when the source has no English name
    name_ar TEXT,  -- may be empty (NULL) when the source has no Arabic name
    lat     DOUBLE PRECISION NOT NULL,
    lon     DOUBLE PRECISION NOT NULL,
    alias_en TEXT,  -- other English name, e.g. 'Knowledge City' for New Obour (Al-Maarefa)
    -- status: open / under_construction / planned. Empty (NULL) = not checked yet. Routing uses only 'open'. unverified = listed in OSM but operating status not confirmed.
    status        TEXT CHECK (status IN ('open', 'under_construction', 'planned', 'unverified')),
    status_source TEXT
);

-- Which stations a line stops at, in order (seq = 1, 2, 3 ...).
-- min_from_prev = travel minutes from the previous stop (NULL for the first stop, or when not known yet).
-- time_method = where that number came from: estimate, timetable or measured (NULL when min_from_prev is NULL).
CREATE TABLE line_stations (
    line_id       INTEGER NOT NULL REFERENCES lines(id),
    station_id    INTEGER NOT NULL REFERENCES stations(id),
    seq           INTEGER NOT NULL CHECK (seq >= 1),
    min_from_prev REAL CHECK (min_from_prev >= 0),
    time_method   TEXT CHECK (time_method IN ('estimate', 'timetable', 'measured')),
    PRIMARY KEY (line_id, seq)
);

-- Walking links between two stations (e.g. changing between lines).
CREATE TABLE transfers (
    from_station INTEGER NOT NULL REFERENCES stations(id),
    to_station   INTEGER NOT NULL REFERENCES stations(id),
    walk_min     REAL CHECK (walk_min >= 0),  -- minutes, may have decimals; empty (NULL) until timed
    time_method  TEXT CHECK (time_method IN ('estimate', 'timetable', 'measured')),  -- NULL when walk_min is NULL
    PRIMARY KEY (from_station, to_station)
);

-- Indexes so searching stations by name is fast.
CREATE INDEX idx_stations_name_en ON stations (name_en);
CREATE INDEX idx_stations_name_ar ON stations (name_ar);

-- Speeds up "which lines stop at this station?"
CREATE INDEX idx_line_stations_station ON line_stations (station_id);
