import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import PageHero from "../components/PageHero";
import { btnPrimary, btnSecondary } from "../lib/ui";

const email = "masar.team.eg@gmail.com";

export default function Contact() {
  const { t } = useTranslation();

  const questions = [
    { label: t("contactPage.q1"), to: "/stations" },
    { label: t("contactPage.q2"), mailto: `mailto:${email}?subject=${encodeURIComponent("Website & accessibility")}` },
    { label: t("contactPage.q3"), to: "/about" },
  ];

  return (
    <>
      <PageHero
        eyebrow={t("contactPage.eyebrow")}
        title={t("contactPage.title")}
        intro={t("contactPage.intro")}
      />

      <section className="mx-auto mt-8 grid w-full max-w-[1240px] gap-5 px-5 md:px-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-[0_14px_42px_rgba(44,35,41,0.07)] transition-all duration-200 hover:-translate-y-1 hover:border-gold/50 hover:shadow-md dark:shadow-[0_14px_42px_rgba(0,0,0,0.2)] md:p-8">
          <h2 className="text-lg font-semibold text-heading">{t("contactPage.emailTitle")}</h2>
          <a
            href={`mailto:${email}?subject=${encodeURIComponent("MASAR inquiry")}`}
            className="mt-4 inline-block rounded text-[15px] font-medium text-heading underline decoration-gold underline-offset-4 transition-colors hover:text-gold focus-visible:ring-2 focus-visible:ring-gold"
          >
            <bdi>{email}</bdi>
          </a>
          <p className="mt-4 max-w-md text-[13px] leading-relaxed text-muted">
            {t("contactPage.emailBody")}
          </p>

          <a
            href={`mailto:${email}?subject=${encodeURIComponent("MASAR inquiry")}`}
            className={`${btnPrimary} mt-5`}
          >
            {t("contactPage.write")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </a>
          <p className="mt-3 text-[12px] text-muted">{t("contactPage.writeNote")}</p>

        </div>

        <div className="flex flex-col rounded-2xl border border-line bg-surface p-6 shadow-[0_14px_42px_rgba(44,35,41,0.07)] transition-all duration-200 hover:-translate-y-1 hover:border-gold/50 hover:shadow-md dark:shadow-[0_14px_42px_rgba(0,0,0,0.2)] md:p-8">
          <h2 className="font-serif text-2xl leading-tight text-heading md:text-[30px]">
            {t("contactPage.rightTitle")}
          </h2>

          <ul className="mt-5 border-y border-line">
            {questions.map((q) => (
              <li key={q.label} className="border-b border-line last:border-b-0">
                {q.to ? (
                  <Link
                    to={q.to}
                    className="flex items-center justify-between gap-4 py-4 text-sm text-ink transition-colors hover:text-gold"
                  >
                    {q.label}
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted rtl:rotate-180" />
                  </Link>
                ) : (
                  <a
                    href={q.mailto}
                    className="flex items-center justify-between gap-4 py-4 text-sm text-ink transition-colors hover:text-gold"
                  >
                    {q.label}
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted rtl:rotate-180" />
                  </a>
                )}
              </li>
            ))}
          </ul>

          <p className="mt-6 max-w-md text-[13px] leading-relaxed text-muted">
            {t("contactPage.urgent")}
          </p>

          <Link to="/about" className={`${btnSecondary} mt-6 self-start`}>
            {t("contactPage.more")}
          </Link>
        </div>
      </section>
    </>
  );
}
