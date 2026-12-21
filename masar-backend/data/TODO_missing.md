# Missing data

Values no source gave. Nothing here was guessed.

- Station 61 (مترو النزهة): English name missing in OSM. Add `name:en` or check the operator's station list. https://www.openstreetmap.org/node/7559205785
- Station 79 (Sudan): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077161277
- Station 80 (Imbaba): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077189581
- Station 81 (Al-Bohy): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077189570
- Station 82 (Al-Kawmeiah): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077391794
- Station 83 (Ring Road): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077274203
- Line 3, seq 29, station 84: OSM marks this stop as exit-only. Check whether it is open for boarding.
- Possible interchange to check by hand: stations 68 (Stadium) and 90 (Cairo Stadium Monorail Station) are 156 m apart but have different names, so no transfer was created.
- lines.first_train / last_train (all lines): not stated for any line on Wikipedia. Check the operator's site https://www.cairometro.gov.eg (Egyptian Company for Metro Management and Operation) or its social pages. For the monorail, check the operator's page or the monorail's social pages.
- lines.headway_min (lines 2 to 5): not stated on Wikipedia's line pages. Time it in the field or check the operator.
- lines.headway_min (line 1): left empty on purpose. Wikipedia's Line 1 page says "a frequency of 2.5 minutes" (https://en.wikipedia.org/wiki/Line_1_(Cairo_Metro)), while a summary of the main Cairo Metro page (https://en.wikipedia.org/wiki/Cairo_Metro) seemed to say a headway of 3.5 to 4 minutes. Fill it in only when a source states it clearly.
- line_stations.min_from_prev: filled from data/times_template.csv where it has a time (estimates for lines 1 to 4). Rows still empty need field timing.
- transfers.walk_min (all rows): not published. Time it in the field.
- Lines 3 and 4 share the Adly Mansour to Kit-kat stretch, because the schema holds one ordered list per line.
- Monorail station status: https://en.wikipedia.org/wiki/Cairo_Monorail says the East Nile line is open (since 6 May 2026) and lists its 22 stations, but gives no status per station, and OSM has no status tags on them. All 22 are loaded as open. Check each station on the operator's page.
- West Nile monorail (planned, 13 stations): Wikipedia (https://en.wikipedia.org/wiki/Cairo_Monorail) lists New October, Industrial Zone, Sadat, Sixth of October City Authority, Engineers Association, Nile University, Hyper One, Cairo-Alexandria Desert Road, Mansouriya, Mariouteya, Ring Road, Bashteel and Nile Valley, with no estimated operation date. The line and stations are not in the database yet (no coordinates collected), so no status rows exist. Download them from OSM before adding `planned` rows.
- LRT operating status not confirmed (only Adly Mansour, Badr, Arts and Culture City and New Obour / Knowledge City are reported open, https://www.elbalad.news/7127581): El-Obour (check whether this is the "New Obour" station), Future, El-Shorouk, New Heliopolis, Industrial Park, Capital Airport, Hadayek al-Assema, El-Robaiky. Do not mark these open until confirmed. The LRT is also not loaded in the database yet.
- LRT travel times: no published end-to-end time. Needs one timed end-to-end ride before any min_from_prev can be filled.
- BRT: nothing loaded and no status rows. Phase 1 must first be confirmed against the State Information Service and Cairo360 articles, then the confirmed stop list can be loaded.
- East Nile monorail times are estimates (scaled to 70 min end to end). Time the monorail end to end once (Cairo Stadium to Justice City) to replace the estimate.
- Arts & Culture City: time the walk between the monorail station and the LRT station (OSM places them about 630 m apart). transfers.walk_min is empty for this pair.
- LRT: verify the eight unverified stations (El-Obour, Future, El-Shorouk, New Heliopolis, Industrial Park, Capital Airport, Hadayek al-Assema, El-Robaiky) from an official map or operator page, then change their status.

## Open items (not done yet, and where to find each)
- Headways loaded 2026-12-21 (data/lines.csv, applied with apply_headways.py): Line 1 = 4, Line 2 = 3 (published 2.45 to 3), Line 3 rows 3 and 4 = 13. Peak figures and ranges: data/headways_notes.md. Line 3 note, also in headway_source: 13 min = published branch headway (off-peak); at the shared trunk trains run every 6.5 min, so waits there are overstated by about 3 min. Peak: 9 (branch), 4.5 (trunk). Still missing: monorail and LRT headways, and first_train / last_train for all lines.
- BRT: not loaded. Confirm Phase 1 first against the State Information Service (https://www.sis.gov.eg) and Cairo360 articles, then send the confirmed stop list. Needs line, stations, status, times.
- LRT: eight stations still unverified (El-Obour, Future, El-Shorouk, New Heliopolis, Industrial Park, Capital Airport, Hadayek al-Assema, El-Robaiky). Check an official LRT map or the operator's page, then update status.csv and run apply_status.py. Until then no LRT trip can be routed.
- Metro headways (lines 1 to 4): loaded, see the first item above. Old note kept for reference: waiting time was left out of the ETA. Look at the Egyptian Company for Metro Management and Operation (https://www.cairometro.gov.eg) or time trains in the field. Line 1 has two conflicting figures on Wikipedia (2.5 min vs 3.5 to 4 min), so do not use either without the operator.
- Monorail and LRT headways: same, from the operator or the field.
