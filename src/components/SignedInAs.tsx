import { useTranslation } from "react-i18next";
import { authClient } from "../lib/auth";

// "Signed in as <email>" for pages that are only for signed-in users.
export default function SignedInAs() {
  const { t } = useTranslation();
  const { data: session } = authClient.useSession();
  if (!session?.user.email) return null;
  return (
    <p className="mt-2 text-sm text-muted" data-testid="signed-in-as">
      {t("nav.signedInAs", { name: session.user.email })}
    </p>
  );
}
