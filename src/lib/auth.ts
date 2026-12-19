import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

// Neon Auth (Managed Better Auth). The URL is public; it comes from .env.local
// (VITE_NEON_AUTH_URL) and must also be set on the hosting provider.
export const authClient = createAuthClient(import.meta.env.VITE_NEON_AUTH_URL, {
  adapter: BetterAuthReactAdapter(),
});
