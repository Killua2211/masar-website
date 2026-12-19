import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { ArrowRight, Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import ThemeToggle from "./ThemeToggle";
import { authClient } from "../lib/auth";
import { avatarLetter, displayName } from "../lib/user";

const links = [
  { to: "/", key: "nav.plan" },
  { to: "/journey", key: "nav.journey" },
  { to: "/stations", key: "nav.stations" },
  { to: "/card", key: "nav.card" },
  { to: "/tickets", key: "nav.tickets" },
];

export default function Header() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const navigate = useNavigate();
  // End the session, then go to the home page (also if the service doesn't answer: the page must not stay "signed in").
  const signOut = async () => {
    try {
      await authClient.signOut();
    } catch {
      /* the session is cleared below either way */
    }
    navigate("/");
  };
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const lang = i18n.language === "ar" ? "ar" : "en";

  const toggleLang = () => {
    void i18n.changeLanguage(lang === "en" ? "ar" : "en");
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `relative whitespace-nowrap rounded-lg px-3 py-2 text-[13px] transition-all duration-200 ${
      isActive
        ? "bg-surface2 text-heading shadow-sm after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-gold"
        : "text-muted hover:bg-surface2 hover:text-heading"
    }`;

  return (
    <header className={`sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-xl transition-all duration-300 ${scrolled ? "is-scrolled" : ""}`}>
      <div className="site-container flex h-[68px] items-center gap-3 md:h-[78px]">
        <Link
          to="/"
          className="group flex items-center gap-3.5 text-heading transition-transform duration-300 hover:-translate-y-0.5"
          onClick={() => setOpen(false)}
        >
          <img
            src="/brand/masar-mark.png"
            alt=""
            className="h-8 w-16 border-e border-line object-contain pe-3 transition duration-300 group-hover:scale-105 group-hover:-rotate-1 group-hover:drop-shadow-[0_0_6px_rgba(171,134,75,0.35)] dark:brightness-[2.4]"
          />
          <span className="leading-none">
            <span className="block text-[15px] font-semibold tracking-[.18em] transition-colors duration-300 group-hover:text-plum dark:group-hover:text-gold">
              MASAR
            </span>
            <span className="mt-1 block text-[10px] text-muted transition-colors duration-300 group-hover:text-gold">
              مسار
            </span>
          </span>
        </Link>

        <nav className="ms-auto hidden items-center gap-1 xl:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === "/"} className={navClass}>
              {t(l.key)}
            </NavLink>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-1.5 sm:gap-3 xl:ms-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t("nav.language")}
            className="rounded-md px-2 py-2 text-[12px] tracking-wide transition-colors hover:bg-surface2 focus-visible:ring-2 focus-visible:ring-gold"
          >
            <span className={lang === "en" ? "font-semibold text-heading" : "text-muted"}>EN</span>
            <span className="mx-1 text-gold">/</span>
            <span className={lang === "ar" ? "font-semibold text-heading" : "text-muted"}>عربي</span>
          </button>

          {user ? (
            <>
              <span
                aria-label={t("nav.signedInAs", { name: displayName(user) })}
                title={displayName(user)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-plum text-[13px] font-medium text-white"
              >
                {avatarLetter(user)}
              </span>
              <span className="hidden max-w-[140px] truncate text-[13px] text-muted xl:inline">
                {displayName(user)}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="hidden whitespace-nowrap rounded-md border border-line bg-surface px-3 py-2 text-[13px] text-muted transition-colors hover:border-gold hover:text-heading xl:inline"
              >
                {t("nav.signout")}
              </button>
            </>
          ) : (
            <>
          <NavLink
            to="/signin"
            className={({ isActive }) =>
              `hidden whitespace-nowrap rounded-md border border-line px-3 py-2 text-[13px] transition-colors xl:inline ${
                isActive
                  ? "bg-surface2 text-heading"
                  : "bg-surface text-muted hover:border-gold hover:text-heading"
              }`
            }
          >
            {t("nav.signin")}
          </NavLink>
          <NavLink
            to="/signup"
            className={({ isActive }) =>
              `hidden items-center gap-1 whitespace-nowrap rounded-md px-3.5 py-2 text-[13px] font-medium text-white shadow-sm transition-all xl:inline-flex ${
                isActive ? "bg-plum-hover" : "btn-shine hover:-translate-y-0.5 hover:shadow-md"
              }`
            }
          >
            {t("nav.signup")}
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </NavLink>

            </>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={t("nav.menu")}
            aria-expanded={open}
            className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-surface2 hover:text-heading xl:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-line bg-bg xl:hidden">
          <nav className="site-container flex flex-col py-3">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `my-0.5 rounded-lg border-s-2 px-3 py-3 text-sm transition-colors ${
                    isActive
                      ? "border-gold bg-surface2 text-heading"
                      : "border-transparent text-muted hover:bg-surface2 hover:text-heading"
                  }`
                }
              >
                {t(l.key)}
              </NavLink>
            ))}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="my-0.5 rounded-lg border-s-2 border-transparent px-3 py-3 text-start text-sm text-muted transition-colors hover:bg-surface2 hover:text-heading"
              >
                {t("nav.signout")} ({displayName(user)})
              </button>
            ) : (
              <>
            <NavLink
              to="/signin"
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `my-0.5 rounded-lg border-s-2 px-3 py-3 text-sm transition-colors ${
                  isActive
                    ? "border-gold bg-surface2 text-heading"
                    : "border-transparent text-muted hover:bg-surface2 hover:text-heading"
                }`
              }
            >
              {t("nav.signin")}
            </NavLink>
            <NavLink
              to="/signup"
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `my-0.5 rounded-lg border-s-2 px-3 py-3 text-sm transition-colors ${
                  isActive
                    ? "border-gold bg-surface2 text-heading"
                    : "border-transparent text-muted hover:bg-surface2 hover:text-heading"
                }`
              }
            >
              {t("nav.signup")}
            </NavLink>
              </>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
