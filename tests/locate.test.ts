// Run with: npm run test:unit   (Node runs the TypeScript directly)
import assert from "node:assert/strict";
import test from "node:test";
import { getPosition, LocateError, nearestOpenStation, formatDistance } from "../src/lib/locate.ts";

const st = (id: number, status: string | null, lat: number, lon: number, name = `S${id}`) =>
  ({ id, name_en: name, name_ar: null, lat, lon, status }) as never;

const here = { lat: 30.05, lon: 31.25 }; // near Attaba

test("the nearest open station is chosen", () => {
  const far = st(1, "open", 30.06, 31.25); // ~1.1 km
  const near = st(2, "open", 30.0505, 31.25); // ~55 m
  const mid = st(3, "open", 30.055, 31.25); // ~550 m
  const r = nearestOpenStation(here, [far, near, mid])!;
  assert.equal(r.station.id, 2);
  assert.ok(r.meters > 40 && r.meters < 70);
});

test("with the same name on two lines, the nearer one wins", () => {
  const line2 = st(47, "open", 30.0524, 31.2469, "Attaba");
  const line3 = st(74, "open", 30.0528, 31.2493, "Attaba");
  const r = nearestOpenStation({ lat: 30.0528, lon: 31.2495 }, [line2, line3])!;
  assert.equal(r.station.id, 74);
});

test("unverified, planned and status-less stations are ignored even when closer", () => {
  const closeButUnverified = st(1, "unverified", 30.0501, 31.25);
  const closePlanned = st(2, "planned", 30.0502, 31.25);
  const closeNoStatus = st(3, null, 30.0503, 31.25);
  const farOpen = st(4, "open", 30.06, 31.25);
  assert.equal(nearestOpenStation(here, [closeButUnverified, closePlanned, closeNoStatus, farOpen])!.station.id, 4);
  assert.equal(nearestOpenStation(here, [closeButUnverified, closePlanned, closeNoStatus]), null);
});

test("nothing is suggested when the nearest open station is more than 3 km away", () => {
  assert.equal(nearestOpenStation(here, [st(1, "open", 30.09, 31.25)]), null); // ~4.4 km
  assert.ok(nearestOpenStation(here, [st(2, "open", 30.07, 31.25)])); // ~2.2 km
});

test("denied permission rejects with the 'denied' kind and never hangs", async () => {
  const geo = { getCurrentPosition: (_ok: unknown, fail: (e: { code: number }) => void) => fail({ code: 1 }) } as never;
  await assert.rejects(getPosition(geo, true), (e: LocateError) => e.kind === "denied");
});

test("unavailable, timeout and insecure contexts are reported", async () => {
  const unavailable = { getCurrentPosition: (_ok: unknown, fail: (e: { code: number }) => void) => fail({ code: 2 }) } as never;
  await assert.rejects(getPosition(unavailable, true), (e: LocateError) => e.kind === "unavailable");
  const silent = { getCurrentPosition: () => {} } as never; // the browser never answers
  await assert.rejects(getPosition(silent, true, 50), (e: LocateError) => e.kind === "timeout");
  await assert.rejects(getPosition(silent, false), (e: LocateError) => e.kind === "insecure");
  await assert.rejects(getPosition(undefined, true), (e: LocateError) => e.kind === "unavailable");
});

test("time spent answering the permission prompt does not count as a timeout", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const slow = {
    getCurrentPosition: (ok: (p: unknown) => void) => setTimeout(() => ok({ coords: { latitude: 30.1, longitude: 31.2, accuracy: 20 } }), 25_000),
  } as never;
  const found = getPosition(slow, true);
  t.mock.timers.tick(25_000);
  assert.equal((await found).lat, 30.1);
});

test("distance text", () => {
  assert.equal(formatDistance(123), "120 m");
  assert.equal(formatDistance(1449), "1.4 km");
  assert.equal(formatDistance(123, "ar"), "120 م");
});
