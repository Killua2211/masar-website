// Run with: npm run test:unit   (Node runs the TypeScript directly)
import assert from "node:assert/strict";
import test from "node:test";
import { getPosition, LocateError, formatDistance } from "../src/lib/locate.ts";

const st = (id: number, status: string | null, lat: number, lon: number, name = `S${id}`) =>
  ({ id, name_en: name, name_ar: null, lat, lon, status }) as never;

const here = { lat: 30.05, lon: 31.25 }; // near Attaba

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
