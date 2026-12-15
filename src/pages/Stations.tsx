import { useState } from "react";
import { ArrowUpRight, Route } from "lucide-react";
import { useTranslation } from "react-i18next";
import PageHero from "../components/PageHero";
import { getTransitDirectionsUrl, getTripForSession } from "../lib/trip";

export default function Stations() {
  const { t } = useTranslation();
  const [trip] = useState(getTripForSession);

  return (
    <>
      <PageHero
        eyebrow={t("stations.eyebrow")}
        title={t("stations.title")}
        intro={t("stations.intro")}
      />
      <section className="site-container mt-8 pb-14">
        {trip ? (
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-[0_14px_42px_rgba(44,35,41,0.07)] transition-all hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-md dark:shadow-[0_14px_42px_rgba(0,0,0,0.2)] md:p-8">
            <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">
              {t("stations.tripEyebrow")}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xl font-semibold text-heading">
              <span>{trip.originLabel ?? trip.origin}</span>
              <span aria-hidden className="text-gold">
                →
              </span>
              <span>{trip.destination}</span>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">
              {t("stations.directionsLabel")}
            </p>
            <a
              href={getTransitDirectionsUrl(trip)}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-md bg-plum px-5 py-3 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
            >
              {t("stations.openTrip")}
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <p className="mt-3 text-xs text-muted">{t("stations.tripPrivacy")}</p>
          </div>
        ) : (
          <div className="flex max-w-3xl items-start gap-4 rounded-2xl border border-line bg-surface p-6 shadow-[0_14px_42px_rgba(44,35,41,0.07)] dark:shadow-[0_14px_42px_rgba(0,0,0,0.2)] md:p-8">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-surface2 text-gold">
              <Route className="h-5 w-5" strokeWidth={1.7} />
            </span>
            <div>
              <p className="max-w-2xl text-sm leading-6 text-muted">{t("stations.noTrip")}</p>
              <a
                href="/#plan"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-plum px-5 py-3 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
              >
                {t("stations.goPlan")}
              </a>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
