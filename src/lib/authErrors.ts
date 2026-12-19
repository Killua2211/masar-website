// The auth service answers with a code. The Neon client turns Better Auth codes into Supabase-style ones
// ("invalid_credentials", "user_already_exists", ...) and throws; older paths return the raw Better Auth code
// ("INVALID_EMAIL_OR_PASSWORD"). Both spellings are handled. No status (0 or missing) means the request never got
// a normal answer (blocked, offline), and 5xx means the service is down.
export function authErrorKey(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  const code = (error?.code ?? "").toLowerCase();
  if (["invalid_credentials", "invalid_email_or_password", "invalid_password", "user_not_found"].includes(code)) return "account.errWrongPassword";
  // The Neon client reports an existing account as "validation_failed" (422) with the service message.
  if (/already exists/i.test(error?.message ?? "") || code.startsWith("user_already_exists") || code === "email_exists" || code === "signup_disabled_exists") return "account.errAccountExists";
  if (code === "email_not_confirmed" || code === "email_not_verified") return "account.errNotVerified";
  if (code === "weak_password" || code === "password_too_short") return "account.errPasswordShort";
  if (error?.status === 429 || code === "over_request_rate_limit") return "account.errTooMany";
  if (!error?.status || error.status >= 500 || code === "invalid_origin") return "account.errUnreachable";
  return "account.genericError";
}
