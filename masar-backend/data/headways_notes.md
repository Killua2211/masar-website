# Headway notes (not in the database)

The database holds one number per line row (`lines.headway_min`) and its source (`lines.headway_source`).
Both come from `data/lines.csv`. Peak figures and ranges live only here.
Read on 2026-12-21. Each figure is the page's own wording.

## Line 1 - https://www.cairometro.gov.eg/en/operations/1
- Stored: 4 min. Page: "The headway is 4 minutes". Operation "begins at 5:15 am and finishes at 1:00 am". Helwan to New Elmarg: 79 minutes.

## Line 2 - https://www.cairometro.gov.eg/en/operations/2
- Stored: 3 min, the top of the published range. Page: "headway 2.45 to 3 minutes all the day". Shubra El-Kheima to El-Mounib: 38 minutes.

## Line 3 - https://www.mobilitycairo.com/en/travel-information/travel-guide
- Stored on rows 3 and 4: 13 min (each branch, off-peak). The page does not say whether "13:00" is minutes:seconds.
- Peak, branch (Kit-Kat to Cairo University / Rod El Farrag Corredor): 9:00.
- Trunk (Adly Mansour to Kit-Kat): 6:30 off-peak, 4:30 at peak. Not stored: rows 3 and 4 each run the trunk plus one branch, and the schema has one headway per row. Waits on the trunk are overstated by about 3 min (13/2 instead of 6.5/2).
- Trip duration: Adly Mansour to Cairo University 58 minutes; to Rod El Farag Corredor 60 minutes.

## Not stored
- Monorail and LRT: no operator headway read.
- Line 3 times from the operator (cairometro.gov.eg/news/145, September 2022, Arabic) give first train 5:15 am and last trains 11:50 pm (from Attaba) and 11:15 pm (from Adly Mansour). They differ from Mobility Cairo's (11:33 pm / 11:29 pm from Adly Mansour), so first_train / last_train are not loaded.
