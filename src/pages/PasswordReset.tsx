import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { fieldBox } from "../lib/ui";
import { authClient } from "../lib/auth";

// mode "request": ask for an email and send a reset link.
// mode "reset": the link in the email lands here with ?token=...
export default function PasswordReset({ mode }: { mode: "request" | "reset" }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setStatus("");
    try {
      if (mode === "request") {
        const { error } = await authClient.requestPasswordReset({
          email: String(values.get("email")),
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) setStatus(error.message || t("account.genericError"));
        else setSent(true);
      } else {
        const password = String(values.get("password"));
        if (password !== values.get("confirmPassword")) {
          setStatus(t("account.passwordMismatch"));
        } else {
          const { error } = await authClient.resetPassword({ newPassword: password, token: token ?? "" });
          if (error) setStatus(error.message || t("account.genericError"));
          else navigate("/signin");
        }
      }
    } catch {
      setStatus(t("account.genericError"));
    } finally {
      setBusy(false);
    }
  };

  const invalid = mode === "reset" && !token;

  return (
    <section className="mx-auto w-full max-w-[513px] px-5 pb-14 pt-10 md:px-0 lg:pt-[62px]">
      <h1 className="font-serif text-3xl leading-tight text-heading md:text-[34px]">
        {mode === "request" ? t("account.forgotTitle") : t("account.resetTitle")}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {invalid ? t("account.resetInvalid") : mode === "request" ? t("account.forgotBody") : t("account.resetBody")}
      </p>

      {sent ? (
        <p role="status" className="mt-6 rounded-md border border-line px-4 py-3 text-xs leading-5 text-muted">
          {t("account.resetSent")}
        </p>
      ) : invalid ? null : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          {mode === "request" ? (
            <label className="block text-xs text-ink">
              {t("account.email")}
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder={t("account.emailPlaceholder")}
                required
                className={`${fieldBox} mt-2`}
              />
            </label>
          ) : (
            <>
              <label className="block text-xs text-ink">
                {t("account.newPassword")}
                <input name="password" type="password" autoComplete="new-password" minLength={8} required className={`${fieldBox} mt-2`} />
              </label>
              <label className="block text-xs text-ink">
                {t("account.confirmPassword")}
                <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required className={`${fieldBox} mt-2`} />
              </label>
            </>
          )}
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center rounded-md bg-plum px-5 py-3.5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-plum-hover disabled:opacity-60"
          >
            {mode === "request" ? t("account.sendResetLink") : t("account.resetPassword")}
          </button>
          {status ? (
            <p role="status" className="rounded-md border border-line px-4 py-3 text-xs leading-5 text-muted">
              {status}
            </p>
          ) : null}
        </form>
      )}

      <p className="mt-5 text-center text-sm text-muted">
        <Link to="/signin" className="font-medium text-heading underline underline-offset-4">
          {t("account.backToSignIn")}
        </Link>
      </p>
    </section>
  );
}
