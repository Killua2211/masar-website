import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { fieldBox } from "../lib/ui";

type Props = { mode: "signin" | "signup" };

export default function AccountForm({ mode }: Props) {
  const { t } = useTranslation();
  const isSignUp = mode === "signup";
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSignUp) {
      const values = new FormData(event.currentTarget);
      if (values.get("password") !== values.get("confirmPassword")) {
        setStatus(t("account.passwordMismatch"));
        return;
      }
    }

    setStatus(t("account.notConnected"));
  };

  const showProviderNotice = () => setStatus(t("account.providerNotConnected"));

  return (
    <section className="mx-auto grid w-full max-w-[1164px] gap-8 px-5 pb-14 pt-10 md:px-0 lg:grid-cols-[535px_minmax(0,1fr)] lg:gap-[90px] lg:pt-[62px]">
      <aside
        className={`relative min-h-[440px] overflow-hidden rounded-2xl bg-plum text-[#FAF2E3] shadow-[0_24px_70px_rgba(31,12,22,0.16)] dark:bg-[#4D1C30] p-7 md:min-h-[500px] md:p-10 ${
          isSignUp ? "lg:mt-[276px]" : "lg:mt-[98px]"
        } lg:min-h-[560px] lg:p-12`}
      >
        <svg
          viewBox="0 0 300 240"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-8 -end-8 h-60 w-72 opacity-20"
        >
          <path
            d="M-10 220 78 187c19-7 34-17 48-32l38-41c13-14 29-22 49-24l97-8"
            stroke="#D3B578"
            strokeWidth="2"
          />
          <path
            d="m-4 238 92-29c19-6 34-16 48-32l35-39c15-17 30-25 52-28l83-10"
            stroke="#9BB7BD"
            strokeWidth="2"
          />
          <circle cx="126" cy="155" r="5" fill="#FAF2E3" />
          <circle cx="213" cy="90" r="5" fill="#FAF2E3" />
        </svg>
        <div>
          <img
            src="/brand/masar-mark.png"
            alt=""
            className="-ms-1 h-8 w-16 object-contain brightness-[2.4]"
          />
          <p className="mt-10 text-[11px] font-medium uppercase tracking-[.18em] text-white/70">
            {t("account.panelEyebrow")}
          </p>
          <h1 className="relative mt-7 max-w-md font-serif text-4xl leading-[1.25] md:text-5xl">
            <span className="block">{t("account.panelLine1")}</span>
            <span className="block">{t("account.panelLine2")}</span>
            <span className="block">{t("account.panelLine3")}</span>
          </h1>
          <p className="relative mt-6 max-w-sm text-sm leading-7 text-white/75">
            {t("account.panelBody")}
          </p>
        </div>
      </aside>

      <div className="min-w-0 max-w-[513px]">
        <div
          className="grid grid-cols-2 border-b border-line"
          role="tablist"
          aria-label={t("account.access")}
        >
          <NavLink
            to="/signin"
            role="tab"
            aria-selected={!isSignUp}
            className={({ isActive }) =>
              `border-b-2 py-3 text-center text-sm transition-colors duration-200 ${
                isActive
                  ? "border-plum font-medium text-heading"
                  : "border-transparent text-muted hover:text-heading"
              }`
            }
          >
            {t("account.signIn")}
          </NavLink>
          <NavLink
            to="/signup"
            role="tab"
            aria-selected={isSignUp}
            className={({ isActive }) =>
              `border-b-2 py-3 text-center text-sm transition-colors duration-200 ${
                isActive
                  ? "border-plum font-medium text-heading"
                  : "border-transparent text-muted hover:text-heading"
              }`
            }
          >
            {t("account.signUp")}
          </NavLink>
        </div>

        <div className="pt-8">
          <h2 className="font-serif text-3xl leading-tight text-heading md:text-[34px]">
            {isSignUp ? t("account.signUpTitle") : t("account.signInTitle")}
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            {isSignUp ? t("account.signUpBody") : t("account.signInBody")}
          </p>

          <div className="mt-6 grid gap-3">
            <button
              type="button"
              onClick={showProviderNotice}
              className="relative flex w-full items-center justify-center rounded-lg border border-line bg-surface px-4 py-3 text-sm text-heading transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:bg-surface2 hover:shadow-sm active:translate-y-0"
            >
              <svg
                viewBox="0 0 48 48"
                aria-hidden="true"
                className="absolute start-5 h-4 w-4"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.27 5.46-4.7 7.15l7.23 5.59c4.22-3.89 7.51-9.62 7.51-17.21z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19C.92 16.63 0 20.2 0 24s.92 7.37 2.53 10.78l8-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.23-5.59c-2.01 1.35-4.57 2.15-8.68 2.15-6.26 0-11.57-4.22-13.48-9.91l-8 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{t("account.google")}</span>
            </button>
            <button
              type="button"
              onClick={showProviderNotice}
              className="relative flex w-full items-center justify-center rounded-lg border border-line bg-surface px-4 py-3 text-sm text-heading transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:bg-surface2 hover:shadow-sm active:translate-y-0"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="absolute start-5 h-[18px] w-[18px] fill-current"
              >
                <path d="M16.365 1.43c0 1.14-.416 2.295-1.25 3.463-.996 1.4-2.205 2.197-3.54 2.065-.017-.137-.027-.28-.027-.43 0-1.095.477-2.267 1.32-3.224.42-.485.954-.889 1.6-1.212.645-.316 1.254-.493 1.825-.523.05.247.072.493.072.74zm4.344 14.19c-.275.628-.6 1.207-.973 1.74-.512.732-.93 1.24-1.25 1.53-.497.475-1.03.719-1.6.733-.41 0-.902-.117-1.476-.354-.576-.237-1.105-.353-1.588-.353-.506 0-1.05.116-1.636.353-.586.237-1.06.36-1.42.372-.548.025-1.094-.226-1.64-.75-.346-.306-.782-.833-1.306-1.58-.563-.8-1.026-1.73-1.39-2.79-.389-1.141-.583-2.246-.583-3.314 0-1.223.265-2.279.795-3.166.416-.702.974-1.257 1.676-1.664.702-.407 1.462-.614 2.28-.627.448 0 1.037.14 1.77.414.73.276 1.2.416 1.407.416.155 0 .677-.164 1.56-.49.836-.303 1.542-.428 2.12-.378 1.566.126 2.745.744 3.53 1.858-1.4.848-2.092 2.034-2.078 3.556.012 1.264.468 2.315 1.37 3.151.41.39.869.69 1.376.9-.11.318-.227.62-.355.91z" />
              </svg>
              <span>{t("account.apple")}</span>
            </button>
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] text-muted">
            <span className="h-px flex-1 bg-line" />
            <span>{t("account.orEmail")}</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            {isSignUp ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs text-ink">
                    {t("account.firstName")}
                    <input
                      name="firstName"
                      autoComplete="given-name"
                      placeholder={t("account.firstName")}
                      required
                      className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
                    />
                  </label>
                  <label className="block text-xs text-ink">
                    {t("account.lastName")}
                    <input
                      name="lastName"
                      autoComplete="family-name"
                      placeholder={t("account.lastName")}
                      required
                      className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
                    />
                  </label>
                </div>
                <label className="block text-xs text-ink">
                  {t("account.phone")}
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder={t("account.phonePlaceholder")}
                    className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
                  />
                  <span className="mt-1 block text-[10px] text-muted">{t("account.phoneHint")}</span>
                </label>
              </>
            ) : null}

            <label className="block text-xs text-ink">
              {t("account.email")}
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder={t("account.emailPlaceholder")}
                required
                className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
              />
            </label>

            <label className="block text-xs text-ink">
              {t("account.password")}
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                minLength={8}
                required
                className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
              />
            </label>
            <p className="text-[11px] leading-5 text-muted">{t("account.passwordHint")}</p>

            {isSignUp ? (
              <label className="block text-xs text-ink">
                {t("account.confirmPassword")}
                <input
                  name="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  className={`${fieldBox} mt-2 transition-all duration-200 focus:ring-2 focus:ring-gold/20`}
                />
              </label>
            ) : null}

            <label className="flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(event) => setShowPassword(event.target.checked)}
                className="h-4 w-4 accent-plum focus:ring-2 focus:ring-gold/30"
              />
              {t("account.showPassword")}
            </label>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-md bg-plum px-5 py-3.5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-plum-hover hover:shadow-md active:translate-y-0"
            >
              {isSignUp ? t("account.createAccount") : t("account.continue")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </button>

            {status ? (
              <p
                role="status"
                className="rounded-md border border-line px-4 py-3 text-xs leading-5 text-muted"
              >
                {status}
              </p>
            ) : null}
          </form>

          <p className="mt-5 text-start text-[11px] leading-5 text-muted">
            {t("account.frontendOnly")}
          </p>

          <p className="mt-5 text-center text-sm text-muted">
            {isSignUp ? t("account.haveAccount") : t("account.noAccount")}{" "}
            <Link
              to={isSignUp ? "/signin" : "/signup"}
              className="font-medium text-heading underline underline-offset-4"
            >
              {isSignUp ? t("account.signIn") : t("account.createAccount")}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
