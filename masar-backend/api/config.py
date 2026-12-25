"""Settings for door-to-door planning, in one place so they are easy to change."""

# How far (straight line) a start or destination may be from the nearest OPEN station.
WALK_MAX_M = 1500          # up to this: a walking leg from the walking router, counted in the total
SHORT_UNCOVERED_MAX_M = 3000   # straight line over this: no router call, bus text. Up to this the router decides (see plan.py)
UNCOVERED_MAX_M = 1_200_000  # up to this: "uncovered", distance only, no time. All of Egypt. Beyond it: outside coverage
# Farther than this from every station is another part of Egypt: the trip goes through the station beside Cairo's
# main railway station, not whichever Cairo station happens to be nearest in a straight line.
LONG_DISTANCE_M = 100_000
GATEWAY_STATION_NAME = "Shuhada"  # beside Ramses railway station (one row per line)
STATIONS_PER_END = 2       # how many nearby stations are tried at each end (each one costs a walking-router request)

# Which alternatives are worth showing.
ALT_MAX_RATIO = 1.5            # an alternative may take at most 1.5x the fastest route's time...
ALT_MAX_EXTRA_MIN = 20         # ...and at most this many minutes longer
ALT_MAX_EXTRA_TRANSFERS = 1    # ...and at most this many more transfers than the fewest-transfers route
MAX_ROUTES = 3

# Search is limited to Egypt (west, south, east, north) and biased toward Cairo and Giza.
EGYPT_BBOX = (24.6, 21.7, 37.0, 31.8)
CAIRO_LAT, CAIRO_LON = 30.05, 31.24
SEARCH_MIN_CHARS = 3
SEARCH_LIMIT = 6

# Outside services (keys come from environment variables, never from this file).
PHOTON_URL = "https://photon.komoot.io/api/"
ORS_URL = "https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson"  # api.openrouteservice.org was retired (HTTP 410)
HTTP_TIMEOUT_S = 6

# Caching and limits (kept in memory, per server instance).
GEOCODE_CACHE_S = 3600
WALK_CACHE_S = 86400
CACHE_MAX_ENTRIES = 500
# (requests, per seconds) per IP. Generous on purpose: many people share one IP on mobile networks and in a classroom.
RATE_LIMITS = {
    "places": (90, 60),     # place search (uses the outside search service)
    "plan": (60, 60),       # door-to-door plans (can use the walking router; falls back to an estimate when it is busy)
    "route": (30, 60),      # station-to-station routes
    "browse": (120, 60),    # /stations, /lines, /lines/{id}/stations, /areas
    "health_db": (6, 60),   # /health/db, which queries the database
}
# Words in place labels that the search service writes in an unusual romanization.
# The same label within this distance is one result; the same name farther apart is a different place.
PLACE_DEDUPE_M = 300

# Shared walking cache in the database (table walk_cache, see schema notes). Coordinates are rounded to 4 decimals
# (about 11 m). If the table is missing or the database errors, the shared cache is skipped for this long.
WALK_STORE_DECIMALS = 4
WALK_STORE_RETRY_S = 300
PLACE_LABEL_FIXES = {"Aj Jiza": "Giza"}

# Which Photon results are useful destinations: OpenStreetMap key -> allowed values. A result whose key or value is not
# listed is dropped (trees, single shops, cafes, parking, house numbers on buildings, footways, platforms...).
# A result with no OSM tag at all is kept, because there is nothing to judge it by.
PLACE_ALLOW = {
    # places and neighbourhoods
    "place": {"city", "town", "village", "hamlet", "suburb", "quarter", "neighbourhood", "borough", "district", "square", "island"},
    # stations
    "railway": {"station", "halt", "stop", "tram_stop"},
    "public_transport": {"station"},
    "building": {"train_station", "university", "hospital", "stadium"},
    "aeroway": {"aerodrome", "terminal"},
    # landmarks and sights
    "tourism": {"attraction", "museum", "gallery", "zoo", "theme_park", "hotel"},
    "historic": {"monument", "memorial", "castle", "fort", "archaeological_site"},
    "man_made": {"tower", "lighthouse"},
    "leisure": {"park", "garden", "stadium", "sports_centre", "nature_reserve"},
    # major amenities
    "amenity": {"university", "college", "hospital", "courthouse", "townhall", "library", "theatre", "cinema",
                "marketplace", "place_of_worship"},
    "shop": {"mall", "department_store"},
    # streets people travel to
    "highway": {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "pedestrian", "living_street"},
}
TOO_MANY_EN = "Too many requests. Wait a minute and try again."
TOO_MANY_AR = "عدد الطلبات كبير جدًا. انتظر دقيقة ثم حاول مرة أخرى."
BAD_INPUT_EN = "The request contains characters that are not allowed."
BAD_INPUT_AR = "الطلب يحتوي على أحرف غير مسموح بها."

# When the walking router is busy (429, 5xx, timeout) a walking time is estimated from the distance:
# distance x ROAD_FACTOR / WALK_M_PER_MIN + WALK_EXTRA_MIN, marked time_method = "estimate".
ROAD_FACTOR = 1.3
WALK_M_PER_MIN = 80
WALK_EXTRA_MIN = 1
WALK_FALLBACK_WARNING = "Walking times were estimated from distance because the walking-route service was busy."

# The fixed texts. They only say "bus, microbus or taxi" in general: never a line, a stop, a fare or a ride time.
# {n} is the walking time from the walking router.
UNCOVERED_SHORT_EN = "Walking this takes about {n} min. A short bus, microbus or taxi ride also works."
UNCOVERED_SHORT_AR = "المشي لهذه المسافة يستغرق نحو {n} دقيقة. ويمكنك أيضًا ركوب باص أو ميكروباص أو تاكسي لمسافة قصيرة."
UNCOVERED_LONG_EN = "Take a bus, microbus or taxi to this station. MASAR doesn't cover these yet."
UNCOVERED_LONG_AR = "استقل باصًا أو ميكروباصًا أو تاكسيًا حتى هذه المحطة. هذه الوسائل غير مشمولة في «مسار» حتى الآن."
LONG_DISTANCE_TO_EN = "Travel to Cairo by intercity train or bus. Trains arrive at Ramses Station, next to Shuhada metro station."
LONG_DISTANCE_TO_AR = "سافر إلى القاهرة بقطار أو أتوبيس بين المحافظات. تصل القطارات إلى محطة رمسيس بجوار محطة مترو الشهداء."
LONG_DISTANCE_FROM_EN = "Leave Cairo by intercity train or bus. Trains leave from Ramses Station, next to Shuhada metro station."
LONG_DISTANCE_FROM_AR = "غادر القاهرة بقطار أو أتوبيس بين المحافظات. تقوم القطارات من محطة رمسيس بجوار محطة مترو الشهداء."
UNCOVERED_LABEL_EN = "Not covered by MASAR"
UNCOVERED_LABEL_AR = "غير مغطى من مسار"
ONLY_ONE_EN = "Only one route found"
ONLY_ONE_AR = "تم العثور على مسار واحد فقط"
