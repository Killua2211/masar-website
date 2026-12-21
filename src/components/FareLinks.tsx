import { useTranslation } from "react-i18next";

// No prices are shown or stored here: fares change, and the operators publish them. These are links only.
export const FARE_LINKS = {
  metro: "https://www.cairometro.gov.eg/en/bookings/4",
  mobility: "https://www.mobilitycairo.com/en/tickets/choose-your-ticket",
} as const;

export default function FareLinks({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const link = "text-heading underline underline-offset-4";
  return (
    <p className={`text-xs leading-5 text-muted ${className}`}>
      {t("fares.check")}{" "}
      <a href={FARE_LINKS.metro} target="_blank" rel="noreferrer" className={link}>
        {t("fares.metro")}
      </a>
      {" · "}
      <a href={FARE_LINKS.mobility} target="_blank" rel="noreferrer" className={link}>
        <bdi>{t("fares.mobility")}</bdi>
      </a>
    </p>
  );
}
