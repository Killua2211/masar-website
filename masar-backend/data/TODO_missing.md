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
