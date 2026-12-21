import assert from "node:assert/strict";
import test from "node:test";
import { cardTimes } from "../src/lib/cardTimes.ts";

const walk = (minutes: number) => ({ type: "walk", role: "access", minutes }) as never;
const ride = (minutes: number, change: unknown = null) => ({ type: "metro", minutes, change_from_previous: change }) as never;

test("Zamalek to Heliopolis Square: 32.7 min is riding 28.1 plus walking 4.6, door to door", () => {
  const t = cardTimes({ eta_min: 32.7, breakdown: { walk_min: 4.6, masar_min: 28.1, uncovered_legs: 0 }, legs: [walk(4.4), ride(28.2), walk(0.2)] });
  assert.deepEqual(t, { doorToDoor: true, ride: 28.1, walk: 4.6, wait: 0 });
});

test("walks and waits at changes are split out of the riding time", () => {
  const change = { type: "transfer", walk_min: 3, wait_min: 6.5 };
  const t = cardTimes({
    eta_min: 60, breakdown: { walk_min: 5, masar_min: 55, uncovered_legs: 0 },
    legs: [walk(2.5), ride(20), ride(25.5, change), walk(2.5)],
  });
  assert.deepEqual(t, { doorToDoor: true, ride: 45.5, walk: 8, wait: 6.5 });
  assert.equal(t.ride + t.walk + t.wait, 60);
});

test("a station-to-station trip is not door to door", () => {
  const t = cardTimes({ eta_min: 47.8, legs: [ride(20), ride(27.8, { type: "transfer", walk_min: null, wait_min: null })] });
  assert.equal(t.doorToDoor, false);
});

test("a trip whose outer legs are only 'not covered' has no walking time in it, so it is not door to door", () => {
  const uncovered = { type: "uncovered", role: "access", minutes: null } as never;
  const t = cardTimes({ eta_min: 9.5, breakdown: { walk_min: 0, masar_min: 9.5, uncovered_legs: 1 }, legs: [uncovered, ride(9.5)] });
  assert.equal(t.doorToDoor, false);
});
