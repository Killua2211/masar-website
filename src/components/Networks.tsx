import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

const enrUrl = "https://obs.enr.gov.eg/o-city/obs/enr/railway/ar/booktickets";

const modes = [
  { key: "network.metro", img: "/modes/metro.png", darkImg: "/modes/metro-dark.png" },
  { key: "network.monorail", img: "/modes/monorail.png" },
  { key: "network.lrt", img: "/modes/lrt.png", darkImg: "/modes/lrt-dark.png" },
  { key: "network.brt", img: "/modes/brt.png" },
  { key: "network.enr", img: "/modes/enr.png", darkImg: "/modes/enr-dark.png", href: enrUrl },
];

export default function Networks() {
  const { t } = useTranslation();
  return (
    <section className="site-container mt-12 border-y border-line py-[34px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-serif text-2xl text-heading md:text-[28px]">{t("network.title")}</h2>
        <Link
          to="/stations"
          className="inline-flex items-center gap-1.5 text-[12px] text-muted transition-colors hover:text-heading"
        >
          {t("network.link")}
          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {modes.map(({ key, img, darkImg, href }) => {
          const cardClass =
            "group flex min-h-[178px] flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface px-3 py-6 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-gold/60 hover:bg-surface2/50 hover:shadow-md";
          const content = (
            <>
              <span className="grid h-16 w-24 place-items-center rounded-lg border border-black/5 bg-white/80 p-3 shadow-sm transition-transform duration-200 group-hover:scale-[1.03] dark:border-line dark:bg-surface2">
                {darkImg ? (
                  <>
                    <img src={img} alt={t(key)} className="h-10 w-20 object-contain dark:hidden" />
                    <img src={darkImg} alt="" className="hidden h-10 w-20 object-contain dark:block" />
                  </>
                ) : (
                  <img src={img} alt={t(key)} className="h-10 w-20 object-contain" />
                )}
              </span>
              <span className="flex items-center gap-1.5 text-[12px] leading-tight text-heading">
                {t(key)}
                <ArrowRight className="h-3 w-3 text-gold rtl:rotate-180" />
              </span>
            </>
          );
          return href ? (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noreferrer"
              className={cardClass}
            >
              {content}
            </a>
          ) : (
            <Link key={key} to="/stations" className={cardClass}>
              {content}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
