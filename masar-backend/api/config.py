"""Settings for door-to-door planning, in one place so they are easy to change."""

# How far (straight line) a start or destination may be from the nearest OPEN station.
WALK_MAX_M = 1500          # up to this: a walking leg from the walking router
UNCOVERED_MAX_M = 15000    # up to this: an "uncovered" leg (distance only). Beyond it: outside MASAR coverage
STATIONS_PER_END = 3       # how many nearby stations are tried at each end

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
ORS_URL = "https://api.openrouteservice.org/v2/directions/foot-walking/geojson"
HTTP_TIMEOUT_S = 6

# Caching and limits (kept in memory, per server instance).
GEOCODE_CACHE_S = 3600
WALK_CACHE_S = 86400
CACHE_MAX_ENTRIES = 500
RATE_LIMITS = {"places": (30, 60), "plan": (20, 60)}  # (requests, per seconds) per IP

# The fixed texts. They never mention a bus line, a microbus line or a fare.
UNCOVERED_EN = ("This part is too far to walk comfortably. Buses, microbuses or taxis serve it, "
                "and MASAR doesn't cover them yet.")
UNCOVERED_AR = ("هذا الجزء بعيد جدًا للمشي المريح. تخدمه الحافلات والميكروباصات وسيارات الأجرة، "
                "ومسار لا يغطيها بعد.")
UNCOVERED_LABEL_EN = "Not covered by MASAR"
UNCOVERED_LABEL_AR = "غير مغطى من مسار"
ONLY_ONE_EN = "Only one route found"
ONLY_ONE_AR = "تم العثور على مسار واحد فقط"
