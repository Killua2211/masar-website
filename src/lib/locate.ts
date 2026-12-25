// "Your location": the browser's position, asked for only when the person chooses it.
// The position is never stored (no localStorage, cookie, URL or history entry) and never logged. It is sent only in
// the body of the /plan request for the trip being planned.
import type { Place, Point, Station } from "./api";

export const MAX_DISTANCE_M = 3000; // farther than this, no station is suggested
export const LOCATE_TIMEOUT_MS = 10_000; // for finding the position, once permission is given
export const GIVE_UP_MS = 60_000; // for a browser that never answers, e.g. a dismissed permission prompt

export type Position = { lat: number; lon: number };
export type FoundPosition = Position & { accuracy_m: number };
export const LOW_ACCURACY_M = 1000; // worse than this, the walk to the station may be off: say so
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

// Ask the browser for the position. Always settles: it rejects after giveUpMs even if the browser never answers.
// The browser's own timeout does not count the time the permission prompt is open; our backstop does, so it is
// much longer. The browser APIs are parameters so they can be faked in tests.
export function getPosition(
  geo: Geolocation | undefined = typeof navigator !== "undefined" ? navigator.geolocation : undefined,
  secure: boolean = typeof window !== "undefined" && window.isSecureContext,
  giveUpMs: number = GIVE_UP_MS,
): Promise<FoundPosition> {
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
    const timer = setTimeout(() => finish(() => reject(new LocateError("timeout"))), giveUpMs);
    geo.getCurrentPosition(
      (p) => finish(() => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy_m: Math.round(p.coords.accuracy || 0) })),
      (e) => finish(() => reject(new LocateError(e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable"))),
      { enableHighAccuracy: false, timeout: LOCATE_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

// "120 m" under 1 km (rounded to 10 m), "1.4 km" above; Arabic units in Arabic. The words "about ... away" come from i18n.
export function formatDistance(meters: number, lang: "ar" | "en" = "en"): string {
  const m = lang === "ar" ? "م" : "m";
  const km = lang === "ar" ? "كم" : "km";
  return meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} ${m}` : `${(meters / 1000).toFixed(1)} ${km}`;
}

// The first row of an empty From or To field. Typing a search hides it; so does a chosen value, and so does
// "Your location" already being used at the other end.
export function showMyLocationRow(text: string, value: Point | null, otherIsMine = false): boolean {
  return value == null && text.trim() === "" && !otherIsMine;
}

// A place that stands for the person's own position. The label is only used if a screen has no translation.
export function makeMyLocation(pos: FoundPosition, label: string): Place {
  return { place: true, label, lat: pos.lat, lon: pos.lon, mine: { accuracy_m: pos.accuracy_m } };
}

export const isLowAccuracy = (m: number | null | undefined) => m != null && m > LOW_ACCURACY_M;

// Handing a trip from the home planner to the journey page. The router would keep what we pass in the browser's
// history entry, which survives a reload, so the position is not passed that way: only a marker goes in the history
// state, and the position waits in this variable until the journey page has read it and calls forgetHandoff().
type Slot = "from" | "to";
export type MineSlot = { mineSlot: Slot };
const waiting: Partial<Record<Slot, Place>> = {};

export function toNavState(point: Point | null, slot: Slot): Point | MineSlot | null {
  if (point && "mine" in point && point.mine) {
    waiting[slot] = point;
    return { mineSlot: slot };
  }
  return point;
}

export function fromNavState(value: Point | MineSlot | null | undefined, slot: Slot): Point | null {
  if (value && "mineSlot" in value) {
    return waiting[slot] ?? null;
  }
  return value ?? null;
}

export function forgetHandoff() {
  delete waiting.from;
  delete waiting.to;
}

// A circle of radius_m metres around a point, as a GeoJSON ring, for the map's accuracy area.
export function circleRing(lon: number, lat: number, radius_m: number, steps = 48): [number, number][] {
  const dLat = radius_m / 111_320;
  const dLon = radius_m / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return ring;
}
