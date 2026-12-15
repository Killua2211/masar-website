import { useTranslation } from "react-i18next";
import { Smartphone } from "lucide-react";

export default function AppPromo() {
  const { t } = useTranslation();
  return (
    <section className="site-container border-b border-line py-16 md:py-20">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-12">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">
            {t("app.eyebrow")}
          </p>
          <h2 className="mt-5 font-serif text-[clamp(2.4rem,4.9vw,4rem)] leading-[1.08] tracking-[-.03em]">
            <span className="block text-ink">{t("app.titleFirst")}</span>
            <span className="block text-plum dark:text-heading">{t("app.titleSecond")}</span>
          </h2>
          <p className="mt-4 max-w-[27rem] text-[16px] leading-7 text-muted">{t("app.body")}</p>
        </div>

        <div className="lift card-edge relative flex h-[320px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface2 p-8 text-center shadow-[0_16px_50px_rgba(44,35,41,0.08)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.24)]">
          <span className="pointer-events-none absolute -end-10 -top-12 h-44 w-44 rounded-full border border-gold/20" aria-hidden />
          <span className="pointer-events-none absolute -end-4 -top-6 h-32 w-32 rounded-full border border-gold/15" aria-hidden />
          <span className="relative grid h-16 w-16 place-items-center rounded-full border border-line bg-surface shadow-sm">
            <Smartphone className="h-8 w-8 text-gold" strokeWidth={1.5} />
          </span>
          <p className="mt-5 text-lg font-semibold text-heading">{t("app.statusTitle")}</p>
          <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{t("app.statusBody")}</p>
        </div>
      </div>
    </section>
  );
}
