import { useTranslation } from "react-i18next";

// The one standing line about what MASAR covers. Shown near the planner and on the About page.
export default function CoverageNote({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  return <p className={`text-[11px] leading-relaxed text-muted ${className}`}>{t("coverage.note")}</p>;
}
