// What the headline number on a route card covers, split into riding, walking and waiting at changes.
// A card is "door to door" when a walking leg is shown. Its number is rides + those walks + walks and waits at changes
// (where known). A trip whose only outer legs are "not covered" has no walking time in it, so it is not door to door.
import type { RouteOption } from "./api";

export type CardTimes = { doorToDoor: boolean; ride: number; walk: number; wait: number };

const round1 = (n: number) => Math.round(n * 10) / 10;

export function cardTimes(route: Pick<RouteOption, "eta_min" | "legs" | "breakdown">): CardTimes {
  const doorToDoor = route.legs.some((l) => l.type === "walk");
  let changeWalk = 0;
  let wait = 0;
  for (const leg of route.legs) {
    if (leg.type === "walk" || leg.type === "uncovered" || !("change_from_previous" in leg)) continue;
    const change = leg.change_from_previous;
    if (change?.type === "transfer") {
      changeWalk += change.walk_min ?? 0;
      wait += change.wait_min ?? 0;
    }
  }
  const accessWalk = route.breakdown?.walk_min ?? 0;
  return {
    doorToDoor,
    ride: round1(route.eta_min - accessWalk - changeWalk - wait),
    walk: round1(accessWalk + changeWalk),
    wait: round1(wait),
  };
}
