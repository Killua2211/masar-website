import { Component, type ErrorInfo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

// Catches an error thrown while rendering (or starting) the children, so one broken part
// shows a text message instead of taking the whole page down.
export default class ErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("MASAR error boundary caught:", error, info.componentStack);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Message for the whole app. Plain link instead of the router, in case the router itself failed.
export function AppErrorMessage() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="mx-auto max-w-xl px-6 py-24 text-center">
      <p className="font-serif text-2xl text-heading">{t("errorBoundary.title")}</p>
      <p className="mt-3 text-sm leading-6 text-muted">{t("errorBoundary.body")}</p>
      <a href="/" className="mt-6 inline-block text-sm text-heading underline underline-offset-4">
        {t("errorBoundary.reload")}
      </a>
    </div>
  );
}

// Message in place of the map. The rest of the planner keeps working.
export function MapErrorMessage() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="grid min-h-[160px] place-items-center rounded-2xl border border-line bg-surface p-6 text-center text-sm leading-6 text-muted"
    >
      {t("journey.mapError")}
    </div>
  );
}
