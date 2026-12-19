// Door-to-door UI with the API answers faked (so it needs no internet or router key).
//   node e2e/places.mjs [baseUrl]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });

const station = (id, en, ar, lat, lon) => ({ id, name_en: en, name_ar: ar, lat, lon });
const sadat = station(19, "Sadat", "السادات", 30.0444, 31.2344);
const mezallat = station(53, "Al-Mezallat", "المظلات", 30.1041, 31.2462);
const metro = {
  type: "metro", line_id: 2, line_name: "Line 2", mode: "metro", minutes: 9.5, time_method: "estimate",
  change_from_previous: null, stations: [mezallat, sadat],
};
const uncovered = {
  type: "uncovered", role: "access", from: { lat: 30.17, lon: 31.24, label: "North of Shubra" }, to: mezallat,
  distance_m: 7354, straight_line_m: 7354, minutes: null, time_method: null, geometry: null,
  text_en: "Take a bus, microbus or taxi to this station. MASAR doesn't cover these yet.",
  text_ar: "استقل باصًا أو ميكروباصًا أو تاكسيًا حتى هذه المحطة. هذه الوسائل غير مشمولة في «مسار» حتى الآن.",
};
const walk = {
  type: "walk", role: "egress", from: sadat, to: { lat: 30.046, lon: 31.236, label: "Tahrir Square, Cairo" },
  distance_m: 260, minutes: 3.3, time_method: "estimate", geometry: [[31.2344, 30.0444], [31.236, 30.046]],
};
const okRoute = (legs, bound) => ({
  labels: ["fastest", "fewest_transfers"], eta_min: 12.8, eta_is_lower_bound: bound,
  lower_bound_reasons: bound ? ["uncovered_leg"] : [], transfers: 0, stations: [mezallat, sadat],
  warnings: bound ? ["Part of this trip is not covered by MASAR: the time shown does not include it."] : ["Walking times are estimates."],
  legs,
});

async function open(lang, handlers) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  const urls = [], plans = [];
  page.on("request", (r) => urls.push(r.url()));
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.route("**/places?*", (r) =>
    r.fulfill({ json: { places: [{ label: "Tahrir Square, Cairo", lat: 30.046, lon: 31.236 }] }, headers: { "access-control-allow-origin": "*" } }));
  await page.route("**/stations?*", (r) =>
    r.fulfill({ json: [{ ...sadat, status: "open", lines: [{ name_en: "Line 1", name_ar: "الخط الأول" }] }], headers: { "access-control-allow-origin": "*" } }));
  await page.route("**/plan", (r) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    plans.push(r.request().postData());
    return r.fulfill({ json: handlers(r.request().url()), headers: cors });
  });
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  return { page, ctx, urls, plans };
}
const box = (page, name) => page.getByRole("combobox", { name });

for (const lang of ["en", "ar"]) {
  // 1. Search as you type: nothing before 3 characters, a place after.
  const { page, ctx, urls, plans } = await open(lang, () => ({
    status: "ok", ranking_is_firm: true, message: { code: "only_one_route" }, routes: [okRoute([uncovered, metro, walk], true)],
  }));
  const to = box(page, lang === "ar" ? /إلى/ : /^to/i);
  await to.fill("Ta");
  await page.waitForTimeout(900);
  assert.equal(urls.filter((u) => u.includes("/places")).length, 0, "searched before 3 characters");
  await to.fill("Tahrir");
  await page.getByRole("button", { name: "Tahrir Square, Cairo" }).click();
  // From: a station.
  const from = box(page, lang === "ar" ? /من/ : /^from/i);
  await from.fill("Sadat");
  await page.getByRole("button", { name: /Sadat|السادات/ }).first().click();
  await page.getByRole("button", { name: /plan journey|خطّط الرحلة|خطط الرحلة/i }).click();

  // 2. The card shows the "not covered" leg, the at-least headline, the note and only-one-route.
  await page.getByText(lang === "ar" ? "غير مغطى من مسار" : "Not covered by MASAR").first().waitFor({ timeout: 15000 });
  await page.getByText(lang === "ar" ? /على الأقل 12\.8 دقيقة/ : /at least 12\.8 min/i).first().waitFor();
  await page.getByText(lang === "ar" ? "تم العثور على مسار واحد فقط" : "Only one route found").waitFor();
  await page.getByText(lang === "ar" ? /استقل باصًا أو ميكروباصًا أو تاكسيًا/ : /Take a bus, microbus or taxi to this station/).first().waitFor();
  // 3. Standing lines.
  await page.getByText(lang === "ar" ? /يغطي مسار المترو/ : /MASAR covers the Metro, the East Nile Monorail and the LRT/).first().waitFor();
  await page.getByText(lang === "ar" ? /خدمتي البحث ومسارات المشي/ : /sent to search and walking-route services/).first().waitFor();
  await page.getByText(lang === "ar" ? /openrouteservice\.org/ : /openrouteservice\.org/).first().waitFor();
  const sent = plans.map((p) => JSON.parse(p));
  assert.ok(sent.some((b) => b.to_lat === 30.046 && b.to_label?.startsWith("Tahrir") && b.from_station === 19), "plan call body");
  assert.ok(!urls.some((u) => /\/plan\?|to_lat|from_lat/.test(u)), "coordinates must not be in any URL");
  console.log(`ok  ${lang}: place search (3+ chars), uncovered leg, at-least text, notes`);
  await ctx.close();
}

// 4. Outside coverage: the message with the nearest station, and no route cards.
{
  const { page, ctx } = await open("en", () => ({
    status: "outside_coverage", end: "from", point: { lat: 30.02, lon: 30.97, label: "Sheikh Zayed" },
    nearest_station: station(88, "Bulaq Al-Dakrour", "بولاق الدكرور", 30.0375, 31.1955), distance_m: 21795,
  }));
  await box(page, /^to/i).fill("Sadat");
  await page.getByRole("button", { name: /Sadat/ }).first().click();
  await box(page, /^from/i).fill("Sheikh");
  await page.getByRole("button", { name: "Tahrir Square, Cairo" }).click(); // the faked place list
  await page.getByRole("button", { name: /plan journey/i }).click();
  await page.getByText(/Your start is outside MASAR coverage\. The nearest open station is Bulaq Al-Dakrour, about 21\.8 km away/).waitFor({ timeout: 15000 });
  assert.equal(await page.getByRole("article").count(), 0);
  console.log("ok  en: outside coverage message, no route");
  await ctx.close();
}
await browser.close();
