import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BRT_FARES, BRT_SOURCE, BRT_STATIONS, CHECKED } from "../lib/cityInfo";

export default function BrtStations() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const ar = i18n.language === "ar";
  return (
    <div className="mt-3 max-w-3xl rounded-2xl border border-line bg-surface shadow-sm">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 p-5 text-start">
        <span>
          <span className="block text-[11px] font-medium uppercase tracking-[.14em] text-muted">BRT</span>
          <span className="mt-1 block text-base font-semibold text-heading">{t("brt.title")}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gold transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="border-t border-line px-5 pb-5 pt-4 text-sm text-muted">
          <p className="text-xs leading-5">{t("brt.note")}</p>
          <ol className="mt-3 list-decimal space-y-1 ps-5 text-heading">
            {BRT_STATIONS.map(([en, arabic]) => (
              <li key={en}>{ar ? arabic : en}</li>
            ))}
          </ol>
          <p className="mt-4 text-xs font-medium text-heading">{t("brt.fares")}</p>
          <ul className="mt-1 space-y-0.5 text-xs">
            {BRT_FARES.map(([stations, egp]) => (
              <li key={stations}>{t("brt.fare", { stations, price: egp })}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs">
            <a href={BRT_SOURCE} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              {t("brt.source", { date: CHECKED })}
            </a>
          </p>
        </div>
      ) : null}
    </div>
  );
}
