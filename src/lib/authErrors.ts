// The auth service answers with a code (Better Auth). Turn it into a plain message in the page language.
// No status or no code means the request never got a normal answer (blocked, offline, server down).
export function authErrorKey(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  const code = error?.code ?? "";
  if (code === "INVALID_EMAIL_OR_PASSWORD" || code === "INVALID_PASSWORD" || code === "USER_NOT_FOUND") return "account.errWrongPassword";
  if (code.startsWith("USER_ALREADY_EXISTS")) return "account.errAccountExists";
  if (code === "EMAIL_NOT_VERIFIED") return "account.errNotVerified";
  if (code === "PASSWORD_TOO_SHORT") return "account.errPasswordShort";
  if (error?.status === 429) return "account.errTooMany";
  if (!error?.status || error.status >= 500 || code === "INVALID_ORIGIN") return "account.errUnreachable";
  return "account.genericError";
}

