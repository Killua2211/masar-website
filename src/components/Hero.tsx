import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";

export default function Hero() {
  const { t } = useTranslation();
  return (
    <section className="site-container pt-12 md:pt-[62px]">
      <div className="flex items-center gap-2 border-b border-line pb-4 text-[11px] font-medium uppercase tracking-[.16em] text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" />
        {t("hero.eyebrow")}
      </div>

      <div className="mt-8 grid gap-10 md:-translate-y-1 md:mt-9 md:grid-cols-[minmax(0,1.36fr)_minmax(0,.64fr)] md:items-end md:gap-14">
        <h1 className="text-balance font-serif text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.09] tracking-[-0.035em] text-heading md:-translate-y-2">
          <span className="block text-ink">{t("hero.l1")}</span>
          <span className="block text-plum dark:text-heading">{t("hero.l2")}</span>
          <span className="block text-ink">{t("hero.l3")}</span>
        </h1>

        <div className="border-s-2 border-gold py-1 ps-5 md:mb-2 md:-translate-y-2.5">
          <p className="text-[15px] font-medium leading-snug text-heading">{t("hero.note")}</p>
          <p className="mt-4 max-w-[22rem] text-[14px] leading-7 text-muted">
            {t("hero.noteBody")}
          </p>
          <p className="mt-6 flex items-center gap-2 text-[11px] text-muted">
            <ArrowRight className="h-3.5 w-3.5 text-gold rtl:rotate-180" />
            {t("hero.noteFoot")}
          </p>
        </div>
      </div>
    </section>
  );
}
