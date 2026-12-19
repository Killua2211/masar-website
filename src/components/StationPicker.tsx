import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldBox } from "../lib/ui";
import { searchStations, stationName, type Station } from "../lib/api";

type Props = {
  label: string;
  value: Station | null;
  onChange: (station: Station | null) => void;
};

// A search box that asks the API for stations 300 ms after you stop typing.
export default function StationPicker({ label, value, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const listId = useId();
  const [text, setText] = useState("");
  const [results, setResults] = useState<Station[]>([]);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = text.trim();
    if (value || q.length < 1) {
      setResults([]);
      setState("idle");
      return;
    }
    const controller = new AbortController();
    setState("loading");
    const timer = setTimeout(() => {
      searchStations(q, controller.signal)
        .then((stations) => {
          setResults(stations);
          setState("idle");
          setOpen(true);
        })
        .catch(() => {
          if (!controller.signal.aborted) setState("error");
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, value]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (station: Station) => {
    onChange(station);
    setText(stationName(station, lang));
    setOpen(false);
  };

  return (
    <div className="relative" ref={box}>
      <label className="block text-xs text-ink">
        {label}
        <input
          value={value ? stationName(value, lang) : text}
          onChange={(event) => {
            if (value) onChange(null);
            setText(event.target.value);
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
      {open && !value && text.trim() ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
        >
          {state === "loading" ? <li className="px-4 py-2 text-muted">{t("journey.searching")}</li> : null}
          {state === "error" ? <li className="px-4 py-2 text-muted">{t("journey.searchError")}</li> : null}
          {state === "idle" && results.length === 0 ? (
            <li className="px-4 py-2 text-muted">{t("journey.noStations")}</li>
          ) : null}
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
        </ul>
      ) : null}
    </div>
  );
}
