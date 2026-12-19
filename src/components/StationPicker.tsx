import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldBox } from "../lib/ui";
import { LocateFixed } from "lucide-react";
import {
  fetchAllStations,
  RateLimitError,
  pointName,
  searchAreas,
  searchPlaces,
  searchStations,
  stationName,
  type AreaGroup,
  type Place,
  type Point,
  type Station,
} from "../lib/api";
import { formatDistance, getPosition, LocateError, nearestOpenStation } from "../lib/locate";

type Props = {
  label: string;
  value: Point | null;
  onChange: (point: Point | null) => void;
  locate?: boolean; // show the "Use my location" button (for the From field)
};

type Locate =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "found"; station: Station; meters: number }
  | { kind: "none" | "denied" | "unavailable" | "timeout" | "insecure" | "list" | "limit" };

// A search box that asks the API for stations 300 ms after you stop typing.
export default function StationPicker({ label, value, onChange, locate = false }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const listId = useId();
  const [text, setText] = useState("");
  const [results, setResults] = useState<Station[]>([]);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "error" | "limit">("idle");
  const [areas, setAreas] = useState<AreaGroup[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeState, setPlaceState] = useState<"idle" | "loading" | "down" | "limit">("idle");
  const [loc, setLoc] = useState<Locate>({ kind: "idle" });
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = text.trim();
    if (value || q.length < 1) {
      setResults([]);
      setAreas([]);
      setState("idle");
      return;
    }
    const controller = new AbortController();
    setState("loading");
    const timer = setTimeout(() => {
      searchAreas(q, controller.signal)
        .then(setAreas)
        .catch(() => undefined);
      searchStations(q, controller.signal)
        .then((stations) => {
          setResults(stations);
          setState("idle");
          setOpen(true);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setState(e instanceof RateLimitError ? "limit" : "error");
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, value]);

  // Places (addresses, landmarks) from the place search: only from 3 characters, 450 ms after typing stops.
  useEffect(() => {
    const q = text.trim();
    if (value || q.length < 3) {
      setPlaces([]);
      setPlaceState("idle");
      return;
    }
    const controller = new AbortController();
    setPlaceState("loading");
    const timer = setTimeout(() => {
      searchPlaces(q, controller.signal, lang)
        .then((r) => {
          setPlaces(r.ok ? r.places : []);
          setPlaceState(r.ok ? "idle" : r.kind);
          setOpen(true);
        })
        .catch(() => {
          if (!controller.signal.aborted) setPlaceState("down");
        });
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, value, lang]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // Only runs when the button is tapped. The position stays in this function: it is not sent anywhere,
  // logged or stored, and the stations are matched here in the browser.
  const useMyLocation = async () => {
    setLoc({ kind: "locating" });
    try {
      const [pos, stations] = await Promise.all([getPosition(), fetchAllStations(new AbortController().signal)]);
      const near = nearestOpenStation(pos, stations);
      if (!near) return setLoc({ kind: "none" });
      onChange(near.station);
      setText(stationName(near.station, lang));
      setOpen(false);
      setLoc({ kind: "found", station: near.station, meters: near.meters });
    } catch (error) {
      setLoc({ kind: error instanceof LocateError ? error.kind : error instanceof RateLimitError ? "limit" : "list" });
    }
  };

  const pick = (point: Point) => {
    onChange(point);
    setText(pointName(point, lang));
    setOpen(false);
  };

  return (
    <div className="relative" ref={box}>
      {locate ? (
        <button
          type="button"
          onClick={useMyLocation}
          disabled={loc.kind === "locating"}
          className="absolute end-0 top-0 inline-flex items-center gap-1 text-xs text-heading underline-offset-4 hover:underline disabled:opacity-60"
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          {loc.kind === "locating" ? t("journey.locate.locating") : t("journey.locate.button")}
        </button>
      ) : null}
      <label className="block text-xs text-ink">
        {label}
        <input
          value={value ? pointName(value, lang) : text}
          onChange={(event) => {
            if (value) onChange(null);
            setText(event.target.value);
            setLoc({ kind: "idle" }); // the old location message no longer applies
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={t("journey.searchPlaceholder")}
          className={`${fieldBox} mt-2`}
        />
      </label>
      {locate ? <LocateMessage loc={loc} lang={lang} /> : null}
      {open && !value && text.trim() ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
        >
          {state === "loading" ? <li className="px-4 py-2 text-muted">{t("journey.searching")}</li> : null}
          {state === "error" ? <li className="px-4 py-2 text-muted">{t("journey.searchError")}</li> : null}
          {state === "limit" ? <li className="px-4 py-2 text-muted">{t("common.tooManyRequests")}</li> : null}
          {state === "idle" && results.length === 0 && areas.length === 0 && (text.trim().length < 3 || placeState === "idle") && places.length === 0 ? (
            <li className="px-4 py-2 text-muted">{t("journey.noStations")}</li>
          ) : null}
          {areas.map((group) => (
            <li key={`area-${group.area_en}`} role="presentation">
              <p className="px-4 pb-1 pt-2 text-[11px] uppercase tracking-[.14em] text-muted">
                {t("journey.stationsIn", { area: (lang === "ar" ? group.area_ar || group.area_en : group.area_en || group.area_ar) ?? "" })}
              </p>
              <ul>
                {group.stations.map((station) => (
                  <li key={station.id} role="option" aria-selected={false}>
                    <button
                      type="button"
                      onClick={() => pick(station)}
                      className="block w-full px-4 py-2 text-start text-heading hover:bg-surface2"
                    >
                      {stationName(station, lang)}
                      {station.lines?.length ? (
                        <span className="ms-2 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                          {station.lines.map((l) => (lang === "ar" ? l.name_ar || l.name_en : l.name_en || l.name_ar)).join(" · ")}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {results.map((station) => (
            <li key={station.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => pick(station)}
                className="block w-full px-4 py-2 text-start text-heading hover:bg-surface2"
              >
                {stationName(station, lang)}
                {station.lines?.length ? (
                  <span className="ms-2 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                    {station.lines.map((l) => (lang === "ar" ? l.name_ar || l.name_en : l.name_en || l.name_ar)).join(" · ")}
                  </span>
                ) : null}
                {station.name_en && station.name_ar ? (
                  <span className="ms-2 text-xs text-muted">
                    {lang === "ar" ? station.name_en : station.name_ar}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
          {text.trim().length >= 3 ? (
            <>
              {places.length || placeState !== "idle" ? (
                <li className="px-4 pb-1 pt-2 text-[11px] uppercase tracking-[.14em] text-muted">{t("journey.places")}</li>
              ) : null}
              {placeState === "loading" ? <li className="px-4 py-2 text-muted">{t("journey.searching")}</li> : null}
              {placeState === "down" ? <li className="px-4 py-2 text-muted">{t("journey.placesDown")}</li> : null}
              {placeState === "limit" ? <li className="px-4 py-2 text-muted">{t("journey.placesLimit")}</li> : null}
              {places.map((place) => (
                <li key={`${place.lat},${place.lon},${place.label}`} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onClick={() => pick(place)}
                    className="block w-full px-4 py-2 text-start text-heading hover:bg-surface2"
                  >
                    {place.label}
                  </button>
                </li>
              ))}
            </>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function LocateMessage({ loc, lang }: { loc: Locate; lang: "ar" | "en" }) {
  const { t } = useTranslation();
  let text: string | null = null;
  if (loc.kind === "found") {
    const lines = loc.station.lines?.map((l) => (lang === "ar" ? l.name_ar || l.name_en : l.name_en || l.name_ar)).join(" · ");
    text = t("journey.locate.found", {
      name: stationName(loc.station, lang) + (lines ? ` (${lines})` : ""),
      distance: formatDistance(loc.meters, lang),
    });
  } else if (loc.kind !== "idle" && loc.kind !== "locating") {
    text = t(`journey.locate.${loc.kind}`);
  }
  return (
    <div className="mt-2 space-y-1 text-[11px] leading-5 text-muted">
      {text ? <p role={loc.kind === "found" ? "status" : "alert"}>{text}</p> : null}
      <p>{t("journey.locate.privacy")}</p>
    </div>
  );
}
