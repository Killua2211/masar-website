import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import FareLinks from "../components/FareLinks";
import BrtStations from "../components/BrtStations";
import PageHero from "../components/PageHero";
import {
  apiConfigured,
  fetchLineStations,
  fetchLines,
  RateLimitError,
  stationName,
  type Line,
  type LineStation,
} from "../lib/api";

type Loaded = { stations?: LineStation[]; error?: boolean | "limit" };

export default function Stations() {
  const { t, i18n } = useTranslation();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState<false | "limit" | "other">(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<Record<number, Loaded>>({});

  useEffect(() => {
    if (!apiConfigured) return;
    const controller = new AbortController();
    setError(false);
    fetchLines(controller.signal)
      .then((all) => setLines(all.filter((l) => l.status === "open")))
      .catch((e) => {
        if (!controller.signal.aborted) setError(e instanceof RateLimitError ? "limit" : "other");
      });
    return () => controller.abort();
  }, [attempt]);

  const toggle = (id: number) => {
    if (open === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    if (loaded[id]?.stations) return;
    setLoaded((l) => ({ ...l, [id]: {} }));
    fetchLineStations(id, new AbortController().signal)
      .then((stations) => setLoaded((l) => ({ ...l, [id]: { stations } })))
      .catch((e) => setLoaded((l) => ({ ...l, [id]: { error: e instanceof RateLimitError ? "limit" : true } })));
  };

  const lineName = (l: Line) => stationName(l, i18n.language) || `#${l.id}`;

  return (
    <>
      <PageHero eyebrow={t("stations.eyebrow")} title={t("stations.title")} intro={t("stations.intro")} />
      <section className="site-container mt-8 pb-14">
        {!apiConfigured ? (
          <p role="status" className="text-sm text-muted">{t("stations.noApi")}</p>
        ) : error ? (
          <div role="alert" className="text-sm text-muted">
            <p>{error === "limit" ? t("common.tooManyRequests") : t("stations.error")}</p>
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="mt-3 rounded-md bg-plum px-4 py-2 text-sm font-medium text-white hover:bg-plum-hover"
            >
              {t("stations.retry")}
            </button>
          </div>
        ) : !lines ? (
          <p role="status" className="text-sm text-muted">{t("stations.loading")}</p>
        ) : (
          <ul className="max-w-3xl space-y-3">
            {lines.map((line) => {
              const isOpen = open === line.id;
              const data = loaded[line.id];
              return (
                <li key={line.id} className="rounded-2xl border border-line bg-surface shadow-sm">
                  <button
                    type="button"
                    onClick={() => toggle(line.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 p-5 text-start"
                  >
                    <span>
                      <span className="block text-[11px] font-medium uppercase tracking-[.14em] text-muted">
                        {t(`journey.mode.${line.mode}`, { defaultValue: line.mode })}
                      </span>
                      <span className="mt-1 block text-base font-semibold text-heading">{lineName(line)}</span>
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-gold transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen ? (
                    <div className="border-t border-line px-5 pb-5 pt-4">
                      {data?.error ? (
                        <p role="alert" className="text-sm text-muted">{data.error === "limit" ? t("common.tooManyRequests") : t("stations.error")}</p>
                      ) : !data?.stations ? (
                        <p role="status" className="text-sm text-muted">{t("stations.loading")}</p>
                      ) : data.stations.length === 0 ? (
                        <p className="text-sm text-muted">{t("stations.noStations")}</p>
                      ) : (
                        <>
                          <p className="mb-3 text-xs text-muted">
                            {t("stations.stationsCount", { count: data.stations.length })}
                          </p>
                          <ol className="space-y-1.5 text-sm text-heading">
                            {data.stations.map((s) => (
                              <li key={s.seq} className="flex gap-3">
                                <span className="w-6 shrink-0 text-end text-muted">{s.seq}</span>
                                <span>{stationName(s, i18n.language)}</span>
                              </li>
                            ))}
                          </ol>
                        </>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <Link to="/journey" className="mt-6 inline-block text-sm text-heading underline underline-offset-4">
          {t("stations.planFrom")}
        </Link>
        <FareLinks className="mt-4 max-w-3xl" />
        <BrtStations />
      </section>
    </>
  );
}
