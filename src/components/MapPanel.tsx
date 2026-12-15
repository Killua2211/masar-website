import MapView, { type Place } from "./MapView";

export default function MapPanel({ start = null }: { start?: Place | null }) {
  return <MapView start={start} destination={null} tab="start" showTabs={false} />;
}
