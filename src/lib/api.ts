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

export type Leg = {
  line_id: number;
  line_name: string;
  mode: string;
  minutes: number;
  time_method: "estimate" | "timetable" | "measured" | "mixed" | null;
  change_from_previous: { type: "branch" | "transfer"; walk_min?: number | null; wait_min?: number | null } | null;
  stations: Pick<Station, "id" | "name_en" | "name_ar" | "lat" | "lon">[];
};

export type RouteOption = {
  labels: string[];
  eta_min: number;
  eta_is_lower_bound: boolean;
  transfers: number;
  warnings: string[];
  legs: Leg[];
};

export type PlanResult =
  | { ok: true; routes: RouteOption[]; rankingFirm: boolean }
  | { ok: false; kind: "same" | "notfound" | "unverified" | "untimed" | "network"; segments?: { from: string; to: string }[] };

export const apiConfigured = API_URL !== "";

export async function searchStations(q: string, signal: AbortSignal): Promise<Station[]> {
  const res = await fetch(`${API_URL}/stations?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error(`stations ${res.status}`);
  return res.json();
}

// Every open station (the same list the search uses). Sends nothing about the user.
export async function fetchAllStations(signal: AbortSignal): Promise<Station[]> {
  const res = await fetch(`${API_URL}/stations`, { signal });
  if (!res.ok) throw new Error(`stations ${res.status}`);
  return res.json();
}

export async function planRoute(fromId: number, toId: number, signal: AbortSignal): Promise<PlanResult> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/route?from_id=${fromId}&to_id=${toId}`, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, kind: "network" };
  }
  if (res.ok) {
    const body = await res.json();
    return { ok: true, routes: body.routes, rankingFirm: body.ranking_is_firm !== false };
  }
  if (res.status === 400) return { ok: false, kind: "same" };
  if (res.status === 404) {
    const body = await res.json().catch(() => null);
    return { ok: false, kind: body?.detail?.kind === "unverified" ? "unverified" : "notfound" };
  }
  if (res.status === 422) {
    const body = await res.json().catch(() => null);
    return { ok: false, kind: "untimed", segments: body?.detail?.missing_segments };
  }
  return { ok: false, kind: "network" };
}

// Name to show for the current language, falling back to the other one.
export function stationName(s: { name_en: string | null; name_ar: string | null }, lang: string) {
  return (lang === "ar" ? s.name_ar || s.name_en : s.name_en || s.name_ar) ?? "";
}

export type Line = { id: number; name_en: string | null; name_ar: string | null; mode: string; status: string | null };
export type LineStation = Station & { seq: number };

export async function fetchLines(signal: AbortSignal): Promise<Line[]> {
  const res = await fetch(`${API_URL}/lines`, { signal });
  if (!res.ok) throw new Error(`lines ${res.status}`);
  return res.json();
}

export async function fetchLineStations(lineId: number, signal: AbortSignal): Promise<LineStation[]> {
  const res = await fetch(`${API_URL}/lines/${lineId}/stations`, { signal });
  if (!res.ok) throw new Error(`line ${res.status}`);
  return (await res.json()).stations;
}
