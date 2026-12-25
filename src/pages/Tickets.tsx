import { useTranslation } from "react-i18next";
import { Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { btnSecondary } from "../lib/ui";
import PageHero from "../components/PageHero";
import SignedInAs from "../components/SignedInAs";
import FareLinks from "../components/FareLinks";
import { BOOKING_LINKS } from "../lib/cityInfo";

export default function Tickets() {
  const { t } = useTranslation();

  return (
    <>
      <PageHero eyebrow={t("ticketsPage.eyebrow")} title={t("ticketsPage.title")} />
      <section className="site-container mt-8 pb-14">
        <SignedInAs />
        <div
          role="status"
          className="flex max-w-2xl items-start gap-4 rounded-2xl border border-line bg-surface p-6 shadow-[0_14px_42px_rgba(44,35,41,0.07)] dark:shadow-[0_14px_42px_rgba(0,0,0,0.2)] md:p-8"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line bg-surface2 text-gold">
            <Ticket className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm leading-6 text-muted">{t("ticketsPage.unavailable")}</p>
            <ul className="mt-4 space-y-2 text-sm">
              {BOOKING_LINKS.map((link) => (
                <li key={link.id}>
                  <a href={link.url} target="_blank" rel="noreferrer" className="text-heading underline underline-offset-4">
                    {t(`ticketsPage.links.${link.id}`)}
                  </a>
                </li>
              ))}
            </ul>
            <FareLinks className="mt-4" />
            <Link to="/" className={`${btnSecondary} mt-5`}>
              {t("common.goHome")}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
