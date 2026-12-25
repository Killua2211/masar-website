// Calls to the MASAR API. The address comes from VITE_API_URL. If the build has none, the public
// deployed API is used (the address is not a secret). Set VITE_API_URL to point somewhere else.
const DEFAULT_API_URL = "https://masar-api-nine.vercel.app";
const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/$/, "");

export type LineLabel = { name_en: string | null; name_ar: string | null };
export type Station = {
  id: number;
  name_en: string | null;
  name_ar: string | null;
  lat: number;
  lon: number;
  status?: string | null; // "open" for everything the API lists
  lines?: LineLabel[];
};

// A searched place (not a station). Stations always have a numeric id.
// "mine" marks the user's own position ("Your location"). It lives only in component state for the current trip.
export type Place = { place: true; label: string; lat: number; lon: number; mine?: { accuracy_m: number } };
export type Point = Station | Place;
export const isPlace = (p: Point): p is Place => "place" in p;
export const isMine = (p: Point | null | undefined): p is Place & { mine: { accuracy_m: number } } =>
  !!p && isPlace(p) && !!p.mine;

type MapPoint = { lat: number; lon: number; label?: string | null };
type StationRef = Pick<Station, "id" | "name_en" | "name_ar" | "lat" | "lon">;

export type RideLeg = {
  type: "metro" | "monorail" | "lrt" | string;
  line_id: number;
  line_name: string;
  line_name_ar?: string | null;
  mode: string;
  minutes: number;
  time_method: "estimate" | "timetable" | "measured" | "mixed" | null;
  change_from_previous: { type: "branch" | "transfer"; walk_min?: number | null; wait_min?: number | null } | null;
  stations: StationRef[];
  direction?: "forward" | "backward" | null; // along the stored station order of the line
  toward?: Pick<StationRef, "id" | "name_en" | "name_ar">[]; // last station(s) in the direction of travel
  line_short_en?: string | null; // "Line 3", not "Line 3 (Adly Mansour - Cairo University branch)"
  line_short_ar?: string | null;
};

// The part between a point (a searched place) and a station.
export type AccessLeg = {
  type: "walk" | "uncovered";
  role: "access" | "egress";
  from: MapPoint | StationRef;
  to: MapPoint | StationRef;
  distance_m: number;
  minutes: number | null; // null for "uncovered": no time is ever invented
  time_method: "estimate" | null;
  geometry: [number, number][] | null; // [lon, lat] pairs, walking legs only
  estimated_from_distance?: boolean; // the router was busy: time estimated from the distance
  walk_estimate_min?: number | null; // uncovered legs of 1.5-3 km: walking time shown, not counted in the total
  text_en?: string;
  text_ar?: string;
};

export type Leg = RideLeg | AccessLeg;
export const isAccess = (leg: Leg): leg is AccessLeg => leg.type === "walk" || leg.type === "uncovered";

export type RouteOption = {
  labels: string[];
  eta_min: number;
  eta_is_lower_bound: boolean;
  lower_bound_reasons?: string[];
  transfers: number;
  warnings: string[];
  breakdown?: { walk_min: number; masar_min: number; uncovered_legs: number }; // walk_min: to and from the stations only
  legs: Leg[];
  stations?: StationRef[];
};

export type Outside = { end: "from" | "to"; point: MapPoint; nearest: StationRef; meters: number };

export type PlanResult =
  | { ok: true; routes: RouteOption[]; rankingFirm: boolean; onlyOne: boolean }
  | {
      ok: false;
      kind: "same" | "notfound" | "unverified" | "untimed" | "network" | "outside" | "walk" | "limit" | "direct";
      segments?: { from: string; to: string }[];
      outside?: Outside;
      meters?: number; // "direct": straight-line distance between the two places
    };

export const apiConfigured = API_URL !== "";

// The API answered 429: too many requests from this address. Callers show "wait a minute".
export class RateLimitError extends Error {
  constructor() {
    super("rate limited");
  }
}

export async function searchStations(q: string, signal: AbortSignal): Promise<Station[]> {
  const res = await fetch(`${API_URL}/stations?q=${encodeURIComponent(q)}`, { signal });
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`stations ${res.status}`);
  return res.json();
}

// Areas (Nasr City, Maadi ...) whose name matches the text, each with its open stations. An error or no match gives [].
export type AreaGroup = { area_en: string | null; area_ar: string | null; stations: Station[] };

export async function searchAreas(q: string, signal: AbortSignal): Promise<AreaGroup[]> {
  try {
    const res = await fetch(`${API_URL}/areas?q=${encodeURIComponent(q)}`, { signal });
    if (!res.ok) return [];
    return (await res.json()).areas ?? [];
  } catch {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    return [];
  }
}

// Every open station (the same list the search uses). Sends nothing about the user.
export async function fetchAllStations(signal: AbortSignal): Promise<Station[]> {
  const res = await fetch(`${API_URL}/stations`, { signal });
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`stations ${res.status}`);
  return res.json();
}

// Door to door: each end is a station or a searched place. Only places the user chose to search for are sent.
export async function planRoute(from: Point, to: Point, signal: AbortSignal): Promise<PlanResult> {
  // The trip goes in a POST body, so coordinates never appear in a URL (URLs end up in server logs).
  const end = (prefix: string, p: Point) =>
    isPlace(p) ? { [`${prefix}_lat`]: p.lat, [`${prefix}_lon`]: p.lon, [`${prefix}_label`]: p.label } : { [`${prefix}_station`]: p.id };
  let res: Response;
  try {
    res = await fetch(`${API_URL}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...end("from", from), ...end("to", to) }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, kind: "network" };
  }
  const body = await res.json().catch(() => null);
  if (res.ok) {
    switch (body?.status) {
      case "ok":
        return { ok: true, routes: body.routes, rankingFirm: body.ranking_is_firm !== false, onlyOne: body.message?.code === "only_one_route" };
      case "outside_coverage":
        return {
          ok: false,
          kind: "outside",
          outside: { end: body.end, point: body.point, nearest: body.nearest_station, meters: body.distance_m },
        };
      case "unverified":
        return { ok: false, kind: "unverified" };
      case "missing_times":
        return { ok: false, kind: "untimed", segments: body.missing_segments };
      case "direct":
        return { ok: false, kind: "direct", meters: body.distance_m };
      case "same_station":
        return { ok: false, kind: "same" };
      default:
        return { ok: false, kind: "notfound" };
    }
  }
  const kind: string | undefined = body?.detail?.kind;
  if (res.status === 400) return { ok: false, kind: "same" };
  if (res.status === 429) return { ok: false, kind: "limit" };
  if (kind?.startsWith("walk_")) return { ok: false, kind: "walk" };
  return { ok: false, kind: "network" };
}

export type PlaceSearch = { ok: true; places: Place[] } | { ok: false; kind: "down" | "limit" };

// Place search through the MASAR server (Photon, Egypt only). Not called for fewer than 3 characters.
export async function searchPlaces(q: string, signal: AbortSignal, lang = "en"): Promise<PlaceSearch> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/places?q=${encodeURIComponent(q)}&lang=${lang === "ar" ? "ar" : "en"}`, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, kind: "down" };
  }
  if (res.status === 429) return { ok: false, kind: "limit" };
  if (!res.ok) return { ok: false, kind: "down" };
  const body = await res.json();
  return { ok: true, places: (body.places as { label: string; lat: number; lon: number }[]).map((p) => ({ ...p, place: true as const })) };
}

// Name to show for the current language, falling back to the other one.
export function stationName(s: { name_en: string | null; name_ar: string | null }, lang: string) {
  return (lang === "ar" ? s.name_ar || s.name_en : s.name_en || s.name_ar) ?? "";
}

export type Line = { id: number; name_en: string | null; name_ar: string | null; mode: string; status: string | null };
export type LineStation = Station & { seq: number };

export async function fetchLines(signal: AbortSignal): Promise<Line[]> {
  const res = await fetch(`${API_URL}/lines`, { signal });
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`lines ${res.status}`);
  return res.json();
}

export async function fetchLineStations(lineId: number, signal: AbortSignal): Promise<LineStation[]> {
  const res = await fetch(`${API_URL}/lines/${lineId}/stations`, { signal });
  if (res.status === 429) throw new RateLimitError();
  if (!res.ok) throw new Error(`line ${res.status}`);
  return (await res.json()).stations;
}

// Name of a station or a searched place, for the current language.
export function pointName(p: Point, lang: string) {
  return isPlace(p) ? p.label : stationName(p, lang);
}

export type BusLeg = {
  number_en: string; number_ar: string; name_en: string; name_ar: string; operator_en: string; operator_ar: string;
  fare_egp: number | null; board_en: string; board_ar: string; alight_en: string; alight_ar: string;
  stops: number; ride_min: number; every_min: number;
};
export type BusOption = { surveyed: number | null; total_min: number; legs: BusLeg[]; walk_to_m: number; walk_from_m: number; change_walk_m: number };
export type TrainLeg = {
  number: string; board_en: string; board_ar: string; alight_en: string; alight_ar: string;
  depart: { time: string; day: number }; arrive: { time: string; day: number };
};
export type TrainOption = { legs: TrainLeg[]; duration_min: number; to_station_m: number; from_station_m: number; approximate_location: boolean };
export type Options = { bus: BusOption[]; bus_later: boolean; train: TrainOption[] };

// The date and minute of day in Cairo, whatever the device's own time zone is.
export function cairoNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

// Buses, microbuses and trains. Coordinates go in the POST body, never in a URL.
export async function fetchOptions(from: Point, to: Point, signal: AbortSignal): Promise<Options> {
  const res = await fetch(`${API_URL}/options`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from_lat: from.lat, from_lon: from.lon, to_lat: to.lat, to_lon: to.lon, ...cairoNow() }),
    signal,
  });
  if (!res.ok) throw new Error(`options ${res.status}`);
  return res.json();
}
