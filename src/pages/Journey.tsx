import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpDown } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHero from "../components/PageHero";
import StationPicker from "../components/StationPicker";
import JourneyMap from "../components/JourneyMap";
import ErrorBoundary, { MapErrorMessage } from "../components/ErrorBoundary";
import { btnPrimary } from "../lib/ui";
import {
  apiConfigured,
  planRoute,
  stationName,
  type PlanResult,
  type RouteOption,
  type Station,
} from "../lib/api";

export default function Journey() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [selected, setSelected] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const arrived = useLocation().state as { from?: Station; to?: Station } | null;

  useEffect(() => () => controller.current?.abort(), []);

  // Coming from the home page planner: fill both boxes and plan straight away.
  useEffect(() => {
    if (arrived?.from && arrived?.to && apiConfigured) {
      setFrom(arrived.from);
      setTo(arrived.to);
      void plan(arrived.from, arrived.to);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = async (start: Station | null = from, end: Station | null = to) => {
    if (!start || !end) return;
    controller.current?.abort();
    controller.current = new AbortController();
    setLoading(true);
    setSlow(false);
    setResult(null);
    setSelected(0);
    // The free server sleeps when idle, so the first call can take a while.
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    try {
      setResult(await planRoute(start.id, end.id, controller.current.signal));
    } catch {
      /* cancelled by a newer request */
    } finally {
      clearTimeout(slowTimer);
      setLoading(false);
      setSlow(false);
    }
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const routes = result?.ok ? result.routes : [];
  const firm = result?.ok ? result.rankingFirm : true;

  return (
    <>
      <PageHero eyebrow={t("journey.eyebrow")} title={t("journey.title")} intro={t("journey.intro")} />
      <section className="site-container mt-8 pb-14">
        {!apiConfigured ? (
          <p role="alert" className="mb-4 rounded-md border border-line px-4 py-3 text-sm text-muted">
            {t("journey.noApi")}
          </p>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
              <div className="space-y-4">
                <StationPicker label={t("journey.from")} value={from} onChange={setFrom} locate />
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={swap}
                    aria-label={t("journey.swap")}
                    className="grid h-9 w-9 place-items-center rounded-full border border-line text-muted transition-colors hover:border-gold hover:text-heading"
                  >
                    <ArrowUpDown className="h-4 w-4" />
                  </button>
                </div>
                <StationPicker label={t("journey.to")} value={to} onChange={setTo} />
              </div>
              <button
                type="button"
                onClick={() => plan()}
                disabled={!from || !to || loading || !apiConfigured}
                className={`${btnPrimary} mt-5 w-full justify-center py-3 disabled:opacity-60`}
              >
                {loading ? t("journey.planning") : t("journey.plan")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </button>
              {slow ? (
                <p role="status" className="mt-3 text-xs leading-5 text-muted">
                  {t("journey.waking")}
                </p>
              ) : null}
            </div>

            {result && !result.ok ? <Problem result={result} /> : null}

            <div className="space-y-4" aria-live="polite">
              {!firm ? <p className="text-xs leading-5 text-muted">{t("journey.notFirm")}</p> : null}
              {routes.map((route, index) => (
                <RouteCard
                  key={index}
                  route={route}
                  selected={index === selected}
                  similar={!firm && index < 2}
                  onSelect={() => setSelected(index)}
                  lang={lang}
                />
              ))}
            </div>
          </div>

          <ErrorBoundary fallback={<MapErrorMessage />}>
            <JourneyMap route={routes[selected] ?? null} />
          </ErrorBoundary>
        </div>
      </section>
    </>
  );
}

function Problem({ result }: { result: Extract<PlanResult, { ok: false }> }) {
  const { t } = useTranslation();
  const message = {
    same: t("journey.errSame"),
    notfound: t("journey.errNotFound"),
    unverified: t("journey.errUnverified"),
    untimed: t("journey.errUntimed"),
    network: t("journey.errNetwork"),
  }[result.kind];
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface p-5 text-sm leading-6 text-muted">
      <p className="text-heading">{message}</p>
      {result.kind === "untimed" && result.segments?.length ? (
        <p className="mt-2 text-xs">
          {t("journey.errUntimedWhere", {
            from: result.segments[0].from,
            to: result.segments[0].to,
            count: result.segments.length,
          })}
        </p>
      ) : null}
    </div>
  );
}

// The API sends warnings in English. Show known ones in plain words, in the current language.
function plainWarning(text: string, t: (key: string) => string) {
  if (text.startsWith("Walking times between stations are estimates")) return t("journey.warnWalkEstimate");
  if (text.startsWith("Walking time missing")) return t("journey.warnWalk");
  if (text.startsWith("Headway missing")) return t("journey.warnWait");
  if (text.startsWith("Travel times on this route are estimates")) return t("journey.warnEstimate");
  return text;
}

function RouteCard({
  route,
  selected,
  similar,
  onSelect,
  lang,
}: {
  route: RouteOption;
  selected: boolean;
  similar: boolean;
  onSelect: () => void;
  lang: string;
}) {
  const { t } = useTranslation();
  const labels = similar ? t("journey.label.similar") : route.labels.map((l) => t(`journey.label.${l}`)).join(" · ");
  const warnings = [...new Set(route.warnings.map((w) => plainWarning(w, t)))];

  return (
    <article
      className={`rounded-2xl border bg-surface p-5 shadow-sm transition-colors ${
        selected ? "border-gold" : "border-line"
      }`}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} className="block w-full text-start">
        <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">{labels}</p>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-serif text-3xl text-heading">
            {route.eta_is_lower_bound
              ? t("journey.atLeast", { minutes: route.eta_min })
              : t("journey.minutes", { count: route.eta_min })}
          </span>
          <span className="text-sm text-muted">{t("journey.transfers", { count: route.transfers })}</span>
        </p>
        <p className="mt-1 text-xs text-muted">
          {t("journey.onBoard")}
          {route.eta_is_lower_bound ? ` · ${t("journey.waitNotIncluded")}` : ""}
        </p>
      </button>

      <p className="mt-2 text-xs leading-5 text-muted">{t("journey.notIncluded")}</p>

      {warnings.length ? (
        <ul className="mt-3 space-y-1 text-xs leading-5 text-muted">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      ) : null}

      <ol className="mt-4 space-y-4">
        {route.legs.map((leg, i) => (
          <li key={i} className="border-s-2 border-gold ps-3">
            {leg.change_from_previous?.type === "transfer" ? (
              <p className="mb-1 text-xs text-muted">{t("journey.changeHere")}</p>
            ) : null}
            <p className="text-sm font-medium text-heading">
              {leg.line_name}
              <span className="ms-2 rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-muted">
                {t(`journey.mode.${leg.mode}`, { defaultValue: leg.mode })}
              </span>
            </p>
            <p className="mt-1 text-xs leading-6 text-muted">
              {leg.stations.map((s) => stationName(s, lang)).join(" → ")}
            </p>
          </li>
        ))}
      </ol>
    </article>
  );
}
