# Transport data feeds (GTFS)

Downloaded 2026-12-25 with `python scripts/fetch_gtfs.py`. `cairo_bus.zip`, `alex_bus.zip` and `enr_rail.zip` are read by `api/extras.py` (`POST /options`). Nothing is loaded into the database.
The other feeds are not used yet.

| File | What is in it | Source | Licence | Valid until |
|---|---|---|---|---|
| `enr_rail.zip` | National railway: 35 routes, 651 stations, 823 trips with stop times | https://github.com/salahalshafey/egypt-rail-map (unofficial, checked against enr.gov.eg 9-10 Nov 2026) | ODbL 1.0 | 2027-12-31 |
| `cairo_bus.zip` | Greater Cairo buses, minibuses, microbuses: 984 routes, 2,936 stops, headways, fares | Transport for Cairo, via Mobility Database mdb-3355 | CC BY-NC-SA 2.0 | 2028-12-31 |
| `cairo_metro.zip` | Cairo Metro: 3 routes, headways, fares | Transport for Cairo, via Mobility Database mdb-3354 | CC BY-NC-SA 2.0 | 2028-12-31 |
| `alex_bus.zip` | Alexandria microbuses and buses: 104 routes, 441 stops, headways; surveyed 2022, English names only, no fares | Transport for Cairo open data, https://data.transportforcairo.com/data/alexandria/gtfs-for-public-transport/ (downloaded 2026-12-26) | CC BY 4.0 | ended 2023-12-30, used anyway and labelled 2022 |
| `port_said.zip` (not in git) | Port Said buses: 13 routes, 678 stops | Mobility Database mdb-3459 | none stated | **expired 2025-12-31** |
| `nowras_coaches.zip` (not in git) | Nowras coaches, Upper Egypt to Cairo: 83 routes, fares | Mobility Database mdb-3720 (the operator's own feed) | none stated | 2027-12-31 |

"Valid until" is the calendar end date the feed declares. It does not mean the times are still right.

Attribution: © Transport for Cairo; © OpenStreetMap contributors, egypt-rail-data contributors, GeoNames, Sekka project.

**CC BY-NC-SA** allows non-commercial use only, with attribution, and anything built from the data has to be shared under
the same licence.

## Not collected

- Alexandria trams and the Abu Qir line are not in the Alexandria feed.
- Other cities and other intercity coach companies: no open feed found.
