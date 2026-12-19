// "Stations in <area>" group in the station picker. The /areas answer is FAKED here, because the real file has no
// team-reviewed rows yet.   node e2e/areas.mjs [baseUrl]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const cors = { "access-control-allow-origin": "*" };
const st = (id, en, ar) => ({ id, name_en: en, name_ar: ar, lat: 30.07, lon: 31.34, status: "open", lines: [{ name_en: "Line 3", name_ar: "الخط الثالث" }] });
const nasr = { area_en: "Nasr City", area_ar: "مدينة نصر", stations: [st(93, "7th District", "الحي السابع"), st(94, "Marshal Ahmed Ismail", "المشير أحمد إسماعيل")] };

for (const lang of ["en", "ar"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.route("**/areas?*", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") ?? "";
    r.fulfill({ json: { areas: /nasr|نصر/i.test(q) ? [nasr] : [] }, headers: cors });
  });
  await page.route("**/stations?*", (r) => r.fulfill({ json: [], headers: cors }));
  await page.route("**/places?*", (r) => r.fulfill({ json: { places: [{ label: "Nasr City Mall", lat: 30.07, lon: 31.34 }] }, headers: cors }));
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  const from = page.getByRole("combobox").first();
  await from.fill(lang === "ar" ? "مدينة نصر" : "Nasr City");
  const heading = lang === "ar" ? "محطات في مدينة نصر" : "Stations in Nasr City";
  await page.getByText(heading).waitFor({ timeout: 8000 });
  const list = await page.getByRole("listbox").innerText();
  assert.ok(list.indexOf(heading) < list.toLowerCase().indexOf(lang === "ar" ? "أماكن" : "places"), "area group must be above Places");
  await page.getByRole("button", { name: /Marshal Ahmed Ismail|المشير أحمد إسماعيل/ }).click();
  assert.ok((await from.inputValue()).length > 0);
  await page.getByRole("combobox").first().fill("Atlantis");
  await page.waitForTimeout(1200);
  assert.equal(await page.getByText(/Stations in|محطات في/).count(), 0, "no group for a text that matches no area");
  assert.deepEqual(errors, []);
  console.log(`ok  ${lang}: "${heading}" above Places, picking a station works, no group for an unknown text`);
  await ctx.close();
}
await browser.close();
