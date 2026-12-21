// The step sentences in both languages, with the plural forms of "stop", and their code points in logical order.
import assert from "node:assert/strict";
import test from "node:test";
import i18next from "i18next";
import { en } from "../src/locales/en.ts";
import { ar } from "../src/locales/ar.ts";

async function make(lng: "en" | "ar") {
  const i = i18next.createInstance();
  await i.init({ lng, resources: { en: { translation: en }, ar: { translation: ar } }, interpolation: { escapeValue: false } });
  return i;
}
const vars = { time: "5 min", station: "Attaba" };

test("English: stop / stops", async () => {
  const t = (await make("en")).t;
  assert.equal(t("journey.step.ride", { ...vars, count: 1 }), "Ride 1 stop, about 5 min. Get off at Attaba.");
  assert.equal(t("journey.step.ride", { ...vars, count: 2 }), "Ride 2 stops, about 5 min. Get off at Attaba.");
  assert.equal(t("journey.step.take", { line: "Line 3", terminus: "Adly Mansour" }), "Take Line 3 toward Adly Mansour.");
  assert.equal(t("journey.step.walkStation", { time: "4 min", distance: "370 m", station: "Safaa Hegazy" }), "Walk about 4 min (370 m) to Safaa Hegazy station.");
  assert.equal(t("journey.step.changeWalk", { time: "3 min", line: "Line 2" }), "Walk about 3 min to Line 2.");
});

test("Arabic: every plural form of 'stop' reads right", async () => {
  const t = (await make("ar")).t;
  const ride = (count: number) => t("journey.step.ride", { ...vars, count });
  assert.equal(ride(1), "اركب محطة واحدة، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(2), "اركب محطتين، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(3), "اركب 3 محطات، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(10), "اركب 10 محطات، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(11), "اركب 11 محطة، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(35), "اركب 35 محطة، نحو 5 min. انزل في محطة Attaba.");
  assert.equal(ride(100), "اركب 100 محطة، نحو 5 min. انزل في محطة Attaba.");
});

test("Arabic strings are stored in logical order: each starts with its first word's letters", () => {
  const first = (s: string) => s.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
  assert.equal(first(ar.journey.step.take), "0627"); // ا of استقل
  assert.equal(first(ar.journey.step.walkStation), "0627"); // ا of امشِ
  assert.equal(first(ar.journey.searchPlaceholder), "0627"); // ا of ابحث
  assert.ok(ar.journey.searchPlaceholder.endsWith("محطة")); // the last word is last
});
