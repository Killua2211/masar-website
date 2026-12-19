import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { InstagramIcon, instagramUrl } from "./InstagramLink";

export default function Footer() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-surface/50 shadow-[0_-10px_30px_rgba(44,35,41,0.025)]">
      <div className="site-container pt-11 pb-6">
        <div className="grid gap-9 pb-9 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Link
              to="/"
              className="group inline-flex items-center gap-2.5 text-heading transition-transform duration-300 hover:-translate-y-0.5"
            >
              <img
                src="/brand/masar-mark.png"
                alt=""
                className="h-8 w-[4.25rem] border-e border-line object-contain pe-3 transition duration-300 group-hover:scale-105 group-hover:-rotate-1 group-hover:drop-shadow-[0_0_6px_rgba(171,134,75,0.35)] dark:brightness-150"
              />
              <span className="text-[11px] font-semibold tracking-[.2em] transition-colors duration-300 group-hover:text-gold">
                MASAR | مسار
              </span>
            </Link>
            <p className="mt-6 max-w-xs font-serif text-2xl leading-8 text-heading">{t("footer.heading")}</p>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
              {t("footer.body")}
            </p>
          </div>

          <div>
            <p className="mb-3 text-sm font-semibold text-heading">
              {t("footer.discover")}
            </p>
            <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 text-sm">
              {[
                ["/", "nav.plan"],
                ["/journey", "nav.journey"],
                ["/stations", "nav.stations"],
                ["/card", "nav.card"],
                ["/tickets", "nav.tickets"],
                ["/about", "nav.about"],
                ["/contact", "nav.contact"],
              ].map(([to, key]) => (
                <li key={key}>
                  <Link
                    to={to}
                    className="inline-flex text-ink transition-all duration-200 hover:translate-x-0.5 hover:text-gold rtl:hover:-translate-x-0.5"
                  >
                    {t(key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-3 text-sm font-semibold text-heading">{t("footer.contactHeading")}</p>
            <a
              href="mailto:masar.team.eg@gmail.com"
              className="mt-4 inline-flex min-h-11 max-w-full items-center break-all rounded text-sm text-ink underline decoration-gold underline-offset-4 focus-visible:ring-2 focus-visible:ring-gold"
            >
              {t("footer.email")}
            </a>
            <p className="mt-2 text-sm leading-6 text-muted">
              {t("footer.contactBody")}
            </p>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("contactPage.instagram")}
              title={t("contactPage.instagram")}
              className="mt-4 grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-heading transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:text-gold hover:shadow-md focus-visible:ring-2 focus-visible:ring-gold"
            >
              <InstagramIcon className="h-[18px] w-[18px]" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs leading-6 text-muted">
          <span>MASAR · {t("brand.city")}</span>
          <span>© {year} MASAR | مسار</span>
        </div>
        <p className="border-t border-line pt-4 text-xs leading-6 text-muted">{t("footer.disclaimer")}</p>
      </div>
    </footer>
  );
}
