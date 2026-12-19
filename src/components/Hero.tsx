import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";

const modes = [
  { key: "network.metro", color: "#c72d32" },
  { key: "network.monorail", color: "#e7b53c" },
  { key: "network.lrt", color: "#d52b31" },
  { key: "network.brt", color: "#1678bd", soon: true },
  { key: "network.enr", color: "#ab864b", soon: true },
];

function RouteArt() {
  return (
    <svg
      viewBox="0 0 540 190"
      className="pointer-events-none absolute -top-2 end-0 -z-10 hidden h-[11.5rem] w-[34rem] max-w-none opacity-80 md:block rtl:-scale-x-100"
      fill="none"
      aria-hidden
    >
      <path
        className="route-line text-plum dark:text-gold"
        style={{ "--len": 700 } as React.CSSProperties}
        d="M10 165 C 110 165, 160 110, 260 110 S 400 25, 520 25"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.5"
      />
      <path
        className="route-line text-gold"
        style={{ "--len": 700, animationDelay: "0.8s" } as React.CSSProperties}
        d="M10 135 C 100 135, 170 175, 270 150 S 410 85, 520 85"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.75"
      />
      {[
        [260, 110, "text-plum dark:text-gold", 1.6],
        [270, 150, "text-gold", 1.9],
        [520, 25, "text-plum dark:text-gold", 2.3],
        [520, 85, "text-gold", 2.5],
      ].map(([x, y, c, d]) => (
        <g key={`${x}-${y}`} className={`route-stop ${c}`} style={{ "--d": `${(d as number) * 1000}ms` } as React.CSSProperties}>
          <circle cx={x as number} cy={y as number} r="12" fill="currentColor" opacity="0.12" />
          <circle cx={x as number} cy={y as number} r="6.5" fill="var(--bg)" stroke="currentColor" strokeWidth="3" />
        </g>
      ))}
    </svg>
  );
}

export default function Hero() {
  const { t } = useTranslation();
  return (
    <section className="site-container hero-stage pt-12 md:pt-[62px]">
      <div className="dot-grid pointer-events-none absolute -top-4 end-4 -z-10 hidden h-48 w-[28rem] opacity-60 md:block" aria-hidden />
      <RouteArt />

      <div className="rise flex items-center gap-2 border-b border-line pb-4 text-[11px] font-medium uppercase tracking-[.16em] text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" />
        {t("hero.eyebrow")}
      </div>

      <div className="mt-8 grid gap-10 md:mt-10 md:grid-cols-[minmax(0,1.36fr)_minmax(0,.64fr)] md:items-end md:gap-14">
        <h1 className="text-balance font-serif text-[clamp(2.6rem,6.6vw,5.2rem)] leading-[1.06] tracking-[-0.035em] text-heading">
          <span className="rise block text-ink" style={{ "--d": "80ms" } as React.CSSProperties}>{t("hero.l1")}</span>
          <span className="rise block text-plum dark:text-heading" style={{ "--d": "200ms" } as React.CSSProperties}>{t("hero.l2")}</span>
          <span className="rise block text-ink" style={{ "--d": "320ms" } as React.CSSProperties}>{t("hero.l3")}</span>
        </h1>

        <div className="rise border-s-2 border-gold py-1 ps-5 md:mb-2" style={{ "--d": "460ms" } as React.CSSProperties}>
          <p className="text-[15px] font-medium leading-snug text-heading">{t("hero.note")}</p>
          <p className="mt-4 max-w-[22rem] text-[14px] leading-7 text-muted">{t("hero.noteBody")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="#plan"
              className="btn-shine inline-flex items-center gap-2 rounded-md px-5 py-3 text-[14px] font-medium text-white shadow-[0_8px_22px_rgba(77,28,48,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(77,28,48,0.34)] active:translate-y-0"
            >
              {t("nav.plan")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </a>
            <Link to="/stations" className="btn-ghost">
              {t("nav.stations")}
            </Link>
          </div>
        </div>
      </div>

      <div className="rise mt-10 flex flex-wrap items-center gap-2.5 md:mt-12" style={{ "--d": "620ms" } as React.CSSProperties}>
        <span className="me-1 flex items-center gap-2 text-[11px] text-muted">
          <ArrowRight className="h-3.5 w-3.5 text-gold rtl:rotate-180" />
          {t("hero.noteFoot")}
        </span>
        {modes.map((m) => (
          <span key={m.key} className="mode-chip">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} aria-hidden />
            {t(m.key)}
            {"soon" in m ? <span className="text-[10px] text-muted">· {t("network.comingSoon")}</span> : null}
          </span>
        ))}
      </div>
    </section>
  );
}
