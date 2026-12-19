import { lazy, Suspense } from "react";
import { ArrowUpRight, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import ErrorBoundary, { MapErrorMessage } from "./ErrorBoundary";

// The same MapLibre / OpenFreeMap map as the journey page. Loaded only when the page needs it.
const JourneyMap = lazy(() => import("./JourneyMap"));

const CAIRO_CENTER: [number, number] = [30.0444, 31.2357];

export type Place = { name: string; pos?: [number, number] | null };
export type MapTab = "start" | "destination";

type Props = {
  start: Place | null;
  destination: Place | null;
  tab: MapTab;
  onTab?: (tab: MapTab) => void;
  showTabs?: boolean;
};

export default function MapView({ start, destination, tab, onTab, showTabs = true }: Props) {
  const { t } = useTranslation();
  const place = tab === "start" ? start : destination;
  const pos = place?.pos ?? null;
  const title = pos && place ? place.name : t("map.overview");
  const caption = !place
    ? t("map.overviewCaption")
    : pos
      ? t("map.pinCaption")
      : t("map.noCoords");
  const openHref = pos
    ? `https://www.openstreetmap.org/?mlat=${pos[0]}&mlon=${pos[1]}#map=15/${pos[0]}/${pos[1]}`
    : `https://www.openstreetmap.org/#map=12/${CAIRO_CENTER[0]}/${CAIRO_CENTER[1]}`;

  return (
    <div className="flex h-full flex-col overflow-hidden border-line max-lg:border-0 lg:rounded-2xl lg:border bg-surface shadow-[0_16px_50px_rgba(44,35,41,0.08)] dark:shadow-[0_16px_50px_rgba(0,0,0,0.24)]">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <span className="flex items-center gap-2 text-[12px] text-muted">
          <MapPin className="h-4 w-4 text-gold" />
          {t("map.title")}
        </span>
        {showTabs && onTab ? (
          <div className="flex overflow-hidden rounded-md border border-line text-[12px]">
            {(["start", "destination"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onTab(k)}
                aria-pressed={tab === k}
                className={`px-4 py-2 transition-colors duration-200 ${
                  tab === k ? "bg-surface2 text-heading" : "text-muted hover:text-heading"
                }`}
              >
                {t(`map.${k}`)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="h-[280px] w-full md:h-[340px] lg:h-auto lg:min-h-[340px] lg:flex-1">
        <ErrorBoundary fallback={<MapErrorMessage />}>
          <Suspense fallback={null}>
            <JourneyMap route={null} fill />
          </Suspense>
        </ErrorBoundary>
      </div>

      <div className="flex items-start justify-between gap-3 px-5 py-4">
        <div>
          <p className="text-sm font-medium text-heading">{title}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{caption}</p>
        </div>
        <a
          href={openHref}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1 rounded text-[11px] text-heading underline decoration-gold underline-offset-2 transition-colors hover:text-gold"
        >
          {t("map.open")}
          <ArrowUpRight className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
