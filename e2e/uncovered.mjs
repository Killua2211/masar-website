// The two "uncovered" cases on the route card, in Arabic and English, at phone width, with screenshots.
//   node e2e/uncovered.mjs [baseUrl] [screenshotFolder]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const SHOTS = process.argv[3];
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });

const T = {
  shortEn: "Walking this takes about 25 min. A short bus, microbus or taxi ride also works.",
  shortAr: "المشي لهذه المسافة يستغرق نحو 25 دقيقة. ويمكنك أيضًا ركوب باص أو ميكروباص أو تاكسي لمسافة قصيرة.",
  longEn: "Take a bus, microbus or taxi to this station. MASAR doesn't cover these yet.",
  longAr: "استقل باصًا أو ميكروباصًا أو تاكسيًا حتى هذه المحطة. هذه الوسائل غير مشمولة في «مسار» حتى الآن.",
};
const sadat = { id: 19, name_en: "Sadat", name_ar: "السادات", lat: 30.0444, lon: 31.2344 };
const mezallat = { id: 53, name_en: "Al-Mezallat", name_ar: "المظلات", lat: 30.1041, lon: 31.2462 };
const ride = { type: "metro", line_id: 2, line_name: "Line 2", mode: "metro", minutes: 9.5, time_method: "estimate", change_from_previous: null, stations: [mezallat, sadat] };
const leg = (short) => ({
  type: "uncovered", role: "access", from: { lat: 30.17, lon: 31.24, label: "Start" }, to: mezallat,
  distance_m: short ? 2100 : 7354, straight_line_m: short ? 1800 : 7354, minutes: null, geometry: null,
  walk_estimate_min: short ? 25 : null, time_method: short ? "estimate" : null,
  text_en: short ? T.shortEn : T.longEn, text_ar: short ? T.shortAr : T.longAr,
});
const route = (short) => ({
  labels: ["fastest", "fewest_transfers"], eta_min: 9.5, eta_is_lower_bound: true, lower_bound_reasons: ["uncovered_leg"],
  transfers: 0, stations: [mezallat, sadat], legs: [leg(short), ride],
  warnings: ["Part of this trip is not covered by MASAR: the time shown does not include it."],
});
const cors = { "access-control-allow-origin": "*" };

for (const lang of ["ar", "en"]) {
  for (const [name, short] of [["2km", true], ["5km", false]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const page = await ctx.newPage();
    await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
    await page.route("**/stations?*", (r) => r.fulfill({ json: [{ ...sadat, status: "open", lines: [{ name_en: "Line 1", name_ar: "الخط الأول" }] }], headers: cors }));
    await page.route("**/places?*", (r) => r.fulfill({ json: { places: [{ label: "Start", lat: 30.17, lon: 31.24 }] }, headers: cors }));
    const planCors = { ...cors, "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" };
    await page.route("**/plan", (r) => r.request().method() === "OPTIONS" ? r.fulfill({ status: 204, headers: planCors }) : r.fulfill({ json: { status: "ok", ranking_is_firm: true, message: { code: "only_one_route" }, routes: [route(short)] }, headers: planCors }));
    await page.goto(`${BASE}/journey`, { waitUntil: "load" });
    await page.getByRole("combobox", { name: lang === "ar" ? /من/ : /^from/i }).fill("Start");
    await page.getByRole("button", { name: /^Start$/ }).click();
    await page.getByRole("combobox", { name: lang === "ar" ? /إلى/ : /^to/i }).fill("Sadat");
    await page.getByRole("button", { name: /Sadat|السادات/ }).first().click();
    await page.getByRole("button", { name: /plan journey|خطّط الرحلة|خطط الرحلة/i }).click();

    const text = lang === "ar" ? (short ? T.shortAr : T.longAr) : short ? T.shortEn : T.longEn;
    await page.getByText(text, { exact: true }).waitFor({ timeout: 15000 });
    await page.getByText(lang === "ar" ? "هذا الجزء غير مشمول في الإجمالي." : "This leg is not included in the total.").waitFor();
    await page.getByText(lang === "ar" ? "غير مغطى من مسار" : "Not covered by MASAR").first().waitFor();
    const card = page.getByRole("article").first();
    const cardText = await card.innerText();
    if (short) assert.match(cardText, lang === "ar" ? /مشي 25 دقيقة/ : /Walk 25 min/);
    else assert.doesNotMatch(cardText, lang === "ar" ? /مشي \d+ دقيقة/ : /Walk \d+ min/); // no walking time for the long case
    assert.match(cardText, lang === "ar" ? /على الأقل 9\.5 دقيقة/ : /at least 9\.5 min/i);
    assert.match(cardText, lang === "ar" ? /على مسار والمشي، ولا يشمل الوصول إلى المحطة/ : /On MASAR and walking, not including getting to the station/);
    // the headline is short now: one or two lines at 390 px
    const h = await card.locator("span.font-serif").first().boundingBox();
    assert.ok(h.height < 90, `headline is ${h.height}px tall`);
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/card-${lang}-${name}.png` });
    console.log(`ok  ${lang} ${name}: text, "not included in the total", lower bound`);
    await ctx.close();
  }
}
await browser.close();
