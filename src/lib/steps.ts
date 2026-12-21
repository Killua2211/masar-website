// A route as numbered steps for someone who has never used the metro:
// walk, take <line> toward <last station>, ride N stops and get off, walk to the next line, walk to the destination.
// Only what the API knows is used: no platforms, exits, fares or line colours.
import type { AccessLeg, Leg, RouteOption } from "./api";

// (not imported from api.ts: that file reads the browser build environment, which plain Node tests do not have)
const isAccess = (leg: Leg): leg is AccessLeg => leg.type === "walk" || leg.type === "uncovered";

export type Ref = { id: number; name_en: string | null; name_ar: string | null };

export type Step =
  | { kind: "walk"; leg: AccessLeg }
  | { kind: "uncovered"; leg: AccessLeg }
  | {
      kind: "ride";
      lineEn: string;
      lineAr: string;
      mode: string;
      toward: Ref[]; // last station(s) of the line in the direction of travel (two on the shared stretch of Line 3)
      stations: Ref[]; // every stop, first to last
      stops: number;
      minutes: number;
      getOff: Ref;
      direction: "forward" | "backward" | null;
    }
  // A change: walk to the next line (walkMin is null when the time is not known), or change trains in the same station.
  | { kind: "change"; how: "walk" | "train"; walkMin: number | null; at: Ref; nextLineEn: string; nextLineAr: string };

export function buildSteps(route: Pick<RouteOption, "legs">): Step[] {
  const steps: Step[] = [];
  for (const leg of route.legs) {
    if (isAccess(leg)) {
      steps.push({ kind: leg.type === "walk" ? "walk" : "uncovered", leg });
      continue;
    }
    const prev = steps[steps.length - 1];
    const change = leg.change_from_previous;
    // Line 3 changes row at Kit Kat but the train does not: the same direction on the next row is one ride.
    if (prev?.kind === "ride" && change?.type === "branch" && leg.direction && prev.direction === leg.direction) {
      const merged = [...prev.stations];
      for (const s of leg.stations) if (merged[merged.length - 1]?.id !== s.id) merged.push(s);
      prev.stations = merged;
      prev.stops = merged.length - 1;
      prev.minutes += leg.minutes;
      prev.toward = leg.toward?.length ? leg.toward : prev.toward;
      prev.getOff = merged[merged.length - 1];
      continue;
    }
    const lineEn = leg.line_short_en || leg.line_name;
    const lineAr = leg.line_short_ar || leg.line_name_ar || leg.line_name;
    if (prev?.kind === "ride") {
      steps.push({
        kind: "change",
        how: change?.type === "transfer" ? "walk" : "train",
        walkMin: change?.type === "transfer" ? (change.walk_min ?? null) : null,
        at: prev.getOff,
        nextLineEn: lineEn,
        nextLineAr: lineAr,
      });
    }
    steps.push({
      kind: "ride",
      lineEn,
      lineAr,
      mode: leg.type,
      toward: leg.toward ?? [],
      stations: leg.stations,
      stops: leg.stations.length - 1,
      minutes: leg.minutes,
      getOff: leg.stations[leg.stations.length - 1],
      direction: leg.direction ?? null,
    });
  }
  return steps;
}
