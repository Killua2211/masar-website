import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldBox } from "../lib/ui";
import { X } from "lucide-react";
import {
  fetchAllStations,
  isMine,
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
import { formatDistance, getPosition, isLowAccuracy, LocateError, makeMyLocation, nearestOpenStation, showMyLocationRow } from "../lib/locate";

type Props = {
  label: string;
  value: Point | null;
  onChange: (point: Point | null) => void;
  showPrivacy?: boolean; // show the privacy line about "Your location" (once per planner, under From)
  otherIsMine?: boolean; // "Your location" is already used at the other end
};

type Locate =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "none" | "denied" | "unavailable" | "timeout" | "insecure" | "list" | "limit" };

// The blue dot of "Your location", as on a map app.
export function BlueDot({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-3 w-3 shrink-0 rounded-full bg-[#1A73E8] ring-2 ring-white shadow ${className}`}
    />
  );
}

// A search box that asks the API for stations 300 ms after you stop typing.
export default function StationPicker({ label, value, onChange, showPrivacy = false, otherIsMine = false }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const listId = useId();
  const inputId = useId();
  const [text, setText] = useState("");
  const [results, setResults] = useState<Station[]>([]);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "error" | "limit">("idle");
  const [areas, setAreas] = useState<AreaGroup[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeState, setPlaceState] = useState<"idle" | "loading" | "down" | "limit">("idle");
  const [loc, setLoc] = useState<Locate>({ kind: "idle" });
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const chip = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const focusAfter = useRef<"chip" | "input" | null>(null);
  const mine = isMine(value) ? value : null;
  const locating = loc.kind === "locating";
  const rowVisible = showMyLocationRow(text, value, otherIsMine) && !locating;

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

  // Runs only when the person chooses the "Your location" row, never on page load. The position stays in this
  // function and in the trip's state: it is not stored, logged or put in a URL. The stations are matched here in the
  // browser only to tell "too far from any station" early, as before.
  const useMyLocation = async () => {
    setOpen(false);
    setLoc({ kind: "locating" });
    try {
      const [pos, stations] = await Promise.all([getPosition(), fetchAllStations(new AbortController().signal)]);
      if (!nearestOpenStation(pos, stations)) return setLoc({ kind: "none" });
      if (valueRef.current) return setLoc({ kind: "idle" }); // the field was filled meanwhile (swap): keep that
      focusAfter.current = "chip";
      onChange(makeMyLocation(pos, t("journey.locate.yourLocation")));
      setText("");
      setLoc({ kind: "idle" });
    } catch (error) {
      setLoc({ kind: error instanceof LocateError ? error.kind : error instanceof RateLimitError ? "limit" : "list" });
    }
  };

  const clearMine = () => {
    focusAfter.current = "input";
    onChange(null);
    setText("");
    setLoc({ kind: "idle" });
  };

  // Put the focus back where the person was after the field changes shape (input <-> chip).
  useEffect(() => {
    if (focusAfter.current === "chip") chip.current?.focus();
    if (focusAfter.current === "input") input.current?.focus();
    focusAfter.current = null;
  }, [value]);

  // Arrow keys move through the rows (the "Your location" row first); Enter or Space chooses the focused row.
  const options = () => Array.from(list.current?.querySelectorAll<HTMLElement>("[data-opt]") ?? []);
  const moveFocus = (from: number, step: 1 | -1) => {
    const all = options();
    const next = from + step;
    if (next < 0) input.current?.focus();
    else if (next < all.length) all[next].focus();
  };
  const onInputKey = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") return setOpen(false);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => options()[0]?.focus());
    }
  };
  const onListKey = (event: React.KeyboardEvent) => {
    const all = options();
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") (event.preventDefault(), moveFocus(at, 1));
    else if (event.key === "ArrowUp") (event.preventDefault(), moveFocus(at, -1));
    else if (event.key === "Escape") (setOpen(false), input.current?.focus());
  };

  const pick = (point: Point) => {
    onChange(point);
    setText(pointName(point, lang));
    setOpen(false);
  };

  const optionClass = "block w-full px-4 py-2 text-start text-heading hover:bg-surface2 focus:bg-surface2 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold/50";

  return (
    <div className="relative" ref={box}>
      {mine ? (
        <div className="block text-xs text-ink">
          {label}
          <div
            ref={chip}
            tabIndex={-1}
            role="group"
            aria-label={`${label}: ${t("journey.locate.yourLocation")}`}
            className={`${fieldBox} mt-2 flex items-center gap-3`}
          >
            <BlueDot />
            <span className="min-w-0 flex-1 truncate">{t("journey.locate.yourLocation")}</span>
            <button
              type="button"
              onClick={clearMine}
              aria-label={t("journey.locate.clear")}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:text-heading focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <label className="block text-xs text-ink">
          {label}
          <input
            ref={input}
            id={inputId}
            value={locating ? t("journey.locate.locating") : value ? pointName(value, lang) : text}
            readOnly={locating}
            aria-busy={locating}
            onChange={(event) => {
              if (value) onChange(null);
              setText(event.target.value);
              setLoc({ kind: "idle" }); // the old location message no longer applies
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onInputKey}
            role="combobox"
            aria-expanded={open && !locating}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder={t("journey.searchPlaceholder")}
            className={`${fieldBox} mt-2 ${locating ? "italic text-muted" : ""}`}
          />
        </label>
      )}
      <LocateMessage loc={loc} showPrivacy={showPrivacy} accuracy={mine?.mine.accuracy_m} lang={lang} />
      {open && !value && !locating && (text.trim() || rowVisible) ? (
        <ul
          ref={list}
          id={listId}
          onKeyDown={onListKey}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
        >
          {rowVisible ? (
            <li role="option" aria-selected={false}>
              <button type="button" data-opt onClick={useMyLocation} className={`${optionClass} flex items-center gap-3`}>
                <BlueDot />
                {t("journey.locate.yourLocation")}
              </button>
            </li>
          ) : null}
          {state === "loading" ? <li className="px-4 py-2 text-muted">{t("journey.searching")}</li> : null}
          {state === "error" ? <li className="px-4 py-2 text-muted">{t("journey.searchError")}</li> : null}
          {state === "limit" ? <li className="px-4 py-2 text-muted">{t("common.tooManyRequests")}</li> : null}
          {text.trim() && state === "idle" && results.length === 0 && areas.length === 0 && (text.trim().length < 3 || placeState === "idle") && places.length === 0 ? (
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
                    <button type="button" data-opt onClick={() => pick(station)} className={optionClass}>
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
              <button type="button" data-opt onClick={() => pick(station)} className={optionClass}>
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
                  <button type="button" data-opt onClick={() => pick(place)} className={optionClass}>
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

function LocateMessage({ loc, showPrivacy, accuracy, lang }: { loc: Locate; showPrivacy: boolean; accuracy?: number; lang: "ar" | "en" }) {
  const { t } = useTranslation();
  const problem = loc.kind !== "idle" && loc.kind !== "locating" ? t(`journey.locate.${loc.kind}`) : null;
  const lowAccuracy = isLowAccuracy(accuracy) ? t("journey.locate.lowAccuracy", { distance: formatDistance(accuracy!, lang) }) : null;
  if (!problem && !lowAccuracy && !showPrivacy) return null;
  return (
    <div className="mt-2 space-y-1 text-[11px] leading-5 text-muted">
      {problem ? <p role="alert">{problem}</p> : null}
      {lowAccuracy ? <p role="status">{lowAccuracy}</p> : null}
      {showPrivacy ? <p>{t("journey.locate.privacy")}</p> : null}
    </div>
  );
}
