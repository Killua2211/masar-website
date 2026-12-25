// Saved journeys stay in the browser; "Your location" is never written. Run with: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { addSaved, loadSaved, removeSaved, MAX_SAVED } from "../src/lib/saved.ts";

const memory = () => {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
};
const station = (id: number) => ({ id, name_en: `S${id}`, name_ar: null, lat: 30, lon: 31 }) as never;

test("saves newest first, without duplicates, up to the limit, and removes", () => {
  const store = memory();
  let list = loadSaved(store);
  for (let i = 0; i < MAX_SAVED + 2; i++) list = addSaved(list, { from: station(i), to: station(100) }, store);
  list = addSaved(list, { from: station(5), to: station(100) }, store);
  assert.equal(list.length, MAX_SAVED);
  assert.equal((list[0].from as { id: number }).id, 5);
  assert.deepEqual(loadSaved(store), list);
  assert.equal(removeSaved(list, list[0], store).length, MAX_SAVED - 1);
});

test("a trip with the person's own position is not stored", () => {
  const store = memory();
  const mine = { place: true, label: "Your location", lat: 30.1, lon: 31.2, mine: { accuracy_m: 20 } } as never;
  assert.deepEqual(addSaved([], { from: mine, to: station(1) }, store), []);
  assert.deepEqual(store.data, {});
});

test("broken storage content is ignored", () => {
  assert.deepEqual(loadSaved({ getItem: () => "{not json" }), []);
});
