# Missing data

Values no source gave. Nothing here was guessed.

- Station 61 (مترو النزهة): English name missing in OSM. Add `name:en` or check the operator's station list. https://www.openstreetmap.org/node/7559205785
- Station 79 (Sudan): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077161277
- Station 80 (Imbaba): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077189581
- Station 81 (Al-Bohy): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077189570
- Station 82 (Al-Kawmeiah): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077391794
- Station 83 (Ring Road): Arabic name missing in OSM. Check the operator's Arabic station list. https://www.openstreetmap.org/node/9077274203
- Line 3, seq 29, station 84: OSM marks this stop as exit-only. Check whether it is open for boarding.
- lines.first_train / last_train (lines 1-4): not stated for any line on Wikipedia. Check the operator's site https://www.cairometro.gov.eg (Egyptian Company for Metro Management and Operation) or its social pages.
- lines.headway_min (lines 2-4): not stated on Wikipedia's line pages. Time it in the field or check the operator.
- lines.headway_min (line 1): Wikipedia's Line 1 page says a frequency of 2.5 minutes (https://en.wikipedia.org/wiki/Line_1_(Cairo_Metro)), but the column is a whole number, and the Cairo Metro page seems to say 3.5 to 4 minutes. Left empty until you confirm.
- line_stations.min_from_prev (all rows): not published. Time it in the field.
- transfers.walk_min (all rows): not published. Time it in the field.
- Lines 3 and 4 share the Adly Mansour to Kit-kat stretch, because the schema holds one ordered list per line.
