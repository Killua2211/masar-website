// "Your location": the dropdown row and the no-persistence rule. Run with: npm run test:unit
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  circleRing,
  forgetHandoff,
  fromNavState,
  getPosition,
  isLowAccuracy,
  LOW_ACCURACY_M,
  makeMyLocation,
  showMyLocationRow,
  toNavState,
} from "../src/lib/locate.ts";

const station = { id: 5, name_en: "Attaba", name_ar: "العتبة", lat: 30.05, lon: 31.25, status: "open" } as never;
const here = { lat: 30.0512345, lon: 31.2467891, accuracy_m: 35 };

// ---- the dropdown row

test("the row is the first thing an empty, unfilled field offers", () => {
  assert.equal(showMyLocationRow("", null), true);
  assert.equal(showMyLocationRow("   ", null), true);
});

test("typing hides the row, so the search behaves as before", () => {
  assert.equal(showMyLocationRow("a", null), false);
  assert.equal(showMyLocationRow("Att", null), false);
});

test("a filled field has no row, and neither does a field when the other end already uses it", () => {
  assert.equal(showMyLocationRow("", station), false);
  assert.equal(showMyLocationRow("", makeMyLocation(here, "Your location")), false);
  assert.equal(showMyLocationRow("", null, true), false);
});

test("the row builds a place that carries the accuracy, and low accuracy starts above 1 km", () => {
  const p = makeMyLocation(here, "Your location");
  assert.equal(p.place, true);
  assert.deepEqual(p.mine, { accuracy_m: 35 });
  assert.equal(isLowAccuracy(LOW_ACCURACY_M), false);
  assert.equal(isLowAccuracy(LOW_ACCURACY_M + 1), true);
  assert.equal(isLowAccuracy(undefined), false);
});

test("getPosition reports the accuracy and asks the browser exactly once, when called", async () => {
  let calls = 0;
  const geo = {
    getCurrentPosition: (ok: (p: unknown) => void) => {
      calls++;
      ok({ coords: { latitude: 30.1, longitude: 31.2, accuracy: 1840.4 } });
    },
  } as never;
  assert.equal(calls, 0); // nothing asked before the call
  const pos = await getPosition(geo, true);
  assert.equal(calls, 1);
  assert.deepEqual(pos, { lat: 30.1, lon: 31.2, accuracy_m: 1840 });
});

test("the accuracy circle is a closed ring about the right size", () => {
  const ring = circleRing(31.25, 30.05, 500);
  assert.deepEqual(ring[0], ring[ring.length - 1]);
  const dLat = (ring[12][1] - 30.05) * 111_320; // a quarter of the way round: straight north
  assert.ok(Math.abs(dLat - 500) < 1);
});

// ---- nothing is persisted

test("handing a trip to the journey page keeps the position out of the history state", () => {
  const mine = makeMyLocation(here, "Your location");
  const state = { from: toNavState(mine, "from"), to: toNavState(station, "to") };
  const text = JSON.stringify(state);
  assert.ok(!text.includes("30.05123"), "latitude must not be in the history state");
  assert.ok(!text.includes("31.24678"), "longitude must not be in the history state");
  assert.deepEqual(fromNavState(state.from, "from"), mine); // the journey page still gets it, from memory
  assert.deepEqual(fromNavState(state.to, "to"), station); // stations pass as before
  forgetHandoff();
  assert.equal(fromNavState(state.from, "from"), null); // after a reload (or once dropped) it is gone
});

test("choosing and handing over a position never touches storage, cookies, the network or the console", async () => {
  const touched: string[] = [];
  const trap = (name: string) =>
    Object.defineProperty(globalThis, name, { configurable: true, get: () => (touched.push(name), undefined) });
  const saved = Object.fromEntries(["localStorage", "sessionStorage", "indexedDB", "caches", "fetch"].map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]));
  for (const n of Object.keys(saved)) trap(n);
  const log = console.log, warn = console.warn, error = console.error, info = console.info, debug = console.debug;
  const printed: unknown[] = [];
  console.log = console.warn = console.error = console.info = console.debug = (...a: unknown[]) => void printed.push(a);
  try {
    const geo = { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 30.1, longitude: 31.2, accuracy: 20 } }) } as never;
    const pos = await getPosition(geo, true);
    const place = makeMyLocation(pos, "Your location");
    showMyLocationRow("", place);
    fromNavState(toNavState(place, "from"), "from");
    forgetHandoff();
  } finally {
    console.log = log; console.warn = warn; console.error = error; console.info = info; console.debug = debug;
    for (const [n, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, n, d) : delete (globalThis as never as Record<string, unknown>)[n];
  }
  assert.deepEqual(touched, []);
  assert.deepEqual(printed, []);
});

// A cheap guard on the code itself: the files that hold the position must not reach for any place that persists it.
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const POSITION_FILES = ["src/lib/locate.ts", "src/components/StationPicker.tsx", "src/components/JourneyMap.tsx", "src/pages/Journey.tsx", "src/components/TripPlanner.tsx"];
const code = (f: string) => read(f).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""); // comments may name what we avoid

test("the position code never uses storage, cookies, history entries or URL parameters", () => {
  const banned = /localStorage|sessionStorage|indexedDB|document\.cookie|\bcaches\b|pushState|replaceState|searchParams|URLSearchParams|sendBeacon|setSearchParams/;
  for (const f of POSITION_FILES) assert.ok(!banned.test(code(f)), `${f} uses a place that persists or exposes data`);
});

test("the position code never logs", () => {
  for (const f of ["src/lib/locate.ts", "src/components/StationPicker.tsx", "src/components/TripPlanner.tsx", "src/pages/Journey.tsx"])
    assert.ok(!/console\./.test(code(f)), `${f} logs`);
});

test("the home planner hands the trip over through toNavState, and /plan is sent in a POST body", () => {
  assert.match(code("src/components/TripPlanner.tsx"), /toNavState\(from, "from"\)/);
  assert.ok(!/state:\s*\{\s*from,\s*to\s*\}/.test(code("src/components/TripPlanner.tsx")));
  const api = code("src/lib/api.ts");
  assert.match(api, /method:\s*"POST"/);
  assert.ok(!/\/plan\?/.test(api));
});
