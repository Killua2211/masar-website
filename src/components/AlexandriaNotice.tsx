import { useTranslation } from "react-i18next";
import { ALEX_LINES, inAlexandria } from "../lib/cityInfo";
import type { Trip } from "./OtherOptions";

// Shown when either end of the planned trip is in Alexandria, which MASAR cannot route within.
export default function AlexandriaNotice({ trip }: { trip: Trip | null }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === "ar";
  if (!trip || !(inAlexandria(trip.from) || inAlexandria(trip.to))) return null;
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="font-serif text-xl text-heading">{t("alex.title")}</h2>
      <p className="mt-2 text-sm leading-6 text-muted">{t("alex.closed")}</p>
      <ul className="mt-3 space-y-1 text-xs leading-5 text-heading">
        {ALEX_LINES.map((line) => (
          <li key={line.en}>
            {ar ? line.ar : line.en}
            {line.fare ? <span className="text-muted"> · {t("alex.fare", { price: line.fare })}</span> : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-5 text-muted">{t("alex.note")}</p>
    </section>
  );
}
