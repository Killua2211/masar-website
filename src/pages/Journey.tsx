import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpDown } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHero from "../components/PageHero";
import StationPicker from "../components/StationPicker";
import JourneyMap from "../components/JourneyMap";
import ErrorBoundary, { MapErrorMessage } from "../components/ErrorBoundary";
import { btnPrimary } from "../lib/ui";
import CoverageNote from "../components/CoverageNote";
import FareLinks from "../components/FareLinks";
import OtherOptions, { type Trip } from "../components/OtherOptions";
import AlexandriaNotice from "../components/AlexandriaNotice";
import SavedTrips from "../components/SavedTrips";
import { cardTimes } from "../lib/cardTimes";
import { buildSteps } from "../lib/steps";
import { formatDistance, forgetHandoff, fromNavState, isLowAccuracy, type MineSlot } from "../lib/locate";
import {
  apiConfigured,
  isAccess,
  isMine,
  planRoute,
  stationName,
  type AccessLeg,
  type PlanResult,
  type Place,
  type Point,
  type RouteOption,
} from "../lib/api";

export default function Journey() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const [from, setFrom] = useState<Point | null>(null);
  const [to, setTo] = useState<Point | null>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [selected, setSelected] = useState(0);
  const [trip, setTrip] = useState<Trip | null>(null); // the planned trip, for buses and trains
  const controller = useRef<AbortController | null>(null);
  // The trip that was planned: "Your location" ends, kept apart so the map, the cards and the notes still match
  // after the fields change or swap. In component state only; gone when the page closes.
  const [plannedMine, setPlannedMine] = useState<{ from: Place | null; to: Place | null }>({ from: null, to: null });
  const arrived = useLocation().state as { from?: Point | MineSlot; to?: Point | MineSlot } | null;

  useEffect(() => () => controller.current?.abort(), []);

  // Coming from the home page planner: fill both boxes and plan straight away.
  useEffect(() => {
    // "Your location" is not in the history state; it waits in memory (see lib/locate.ts). After a reload it is gone.
    const start = fromNavState(arrived?.from, "from");
    const end = fromNavState(arrived?.to, "to");
    if (start) setFrom(start);
    if (end) setTo(end);
    if (start && end && apiConfigured) void plan(start, end);
    setTimeout(forgetHandoff, 0); // read twice in development (React strict mode), then dropped
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plan = async (start: Point | null = from, end: Point | null = to) => {
    if (!start || !end) return;
    controller.current?.abort();
    controller.current = new AbortController();
    setLoading(true);
    setSlow(false);
    setResult(null);
    setSelected(0);
    setTrip({ from: start, to: end });
    setPlannedMine({ from: isMine(start) ? start : null, to: isMine(end) ? end : null });
    // The free server sleeps when idle, so the first call can take a while.
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    try {
      setResult(await planRoute(start, end, controller.current.signal));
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

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
              <div className="space-y-4">
                <StationPicker label={t("journey.from")} value={from} onChange={setFrom} showPrivacy otherIsMine={isMine(to)} />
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
                <StationPicker label={t("journey.to")} value={to} onChange={setTo} otherIsMine={isMine(from)} />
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
              <SavedTrips
                from={from}
                to={to}
                onPick={(saved) => {
                  setFrom(saved.from);
                  setTo(saved.to);
                  void plan(saved.from, saved.to);
                }}
              />
              <p className="mt-3 text-[11px] leading-5 text-muted">{t("journey.privacyPlaces")}</p>
              <CoverageNote className="mt-2" />
              {slow ? (
                <p role="status" className="mt-3 text-xs leading-5 text-muted">
                  {t("journey.waking")}
                </p>
              ) : null}
            </div>

            {result && !result.ok ? <Problem result={result} lang={lang} /> : null}

            <div className="space-y-4" aria-live="polite">
              {!firm ? <p className="text-xs leading-5 text-muted">{t("journey.notFirm")}</p> : null}
              {result?.ok && result.onlyOne ? <p className="text-xs leading-5 text-muted">{t("journey.onlyOne")}</p> : null}
              {routes.map((route, index) => (
                <RouteCard
                  key={index}
                  route={route}
                  selected={index === selected}
                  similar={!firm && index < 2}
                  onSelect={() => setSelected(index)}
                  lang={lang}
                  mine={plannedMine}
                />
              ))}
            </div>

            <AlexandriaNotice trip={trip} />
            <OtherOptions trip={trip} />
          </div>

          <ErrorBoundary fallback={<MapErrorMessage />}>
            <JourneyMap
              route={routes[selected] ?? null}
              mine={plannedMine}
              outside={result && !result.ok && result.kind === "outside" ? result.outside ?? null : null}
            />
          </ErrorBoundary>
        </div>
        <p className="mt-4 text-[11px] leading-5 text-muted">{t("journey.attribution")}</p>
      </section>
    </>
  );
}

function Problem({ result, lang }: { result: Extract<PlanResult, { ok: false }>; lang: string }) {
  const { t } = useTranslation();
  const outside = result.kind === "outside" ? result.outside : undefined;
  const message = !result.ok && result.kind === "direct"
    ? t("journey.errDirect", { distance: formatDistance(result.meters ?? 0, lang === "ar" ? "ar" : "en") })
    : outside
    ? `${t(outside.end === "from" ? "journey.errOutsideFrom" : "journey.errOutsideTo")} ${t("journey.errOutside", {
        name: stationName(outside.nearest, lang),
        distance: formatDistance(outside.meters, lang === "ar" ? "ar" : "en"),
      })}`
    : {
    same: t("journey.errSame"),
    notfound: t("journey.errNotFound"),
    unverified: t("journey.errUnverified"),
    untimed: t("journey.errUntimed"),
    network: t("journey.errNetwork"),
    walk: t("journey.errWalk"),
    limit: t("journey.errLimit"),
    outside: "",
    direct: "",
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
  if (text.startsWith("Walking times are estimates")) return t("journey.warnWalkPlain");
  if (text.startsWith("Walking times were estimated from distance")) return t("journey.warnWalkFallback");
  if (text.startsWith("Part of this trip is not covered")) return t("journey.warnUncovered");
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
  mine,
}: {
  route: RouteOption;
  selected: boolean;
  similar: boolean;
  onSelect: () => void;
  lang: string;
  mine: { from: Place | null; to: Place | null };
}) {
  const { t } = useTranslation();
  // When two options are within a minute the ranking is not firm, so "Fastest" is not claimed. "Fewest transfers"
  // is a count, not a ranking, so it is always shown on the option that has it.
  const labels = similar
    ? [t("journey.label.similar"), ...(route.labels.includes("fewest_transfers") ? [t("journey.label.fewest_transfers")] : [])].join(" · ")
    : route.labels.map((l) => t(`journey.label.${l}`)).join(" · ");
  // "Walking times are estimates" is dropped: each walk leg says itself whether it is a walking route or an estimate.
  const warnings = [...new Set(route.warnings.filter((w) => !w.startsWith("Walking times are estimates")).map((w) => plainWarning(w, t)))];
  const times = cardTimes(route);
  const rides = route.legs.some((l) => !isAccess(l)); // false: only the way to or from a nearby station
  const worstAccuracy = Math.max(mine.from?.mine?.accuracy_m ?? 0, mine.to?.mine?.accuracy_m ?? 0);
  const uncoveredRoles = new Set(route.legs.filter(isAccess).filter((l) => l.type === "uncovered").map((l) => l.role));

  return (
    <article
      className={`rounded-2xl border bg-surface p-5 shadow-sm transition-colors ${
        selected ? "border-gold" : "border-line"
      }`}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} className="block w-full text-start">
        <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">{labels}</p>
        {rides || route.eta_min > 0 ? (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-serif text-3xl text-heading">
            {route.eta_is_lower_bound
              ? t("journey.atLeast", { minutes: route.eta_min })
              : t("journey.minutes", { count: route.eta_min })}
          </span>
          <span className="text-sm text-muted">{t("journey.transfers", { count: route.transfers })}</span>
        </p>
        ) : null}
        {uncoveredRoles.size ? (
          <p className="mt-1 text-xs leading-5 text-muted">
            {t(uncoveredRoles.size === 2 ? "journey.explainBoth" : uncoveredRoles.has("access") ? "journey.explainToStation" : "journey.explainFromStation")}
          </p>
        ) : null}
        {!rides ? null : times.doorToDoor ? (
          <>
            <p className="mt-1 text-xs text-muted">
              {t(times.wait > 0 && !route.eta_is_lower_bound ? "journey.doorCoversWaits" : "journey.doorCovers")}
            </p>
            <p className="mt-1 text-xs text-muted">
              {t(times.wait > 0 ? "journey.breakdownDoorWait" : "journey.breakdownDoor", { ride: times.ride, walk: times.walk, wait: times.wait })}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs text-muted">
            {t("journey.onBoard")}
            {route.eta_is_lower_bound ? ` · ${t("journey.waitNotIncluded")}` : ""}
          </p>
        )}
      </button>

      {rides ? <p className="mt-2 text-xs leading-5 text-muted">{t(times.doorToDoor ? "journey.notIncludedDoor" : "journey.notIncluded")}</p> : null}
      {isLowAccuracy(worstAccuracy) ? (
        <p className="mt-1 text-xs leading-5 text-muted">
          {t("journey.locate.lowAccuracy", { distance: formatDistance(worstAccuracy, lang === "ar" ? "ar" : "en") })}
        </p>
      ) : null}
      {route.legs.some((l) => !isAccess(l) && l.change_from_previous?.wait_min != null) ? (
        <p className="mt-1 text-xs leading-5 text-muted">{t("journey.waitEstimate")}</p>
      ) : null}

      {warnings.length ? (
        <ul className="mt-3 space-y-1 text-xs leading-5 text-muted">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      ) : null}

      <StepList route={route} lang={lang} mine={mine} />
      <FareLinks className="mt-4 border-t border-line pt-3" />
    </article>
  );
}

const chip = "ms-2 rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-muted";

// The trip as numbered steps. The full list of stops of each ride is behind one "Show all stops" button.
function StepList({ route, lang, mine }: { route: RouteOption; lang: string; mine: { from: Place | null; to: Place | null } }) {
  const { t } = useTranslation();
  const l = lang === "ar" ? "ar" : "en";
  const steps = buildSteps(route);
  const [open, setOpen] = useState(false);
  const time = (m: number) => t("journey.minutes", { count: Math.max(1, Math.round(m)) });
  const name = (s: { name_en: string | null; name_ar: string | null }) => stationName(s, lang);
  const line = (en: string, ar: string) => (l === "ar" ? ar : en);
  const hasStops = steps.some((s) => s.kind === "ride" && s.stations.length > 2);

  return (
    <div className="mt-4">
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold text-xs text-heading">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 text-sm leading-6 text-heading">
              {step.kind === "walk" ? (
                <p>
                  {step.leg.role === "access"
                    ? t("journey.step.walkStation", { time: time(step.leg.minutes ?? 0), distance: formatDistance(step.leg.distance_m, l), station: "id" in step.leg.to ? name(step.leg.to) : "" })
                    : t("journey.step.walkPlace", {
                        time: time(step.leg.minutes ?? 0),
                        distance: formatDistance(step.leg.distance_m, l),
                        place: "id" in step.leg.to ? name(step.leg.to) : mine.to ? t("journey.locate.yourLocation") : (step.leg.to.label ?? ""),
                      })}
                  <span className={chip}>{t(step.leg.estimated_from_distance ? "journey.walkLegEstimate" : "journey.walkLegRoute")}</span>
                </p>
              ) : step.kind === "uncovered" ? (
                <UncoveredStep leg={step.leg} lang={lang} mine={step.leg.role === "access" ? !!mine.from : !!mine.to} />
              ) : step.kind === "ride" ? (
                <>
                  <p className="font-medium">
                    {t("journey.step.take", { line: line(step.lineEn, step.lineAr), terminus: step.toward.map(name).join(t("journey.step.or")) })}
                    <span className={chip}>{t(`journey.mode.${step.mode}`, { defaultValue: step.mode })}</span>
                  </p>
                  <p className="text-muted">
                    {t("journey.step.ride", { count: step.stops, time: time(step.minutes), station: name(step.getOff) })}
                  </p>
                  {open && step.stations.length > 2 ? (
                    <ul className="mt-1 space-y-0.5 border-s border-line ps-3 text-xs text-muted">
                      {step.stations.map((s, k) => (
                        <li key={`${s.id}-${k}`}>{name(s)}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p>
                  {step.how === "train"
                    ? t("journey.step.changeTrain", { station: name(step.at) })
                    : step.walkMin != null
                      ? t("journey.step.changeWalk", { time: time(step.walkMin), line: line(step.nextLineEn, step.nextLineAr) })
                      : t("journey.step.changeWalkUnknown", { line: line(step.nextLineEn, step.nextLineAr) })}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {hasStops ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-4 text-xs text-heading underline underline-offset-4"
        >
          {t(open ? "journey.step.hideStops" : "journey.step.showStops")}
        </button>
      ) : null}
    </div>
  );
}

// A part of the trip MASAR does not cover: no time is invented.
function UncoveredStep({ leg, lang, mine }: { leg: AccessLeg; lang: string; mine: boolean }) {
  const { t } = useTranslation();
  const l = lang === "ar" ? "ar" : "en";
  const place = leg.role === "access" ? leg.from : leg.to;
  const station = leg.role === "access" ? leg.to : leg.from;
  const placeName = "id" in place ? stationName(place, lang) : mine ? t("journey.locate.yourLocation") : (place.label ?? "");
  const stationLabel = "id" in station ? stationName(station, lang) : "";
  const names = leg.role === "access" ? `${placeName} → ${stationLabel}` : `${stationLabel} → ${placeName}`;
  return (
    <>
      <p className="font-medium">
        {t("journey.coverageUncovered")}
        <span className="ms-2 text-xs font-normal text-muted">
          {leg.walk_estimate_min != null
            ? t("journey.walkLeg", { minutes: leg.walk_estimate_min, distance: formatDistance(leg.distance_m, l) }) + ` (${t("journey.walkLegEstimate")})`
            : t("journey.uncoveredLeg", { distance: formatDistance(leg.distance_m, l) })}
        </span>
      </p>
      <p className="text-xs leading-6 text-muted" dir="auto">{names}</p>
      <p className="text-xs leading-5 text-muted">{(l === "ar" ? leg.text_ar : leg.text_en) ?? ""}</p>
      <p className="text-xs leading-5 text-muted">{t("journey.uncoveredNotCounted")}</p>
    </>
  );
}
