import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { authClient } from "../lib/auth";

// The sign-in and sign-up pages are for signed-out visitors: a signed-in user goes to the home page.
export default function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return null;
  if (session?.user) return <Navigate to="/" replace />;
  return <>{children}</>;
}
