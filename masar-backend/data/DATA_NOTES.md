# Data notes

Work in progress. Modes done so far: metro (lines 1 to 3) and monorail.
Rebuild the CSVs with `python scripts/build_data.py` (uses the saved files in `data/raw/`, no network).
Missing values are listed in `TODO_missing.md`. Nothing was guessed.

## Sources

- OpenStreetMap through Overpass (one request per mode, saved in `data/raw/`): station positions, names and order along each route.
- https://en.wikipedia.org/wiki/Line_1_(Cairo_Metro), .../Line_2_(Cairo_Metro), .../Line_3_(Cairo_Metro), .../Cairo_Metro: headways and opening hours (none stated clearly, see below).
- https://en.wikipedia.org/wiki/Cairo_Monorail: monorail line status and station list (last edited 18 November 2026 per its footer).

## Loaded

- Metro: lines 1, 2 and two branches of Line 3 (lines 3 and 4, `line_group` "Line 3"). 89 stations.
- Monorail: East Nile line (line 5), 22 stations. Wikipedia says it is open ("The line was open to the public on May 6, 2026.").
- 10 transfer rows (5 interchanges, both directions), found by shared name within 500 m or any two stations within 150 m.

## Special cases

- Exit-only stop: the last stop of Line 3 (Rod El Farag Axis station, OSM node 11495591794) is tagged `stop_exit_only` in OSM. It is loaded as the last stop of line 3. Check whether passengers can board there.
- Line 3 branches: Adly Mansour to Kit-kat is shared by lines 3 and 4. Line 3 splits at Kit-kat towards Rod El Farag Axis and towards Cairo University.
- Line 1 headway: left empty. Wikipedia's Line 1 page says 2.5 minutes, a summary of the Cairo Metro page seemed to say 3.5 to 4. See `TODO_missing.md`.

## Not loaded (monorail), with source

- West Nile monorail line (6th of October line, 13 stations): not open. Source: https://en.wikipedia.org/wiki/Cairo_Monorail says "It's currently further delayed, with no estimated operation date." It has no OSM route, so it has no rows.
- Cairo Airport "MiniMetro" (OSM relations 11728293 and 11728294, tagged `route=monorail`, 4 stops: TB1, Car Park, Air Mall, TB2 & TB3): not loaded. Its status could not be confirmed: the Wikipedia page https://en.wikipedia.org/wiki/Cairo_International_Airport does not describe it in the part that was read. It is also an airport shuttle, not part of the city network. Check its status and decide whether MASAR should include it.

## Check by hand

- Monorail station status: Wikipedia gives the line status but no per-station status, and OSM has no status tags. All 22 East Nile stations are loaded as open.
- Wikipedia's own figures disagree on the monorail: the infobox says 33 stations (22 + 13 = 35 on the page), and the lengths differ between the lead and the body.
- Possible interchange not created: Stadium (metro Line 3) and Cairo Stadium Monorail Station are 156 m apart, just over the 150 m rule and with different names.
- Missing Arabic names (Line 3: Sudan, Imbaba, Al-Bohy, Al-Kawmeiah, Ring Road) and one missing English name (Nozha, Line 3).
- First and last train times and all headways except possibly Line 1 are empty for every line.

## Status loading

Statuses are applied with `apply_status.py` (update-only). Metro lines 1-3 and their stations are open (applied). Monorail, LRT and BRT statuses wait for confirmation.
