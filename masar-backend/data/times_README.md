# Travel times sheet (`times_template.csv`)

One row per segment: each pair of consecutive stations on a line, in travel order. 129 rows. Fill in the empty columns while timing the trip, then send the sheet back so the times can be loaded into the database.

## Columns

**line**
The name of the line the segment belongs to, for example "Line 1". Line 3 has two branches, so it appears as two lines that share the stretch from Adly Mansour to Kit-kat.

**line_group**
The family a line belongs to. The two branches of Line 3 share the group "Line 3", and a change between them is not a transfer.

**seq**
The position of the segment's second station on the line (2 means "from stop 1 to stop 2"). Use it to keep the rows in travel order; do not change it.

**from_station_en**
The station where the segment starts, in English. If OpenStreetMap has no English name for a station, the Arabic name is shown instead.

**to_station_en**
The station where the segment ends, in English. The time you write is for travelling from the "from" station to this one.

**min_from_prev**
The travel time in minutes from the "from" station to the "to" station, from the doors closing to the doors opening, not counting waiting on the platform. Write a number, decimals allowed (for example 2.5), and leave it empty if you did not measure it.

**method**
How the time was obtained. Write exactly one of: `measured` (you timed it yourself), `timetable` (it comes from an official timetable) or `estimate` (it was calculated, not observed). Put the details, such as "stopwatch on the train", in `notes`.

**measured_by**
The name of the team member who took the measurement. This lets us ask them if a value looks wrong.

**date**
The day the measurement was taken, written as YYYY-MM-DD (for example 2026-12-27). Times can change, so we need to know how old a value is.

**notes**
Anything else worth knowing, such as "rush hour", "train waited at the station" or "not sure of the station order". Leave it empty if there is nothing to add.

## Tips

- One direction is enough. A segment's time is used for travel in both directions.
- The shared Adly Mansour to Kit-kat stretch of Line 3 appears under both branches. Time it once and write the same value in both rows.
- Time several trips on the same segment and write the average, and say so in `notes`.
- Do not add, delete or reorder rows or rename columns. Open the file in Excel or Google Sheets and save it as CSV (UTF-8).

## Transfers sheet (`transfers_template.csv`)

One row per interchange (A to B is enough, B to A is the same walk). To measure `walk_min`, start a stopwatch when you step off the train at `from_station` and stop it when you stand on the platform at `to_station`, walking at a normal pace, and write the whole minutes. The other columns work as above: `method` is `measured`, `timetable` or `estimate`, and `notes` says anything unusual such as stairs, crowds or a closed passage.
