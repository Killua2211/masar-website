import { ArrowRight, LoaderCircle, LocateFixed, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import MapPanel from "./MapPanel";
import { saveTripForSession } from "../lib/trip";

type FieldProps = {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  tone: "start" | "end";
  locked?: boolean;
  action?: ReactNode;
};

function Field({ id, name, label, placeholder, value, onChange, tone, locked, action }: FieldProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-4 transition-colors hover:border-gold/60 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/15">
      <span
        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${
          tone === "start" ? "border-gold" : "border-plum"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${tone === "start" ? "bg-gold" : "bg-plum"}`}
        />
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-[11px] text-muted">
          {label}
        </label>
        <input
          id={id}
          name={locked ? undefined : name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          readOnly={locked}
          required
          autoComplete="off"
          className="w-full bg-transparent text-sm text-heading outline-none placeholder:text-muted/70"
        />
      </div>
      {action}
    </div>
  );
}

export default function TripPlanner() {
  const { t } = useTranslation();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const coordString = coords ? `${coords[0].toFixed(6)},${coords[1].toFixed(6)}` : "";

  const clearLocation = () => {
    setCoords(null);
    setFrom("");
    setLocError(null);
  };

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setLocError(t("planner.locationUnsupported"));
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.latitude, pos.coords.longitude]);
        setFrom(t("planner.myLocation"));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? t("planner.locationDenied")
            : t("planner.locationUnavailable"),
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  const onFromChange = (v: string) => {
    setFrom(v);
    setLocError(null);
  };

  const swap = () => {
    if (coords) {
      setTo(coordString);
      setFrom("");
      setCoords(null);
      return;
    }
    setFrom(to);
    setTo(from);
  };

  const rememberTrip = () => {
    saveTripForSession({
      origin: coords ? coordString : from.trim(),
      destination: to.trim(),
      originLabel: coords ? t("planner.myLocation") : undefined,
    });
  };

  return (
    <section id="plan" className="site-container scroll-mt-24">
      <div className="lift card-edge grid overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_20px_70px_rgba(44,35,41,0.08)] dark:shadow-[0_20px_70px_rgba(0,0,0,0.28)] lg:min-h-[551px] lg:grid-cols-[40%_60%]">
        <div className="min-w-0 p-5 sm:p-6 md:p-9">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-5">
            <h2 className="text-lg font-semibold text-heading">{t("planner.title")}</h2>
            <span dir="ltr" className="shrink-0 text-[11px] tracking-[.12em] text-muted">
              {t("planner.step")}
            </span>
          </div>

          <form
            action="https://www.google.com/maps/dir/"
            method="get"
            target="_blank"
            rel="noreferrer"
            onSubmit={rememberTrip}
            className="mt-6"
          >
            <input type="hidden" name="api" value="1" />
            <input type="hidden" name="travelmode" value="transit" />
            <div className="relative space-y-3">
              <Field
                id="from"
                name="origin"
                label={t("planner.from")}
                placeholder={t("planner.fromPh")}
                value={from}
                onChange={onFromChange}
                tone="start"
                locked={!!coords}
                action={
                  coords ? (
                    <button
                      type="button"
                      onClick={clearLocation}
                      aria-label={t("planner.clearLocation")}
                      title={t("planner.clearLocation")}
                      className="me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-heading"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={useMyLocation}
                      disabled={locating}
                      aria-label={locating ? t("planner.locating") : t("planner.useMyLocation")}
                      title={locating ? t("planner.locating") : t("planner.useMyLocation")}
                      className="me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-gold transition-colors hover:bg-surface2 disabled:opacity-70"
                    >
                      {locating ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                      ) : (
                        <LocateFixed className="h-4 w-4" />
                      )}
                    </button>
                  )
                }
              />
              {coords ? <input type="hidden" name="origin" value={coordString} /> : null}
              <Field
                id="to"
                name="destination"
                label={t("planner.to")}
                placeholder={t("planner.toPh")}
                value={to}
                onChange={setTo}
                tone="end"
              />
              <button
                type="button"
                onClick={swap}
                aria-label={t("planner.swap")}
                className="absolute end-8 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border border-line bg-bg text-muted transition-all hover:border-gold hover:bg-surface2 hover:text-heading"
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
                  <path
                    d="M4 3v9m0 0L1.5 9.5M4 12l2.5-2.5M12 13V4m0 0L9.5 6.5M12 4l2.5 2.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <button
              type="submit"
              className="btn-shine relative mt-4 flex w-full items-center justify-center rounded-md bg-plum px-5 py-4 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
            >
              {t("planner.submit")}
              <ArrowRight className="absolute end-5 h-4 w-4 rtl:rotate-180" />
            </button>
            {locError ? (
              <p role="alert" className="mt-3 text-[12px] leading-relaxed text-plum dark:text-gold">
                {locError}
              </p>
            ) : null}
            <p className="mt-3 text-[11px] leading-relaxed text-muted">{t("planner.externalNote")}</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted/80">{t("planner.locationNote")}</p>
          </form>
        </div>

        <div className="min-w-0 border-t border-line lg:border-t-0 lg:p-4">
          <MapPanel start={coords ? { name: t("planner.myLocation"), pos: coords } : null} />
        </div>
      </div>
    </section>
  );
}
