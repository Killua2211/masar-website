import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// The map's web worker must be an explicit file in the production build, otherwise it fails to load.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useTranslation } from "react-i18next";
import { MapErrorMessage } from "./ErrorBoundary";
import { stationName, type RouteOption } from "../lib/api";

maplibregl.setWorkerUrl(workerUrl);

// Brand colors: maroon and gold for the legs, dark brown for outlines.
const LEG_COLORS = ["#4D1C31", "#AA864A"];
const OUTLINE = "#211916";
const CAIRO: [number, number] = [31.2357, 30.0444];

export default function JourneyMap({ route }: { route: RouteOption | null }) {
  const { i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Create the map once. OpenFreeMap tiles are free and need no key.
  useEffect(() => {
    if (!container.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
      container: container.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: CAIRO,
      zoom: 10,
      attributionControl: false,
      });
    } catch (error) {
      // For example no WebGL: show a text message instead of crashing the page.
      console.error("MASAR: the map could not start", error);
      setFailed(true);
      return;
    }
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      }),
    );
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource("legs", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("stops", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "legs",
        type: "line",
        source: "legs",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5 },
      });
      map.addLayer({
        id: "stops",
        type: "circle",
        source: "stops",
        paint: {
          "circle-radius": ["case", ["get", "big"], 7, 4.5],
          "circle-color": "#FAF3E3",
          "circle-stroke-color": OUTLINE,
          "circle-stroke-width": 2,
        },
      });
      map.on("click", "stops", (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        new maplibregl.Popup({ closeButton: false })
          .setLngLat(event.lngLat)
          .setText(String(feature.properties?.name ?? ""))
          .addTo(map);
      });
      map.on("mouseenter", "stops", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "stops", () => (map.getCanvas().style.cursor = ""));
      setReady(true);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // Draw the selected route.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const legsSource = map.getSource("legs") as maplibregl.GeoJSONSource;
    const stopsSource = map.getSource("stops") as maplibregl.GeoJSONSource;
    const bounds = new maplibregl.LngLatBounds();
    const legFeatures: GeoJSON.Feature[] = [];
    const stopFeatures: GeoJSON.Feature[] = [];

    route?.legs.forEach((leg, index) => {
      const points = leg.stations.filter((s) => s.lat != null && s.lon != null);
      const coords = points.map((s) => [s.lon, s.lat] as [number, number]);
      if (coords.length > 1) {
        legFeatures.push({
          type: "Feature",
          properties: { color: LEG_COLORS[index % LEG_COLORS.length] },
          geometry: { type: "LineString", coordinates: coords },
        });
      }
      points.forEach((s, i) => {
        bounds.extend([s.lon, s.lat]);
        stopFeatures.push({
          type: "Feature",
          properties: { name: stationName(s, lang), big: i === 0 || i === points.length - 1 },
          geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        });
      });
    });

    legsSource.setData({ type: "FeatureCollection", features: legFeatures });
    stopsSource.setData({ type: "FeatureCollection", features: stopFeatures });
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 600 });
  }, [route, ready, lang]);

  if (failed) return <MapErrorMessage />;
  return <div ref={container} className="h-[320px] w-full overflow-hidden rounded-2xl border border-line md:h-[460px]" dir="ltr" />;
}
