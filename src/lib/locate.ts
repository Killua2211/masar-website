// "Use my location": find the nearest open station in the browser.
// The position never leaves this file's callers: it is not sent to the API, logged or stored.
import type { Station } from "./api";

export const MAX_DISTANCE_M = 3000; // farther than this, no station is suggested
export const LOCATE_TIMEOUT_MS = 10_000;

export type Position = { lat: number; lon: number };
export type LocateErrorKind = "denied" | "unavailable" | "timeout" | "insecure";

export class LocateError extends Error {
  kind: LocateErrorKind;
  constructor(kind: LocateErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

// Straight-line distance in metres (haversine).
export function distanceM(a: Position, b: Position): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// The nearest station whose status is "open", or null if none is within maxM metres.
// Stations that are unverified, planned, under construction or have no status are ignored.
export function nearestOpenStation(
  pos: Position,
  stations: Station[],
  maxM: number = MAX_DISTANCE_M,
): { station: Station; meters: number } | null {
  let best: { station: Station; meters: number } | null = null;
  for (const station of stations) {
    if (station.status !== "open") continue;
    const meters = distanceM(pos, { lat: station.lat, lon: station.lon });
    if (!best || meters < best.meters) best = { station, meters };
  }
  return best && best.meters <= maxM ? best : null;
}

// Ask the browser for the position. Always settles: it rejects after timeoutMs even if the
// browser never answers. The browser APIs are parameters so they can be faked in tests.
export function getPosition(
  geo: Geolocation | undefined = typeof navigator !== "undefined" ? navigator.geolocation : undefined,
  secure: boolean = typeof window !== "undefined" && window.isSecureContext,
  timeoutMs: number = LOCATE_TIMEOUT_MS,
): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!secure) return reject(new LocateError("insecure"));
    if (!geo) return reject(new LocateError("unavailable"));
    let done = false;
    const finish = (action: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      action();
    };
    const timer = setTimeout(() => finish(() => reject(new LocateError("timeout"))), timeoutMs);
    geo.getCurrentPosition(
      (p) => finish(() => resolve({ lat: p.coords.latitude, lon: p.coords.longitude })),
      (e) => finish(() => reject(new LocateError(e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable"))),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

// "120 m" under 1 km (rounded to 10 m), "1.4 km" above; Arabic units in Arabic. The words "about ... away" come from i18n.
export function formatDistance(meters: number, lang: "ar" | "en" = "en"): string {
  const m = lang === "ar" ? "م" : "m";
  const km = lang === "ar" ? "كم" : "km";
  return meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} ${m}` : `${(meters / 1000).toFixed(1)} ${km}`;
}
