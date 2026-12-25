import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchOptions, type BusOption, type Options, type Point, type TrainOption } from "../lib/api";
import { formatDistance } from "../lib/locate";

export type Trip = { from: Point; to: Point };

// Buses, microbuses and national trains for the planned trip. Asked for separately from the metro routes, so a
// failure here leaves those untouched.
export default function OtherOptions({ trip }: { trip: Trip | null }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const [state, setState] = useState<"idle" | "loading" | "error" | Options>("idle");

  useEffect(() => {
    if (!trip) return setState("idle");
    const controller = new AbortController();
    setState("loading");
    fetchOptions(trip.from, trip.to, controller.signal)
      .then(setState)
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, [trip]);

  if (state === "idle") return null;
  if (state === "loading" || state === "error") {
    return (
      <p role="status" className="text-xs leading-5 text-muted">
        {t(state === "loading" ? "journey.other.loading" : "journey.other.error")}
      </p>
    );
  }
  if (!state.bus.length && !state.train.length && !state.bus_later) return <p className="text-xs leading-5 text-muted">{t("journey.other.none")}</p>;
  return (
    <>
      {state.bus_later ? <p className="text-xs leading-5 text-muted">{t("journey.other.busLater")}</p> : null}
      {state.bus.length ? (
        <Section title={t("journey.other.bus")} note={t("journey.other.busNote")}>
          {state.bus.map((option, i) => (
            <Bus key={i} option={option} lang={lang} />
          ))}
        </Section>
      ) : null}
      {state.train.length ? (
        <Section title={t("journey.other.train")} note={t("journey.other.trainNote")}>
          {state.train.map((option, i) => (
            <Train key={i} option={option} lang={lang} />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="font-serif text-xl text-heading">{title}</h2>
      <div className="mt-3 divide-y divide-line">{children}</div>
      <p className="mt-3 text-[11px] leading-5 text-muted">{note}</p>
    </section>
  );
}

function Bus({ option, lang }: { option: BusOption; lang: "ar" | "en" }) {
  const { t } = useTranslation();
  const ar = lang === "ar";
  return (
    <div className="py-3 text-sm leading-6 text-heading">
      <p className="font-medium">{t("journey.other.about", { minutes: option.total_min })}</p>
      {option.surveyed ? <p className="text-xs text-muted">{t("journey.other.surveyed", { year: option.surveyed })}</p> : null}
      <ol className="mt-1 space-y-2">
        <li className="text-xs text-muted">{t("journey.other.walkToStop", { distance: formatDistance(option.walk_to_m, lang) })}</li>
        {option.legs.map((leg, i) => (
          <li key={i}>
            <p>
              <bdi className="font-medium">{ar ? leg.number_ar : leg.number_en}</bdi>
              <span className="text-muted"> · </span>
              <bdi>{ar ? leg.name_ar : leg.name_en}</bdi>
            </p>
            <p className="text-xs text-muted">
              {t("journey.other.ride", { from: ar ? leg.board_ar : leg.board_en, to: ar ? leg.alight_ar : leg.alight_en })}
            </p>
            <p className="text-xs text-muted">
              {t("journey.other.every", { minutes: leg.every_min, ride: leg.ride_min })}
              {leg.fare_egp != null ? ` · ${t("journey.other.fare", { price: leg.fare_egp })}` : ""}
            </p>
          </li>
        ))}
        <li className="text-xs text-muted">{t("journey.other.walkFromStop", { distance: formatDistance(option.walk_from_m, lang) })}</li>
      </ol>
    </div>
  );
}

function Train({ option, lang }: { option: TrainOption; lang: "ar" | "en" }) {
  const { t } = useTranslation();
  const ar = lang === "ar";
  const clock = (c: { time: string; day: number }) => (c.day > 0 ? `${c.time} (+${c.day})` : c.time);
  return (
    <div className="py-3 text-sm leading-6 text-heading">
      {option.legs.map((leg, i) => (
        <div key={i} className="mb-1">
          <p className="font-medium">
            <bdi dir="ltr">{clock(leg.depart)}</bdi> {ar ? leg.board_ar : leg.board_en}
            <span className="text-muted"> → </span>
            <bdi dir="ltr">{clock(leg.arrive)}</bdi> {ar ? leg.alight_ar : leg.alight_en}
          </p>
          <p className="text-xs text-muted">{t("journey.other.trainNumber", { number: leg.number })}</p>
        </div>
      ))}
      <p className="text-xs text-muted">
        {t("journey.other.stations", { to: formatDistance(option.to_station_m, lang), from: formatDistance(option.from_station_m, lang) })}
        {option.approximate_location ? ` ${t("journey.other.approximate")}` : ""}
      </p>
    </div>
  );
}
