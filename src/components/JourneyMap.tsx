import { useEffect, useRef, useState } from "react";
import type { Feature } from "geojson";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// The map's web worker must be an explicit file in the production build, otherwise it fails to load.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useTranslation } from "react-i18next";
import { MapErrorMessage } from "./ErrorBoundary";
import { isAccess, stationName, type Outside, type Place, type RouteOption } from "../lib/api";
import { circleRing } from "../lib/locate";

maplibregl.setWorkerUrl(workerUrl);

// Brand colors: maroon and gold for the legs, dark brown for outlines.
const LEG_COLORS = ["#4D1C31", "#AA864A"];
const OUTLINE = "#211916";
const CAIRO: [number, number] = [31.2357, 30.0444];
const BLUE = "#1A73E8"; // the "Your location" dot, as on a map app
type Mine = { from: Place | null; to: Place | null };

// fill: take the height of the parent (the home page overview) instead of the journey page height.
export default function JourneyMap({ route, outside = null, fill = false, mine = null }: { route: RouteOption | null; outside?: Outside | null; fill?: boolean; mine?: Mine | null }) {
  const { i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const labelMarkers = useRef<maplibregl.Marker[]>([]);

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
      map.addSource("me", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      // "Your location": the accuracy area (translucent), then the blue dot with a white ring.
      map.addLayer({ id: "me-area", type: "fill", source: "me", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": BLUE, "fill-opacity": 0.15 } });
      map.addLayer({ id: "me-area-line", type: "line", source: "me", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": BLUE, "line-opacity": 0.4, "line-width": 1 } });
      map.addLayer({
        id: "legs",
        type: "line",
        source: "legs",
        filter: ["!=", ["get", "kind"], "uncovered"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 5 },
      });
      // The part MASAR does not cover: a dashed straight line, no time, no route.
      map.addLayer({
        id: "uncovered",
        type: "line",
        source: "legs",
        filter: ["==", ["get", "kind"], "uncovered"],
        layout: { "line-cap": "butt" },
        paint: { "line-color": OUTLINE, "line-width": 3, "line-dasharray": [2, 2] },
      });
      map.addLayer({
        id: "stops",
        type: "circle",
        source: "stops",
        paint: {
          "circle-radius": ["case", ["get", "pin"], 9, ["get", "big"], 7, 4.5],
          "circle-color": ["case", ["get", "pin"], LEG_COLORS[0], "#FAF3E3"],
          "circle-stroke-color": OUTLINE,
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "me-dot",
        type: "circle",
        source: "me",
        filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-radius": 8, "circle-color": BLUE, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3 },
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
    const legFeatures: Feature[] = [];
    const stopFeatures: Feature[] = [];
    const meFeatures: Feature[] = [];
    // The person's own position is drawn as the blue dot with its accuracy area, not as a pin.
    const addMine = (place: Place) => {
      bounds.extend([place.lon, place.lat]);
      meFeatures.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [place.lon, place.lat] } });
      const radius = place.mine?.accuracy_m ?? 0;
      if (radius > 0) {
        meFeatures.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [circleRing(place.lon, place.lat, radius)] } });
      }
    };

    labelMarkers.current.forEach((m) => m.remove());
    labelMarkers.current = [];
    const addPin = (lon: number, lat: number, name: string) => {
      bounds.extend([lon, lat]);
      stopFeatures.push({
        type: "Feature",
        properties: { name, big: true, pin: true },
        geometry: { type: "Point", coordinates: [lon, lat] },
      });
    };
    const label = lang === "ar" ? "غير مغطى من مسار" : "Not covered by MASAR";

    let rideIndex = 0;
    route?.legs.forEach((leg) => {
      if (isAccess(leg)) {
        const a = leg.from;
        const b = leg.to;
        if (leg.type === "walk") {
          // No router geometry when the walk was estimated from the distance: draw a straight line.
          const line = leg.geometry ?? [[a.lon, a.lat], [b.lon, b.lat]];
          legFeatures.push({
            type: "Feature",
            properties: { color: LEG_COLORS[1], kind: "walk" },
            geometry: { type: "LineString", coordinates: line },
          });
          line.forEach(([lon, lat]) => bounds.extend([lon, lat]));
        } else if (leg.type === "uncovered") {
          legFeatures.push({
            type: "Feature",
            properties: { kind: "uncovered" },
            geometry: { type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] },
          });
          const el = document.createElement("div");
          el.textContent = label;
          el.className = "rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] text-heading shadow-sm";
          labelMarkers.current.push(
            new maplibregl.Marker({ element: el }).setLngLat([(a.lon + b.lon) / 2, (a.lat + b.lat) / 2]).addTo(map),
          );
        }
        const point = "id" in a ? b : a; // the searched place is the end that is not a station
        const own = leg.role === "access" ? mine?.from : mine?.to;
        if (own) addMine(own);
        else addPin(point.lon, point.lat, ("label" in point && point.label) || "");
        return;
      }
      const points = leg.stations.filter((s) => s.lat != null && s.lon != null);
      const coords = points.map((s) => [s.lon, s.lat] as [number, number]);
      if (coords.length > 1) {
        legFeatures.push({
          type: "Feature",
          properties: { color: LEG_COLORS[rideIndex % LEG_COLORS.length], kind: "ride" },
          geometry: { type: "LineString", coordinates: coords },
        });
      }
      rideIndex += 1;
      points.forEach((s, i) => {
        bounds.extend([s.lon, s.lat]);
        stopFeatures.push({
          type: "Feature",
          properties: { name: stationName(s, lang), big: i === 0 || i === points.length - 1 },
          geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        });
      });
    });

    // No ride in this trip: still show the station the walk or road leg goes to.
    if (route?.legs.every(isAccess)) {
      route.stations?.forEach((s) => {
        if (s.lat == null || s.lon == null) return;
        bounds.extend([s.lon, s.lat]);
        stopFeatures.push({ type: "Feature", properties: { name: stationName(s, lang), big: true }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } });
      });
    }

    // Outside coverage: only the pin and the nearest open station, no route line.
    if (outside) {
      const own = outside.end === "from" ? mine?.from : mine?.to;
      if (own) addMine(own);
      else addPin(outside.point.lon, outside.point.lat, outside.point.label ?? "");
      bounds.extend([outside.nearest.lon, outside.nearest.lat]);
      stopFeatures.push({
        type: "Feature",
        properties: { name: stationName(outside.nearest, lang), big: true },
        geometry: { type: "Point", coordinates: [outside.nearest.lon, outside.nearest.lat] },
      });
    }

    legsSource.setData({ type: "FeatureCollection", features: legFeatures });
    stopsSource.setData({ type: "FeatureCollection", features: stopFeatures });
    (map.getSource("me") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: meFeatures });
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 48, maxZoom: outside ? 9 : 14, duration: 600 });
  }, [route, outside, mine, ready, lang]);

  if (failed) return <MapErrorMessage />;
  return (
    <div
      ref={container}
      className={fill ? "h-full w-full overflow-hidden" : "h-[320px] w-full overflow-hidden rounded-2xl border border-line md:h-[460px]"}
      dir="ltr"
    />
  );
}
