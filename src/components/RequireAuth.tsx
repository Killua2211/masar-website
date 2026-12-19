import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { authClient } from "../lib/auth";

// Shows the page only to signed-in users; everyone else goes to /signin.
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  if (isPending) return null;
  if (!session?.user) return <Navigate to="/signin" replace />;
  return <>{children}</>;
}
