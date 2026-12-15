import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function CardSection() {
  const { t } = useTranslation();
  return (
    <section className="site-container py-16 md:py-20">
      <div className="grid min-h-[540px] items-center gap-10 md:grid-cols-[1.13fr_.87fr] md:gap-10">
        <div className="md:-translate-y-0.5">
          <p className="text-[11px] font-medium uppercase tracking-[.16em] text-muted">
            {t("card.eyebrow")}
          </p>
          <h2 className="mt-5 text-balance font-serif text-[clamp(2.4rem,5.1vw,4.25rem)] leading-[1.08] tracking-[-.03em]">
            <span className="block text-ink">{t("card.l1")}</span>
            <span className="block text-plum dark:text-heading">{t("card.l2")}</span>
            <span className="block text-ink">{t("card.l3")}</span>
          </h2>
          <p className="mt-5 max-w-[22rem] text-[15px] leading-8 text-muted">{t("card.body")}</p>
          <Link
            to="/card"
            className="mt-8 inline-flex items-center gap-2 rounded-md bg-plum px-5 py-3 text-[14px] font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
          >
            {t("card.cta")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </div>

        <div className="flex justify-center">
          <video
            className="h-[542px] w-[330px] max-w-full rounded-[44px] border-[16px] border-[#17181b] bg-[#17181b] object-contain shadow-xl transition-transform duration-300 hover:-translate-y-1"
            autoPlay
            loop
            controls
            playsInline
            muted
            preload="metadata"
            aria-label="MASAR campaign film, starts muted"
          >
            <source src="/campaign-v2.mp4" type="video/mp4" />
          </video>
        </div>
      </div>
    </section>
  );
}
