import { useState } from "react";
import { ArrowRight, MapPin, RotateCw } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import TransportModeModel, { type TransportMode } from "./TransportModeModel";

const enrUrl = "https://obs.enr.gov.eg/o-city/obs/enr/railway/ar/booktickets";

const modeLogos: Record<TransportMode, string> = {
  metro: "/modes/metro.png",
  monorail: "/modes/monorail.png",
  lrt: "/modes/lrt.png",
  brt: "/modes/brt.png",
  enr: "/modes/enr.png",
};

const modeTabs: { mode: TransportMode; shortLabel: string }[] = [
  { mode: "metro", shortLabel: "METRO" },
  { mode: "monorail", shortLabel: "MONORAIL" },
  { mode: "lrt", shortLabel: "LRT" },
  { mode: "brt", shortLabel: "BRT" },
  { mode: "enr", shortLabel: "ENR" },
];

const modeCopy = {
  metro: {
    label: "network.metro",
    system: "network.metroSystem",
    description: "network.metroDescription",
    corridor: "network.metroCorridor",
  },
  monorail: {
    label: "network.monorail",
    system: "network.monorailSystem",
    description: "network.monorailDescription",
    corridor: "network.monorailCorridor",
  },
  lrt: {
    label: "network.lrt",
    system: "network.lrtSystem",
    description: "network.lrtDescription",
    corridor: "network.lrtCorridor",
  },
  brt: {
    label: "network.brt",
    system: "network.brtSystem",
    description: "network.brtDescription",
    corridor: "network.brtCorridor",
  },
  enr: {
    label: "network.enr",
    system: "network.enrSystem",
    description: "network.enrDescription",
    corridor: "network.enrCorridor",
  },
} as const;

const modeAccents: Record<TransportMode, string> = {
  metro: "#e7b53c",
  monorail: "#e7b53c",
  lrt: "#c72d32",
  brt: "#1678bd",
  enr: "#d52b31",
};

export default function Networks() {
  const { t } = useTranslation();
  const [selectedMode, setSelectedMode] = useState<TransportMode>("metro");
  const [autoRotate, setAutoRotate] = useState(false);
  const copy = modeCopy[selectedMode];

  const action = (
    <Link
      to="/stations"
      className="inline-flex items-center gap-2 rounded-full bg-plum px-4 py-2.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-plum/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
    >
      {t("network.link")}
      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
    </Link>
  );

  return (
    <section className="relative isolate mx-auto mt-12 w-[calc(100%-2.5rem)] max-w-[1176px] md:w-[calc(100%-4rem)] overflow-hidden rounded-[2rem] border border-line bg-gradient-to-br from-surface via-surface2/55 to-surface p-4 shadow-[0_24px_60px_rgba(44,35,41,0.07)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.2)] md:p-7">
      <span
        className="pointer-events-none absolute -end-16 -top-24 h-56 w-56 rounded-full border border-gold/20"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute -end-8 -top-16 h-40 w-40 rounded-full border border-plum/10"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-plum/70 dark:text-gold">
            {t("network.eyebrow")}
          </p>
          <h2 className="mt-1 font-serif text-2xl text-heading md:text-[28px]">
            {t("network.title")}
          </h2>
        </div>
      </div>

      <div className="relative z-10 mt-5 grid gap-4 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)]">
        <div className="order-2 flex flex-col rounded-[1.4rem] border border-line bg-surface/80 p-5 shadow-sm lg:order-1 lg:min-h-[420px] md:p-6">
          <div>
            <div className="flex items-center gap-4">
              <span
                className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-2xl border bg-surface2 p-2.5 shadow-sm"
                style={{ borderColor: `${modeAccents[selectedMode]}66` }}
              >
                <img
                  src={modeLogos[selectedMode]}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {t("network.systemLabel")}
                </p>
                <h3 className="mt-1 font-serif text-2xl leading-tight text-heading">
                  {t(copy.label)}
                </h3>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              {t(copy.description)}
            </p>
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-line bg-surface2/70 p-3">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-surface"
                style={{ color: modeAccents[selectedMode] }}
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.13em] text-muted">
                  {t("network.corridorLabel")}
                </p>
                <p className="mt-0.5 text-xs font-medium leading-snug text-heading">
                  {t(copy.corridor)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-line pt-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t("network.vehicleLabel")}
            </p>
            <p className="mt-1 text-sm font-semibold text-heading">{t(copy.system)}</p>
            <div className="mt-5">
              {selectedMode === "enr" ? (
                <a
                  href={enrUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-plum px-4 py-2.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-plum/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  {t("network.bookTickets")}
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </a>
              ) : (
                action
              )}
            </div>
          </div>
        </div>

        <div
          id="fleet-model"
          className="relative order-1 h-[380px] overflow-hidden rounded-[1.4rem] border border-line bg-[radial-gradient(ellipse_at_55%_30%,var(--surface)_0%,var(--surface-2)_70%,var(--bg)_100%)] shadow-[0_18px_40px_rgba(44,35,41,0.1)] dark:border-[#604b57] dark:bg-[radial-gradient(ellipse_at_55%_30%,#30232e_0%,#1d151f_65%,#171019_100%)] dark:shadow-[inset_0_1px_18px_rgba(0,0,0,0.42),0_18px_40px_rgba(24,16,24,0.2)] sm:h-[460px] md:h-[540px] lg:order-2 lg:h-[420px]"
          aria-label={t("network.viewerLabel")}
        >
          <TransportModeModel mode={selectedMode} autoRotate={autoRotate} />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-transparent to-transparent dark:from-black/45" />

          <div className="absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2 md:inset-x-4 md:top-4">
            <div
              className="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-surface/85 p-1 shadow-lg dark:border-white/10 dark:bg-[#120d14]/80 backdrop-blur-md"
              role="group"
              aria-label={t("network.title")}
            >
              {modeTabs.map(({ mode, shortLabel }) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={selectedMode === mode}
                  aria-label={t(modeCopy[mode].label)}
                  aria-controls="fleet-model"
                  onClick={() => setSelectedMode(mode)}
                  className={`shrink-0 rounded-full px-2.5 py-1.5 text-[9px] font-bold tracking-[0.04em] transition-colors md:px-3 md:text-[10px] ${
                    selectedMode === mode
                      ? "bg-plum text-white shadow-sm dark:bg-[#f5efe5] dark:text-[#291c26]"
                      : "text-muted hover:bg-surface2 hover:text-heading dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
                  }`}
                >
                  <img
                    src={modeLogos[mode]}
                    alt=""
                    className="h-4 w-4 rounded-sm bg-[#f5efe5] p-0.5 object-contain"
                    aria-hidden="true"
                  />
                  {shortLabel}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={t(autoRotate ? "network.autoOrbitOn" : "network.autoOrbitOff")}
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((current) => !current)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface/85 px-2.5 py-2 text-[9px] font-semibold text-heading shadow-lg backdrop-blur-md transition hover:bg-surface2 dark:border-white/10 dark:bg-[#120d14]/80 dark:text-white/85 dark:hover:bg-white/10 md:px-3 md:text-[10px]"
            >
              <RotateCw className={`h-3 w-3 ${autoRotate ? "text-gold" : "text-muted dark:text-white/55"}`} />
              <span className="hidden sm:inline">
                {t(autoRotate ? "network.autoOrbitOn" : "network.autoOrbitOff")}
              </span>
            </button>
          </div>

          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-end justify-between gap-2 md:inset-x-4 md:bottom-4">
            <div className="max-w-[72%] rounded-2xl border border-line bg-surface/90 px-3 py-2 dark:border-white/10 dark:bg-[#120d14]/85 shadow-lg backdrop-blur-md">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-gold">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: modeAccents[selectedMode] }}
                  aria-hidden="true"
                />
                {t(copy.system)}
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-heading md:text-sm dark:text-white">
                {t(copy.label)}
              </p>
            </div>
            <span className="rounded-full border border-line bg-surface/85 px-2.5 py-1.5 text-[9px] text-muted dark:border-white/10 dark:bg-[#120d14]/75 dark:text-white/70 backdrop-blur-md md:text-[10px]">
              {t("network.dragHint")}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
