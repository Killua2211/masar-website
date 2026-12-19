"""Areas (Nasr City, Maadi, Heliopolis ...) read from data/areas.csv when the API starts.

Only rows with status "team-reviewed" are used. Drafted rows ("suggested", "name-only") are ignored, so
nothing a person from Cairo hasn't checked ever reaches the search.
"""
import csv
import os
import re
import unicodedata
from pathlib import Path

REVIEWED = "team-reviewed"
DEFAULT_FILE = Path(__file__).resolve().parent.parent / "data" / "areas.csv"

_ARABIC_MARKS = re.compile("[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")  # vowel marks and tatweel
_ARABIC_LETTERS = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي", "ک": "ك", "ی": "ي"})


def normalize(text):
    """Lower case, no accents or Arabic vowel marks, one kind of alef/yeh/teh marbuta, punctuation as spaces."""
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = _ARABIC_MARKS.sub("", text).translate(_ARABIC_LETTERS).casefold()
    return " ".join(re.sub(r"[^\w]+", " ", text).split())


def load_areas(path=None):
    """The team-reviewed rows as [{area_en, area_ar, names: [normalized...], station_ids: [int]}]. A missing file
    means no areas (the API still starts)."""
    path = Path(path or os.environ.get("AREAS_FILE") or DEFAULT_FILE)
    try:
        with open(path, encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
    except OSError:
        return []
    areas = []
    for row in rows:
        if (row.get("status") or "").strip() != REVIEWED:
            continue
        ids = [int(x) for x in (row.get("station_ids") or "").split("|") if x.strip().isdigit()]
        names = [row.get("area_en"), row.get("area_ar")] + (row.get("aliases") or "").split("|")
        names = sorted({normalize(n) for n in names if n and n.strip()} - {""})
        if ids and names:
            areas.append({"area_en": row.get("area_en") or None, "area_ar": row.get("area_ar") or None,
                          "names": names, "station_ids": ids})
    return areas


def find_areas(areas, text, min_chars=2):
    """Areas whose name or alias is the typed text, or starts with it, or has a word that starts with it."""
    q = normalize(text)
    if len(q) < min_chars:
        return []
    found = []
    for area in areas:
        for name in area["names"]:
            if name == q or name.startswith(q) or any(w.startswith(q) for w in name.split()) or (len(q) >= 4 and q in name):
                found.append(area)
                break
    return found
