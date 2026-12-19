// Screenshots at 390 px with software WebGL (SwiftShader), so the map really draws.
//   node e2e/screenshots.mjs [baseUrl] [outDir]      (default out: .scratch/shots)
// The fallback card uses e2e/fixtures/fallback-plan.json: a real plan from the real network with the walking router
// forced to fail (MASAR_FORCE_WALK_FALLBACK=1). Everything else is the live API.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "https://masar-website-zeta.vercel.app";
const OUT = process.argv[3] ?? ".scratch/shots";
mkdirSync(OUT, { recursive: true });
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({
  executablePath: EXE,
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"],
});
const FALLBACK = JSON.parse(readFileSync(new URL("./fixtures/fallback-plan.json", import.meta.url), "utf8"));

async function newPage(lang) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  return { ctx, page };
}
const hasWebGL = (page) => page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
async function mapShot(page, file) {
  const canvas = page.locator(".maplibregl-canvas").first();
  await canvas.waitFor({ timeout: 20000 });
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForTimeout(7000); // tiles and the route need a moment
  await page.screenshot({ path: `${OUT}/${file}` });
}
// Put the top of an element just under the sticky header (scrollIntoView would hide its headline behind it).
async function scrollUnderHeader(page, locator) {
  await locator.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 84));
  await page.waitForTimeout(800);
}
async function pickStation(page, i, text, rx) {
  await page.getByRole("combobox").nth(i).fill(text);
  await page.getByRole("option", { name: rx }).first().click();
}

for (const lang of ["en", "ar"]) {
  const ar = lang === "ar";
  const plan = () => page.getByRole("button", { name: ar ? /خطّط الرحلة/ : /plan journey/i }).click();
  let { ctx, page } = await newPage(lang);

  // 1. Home page with the map
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  assert.ok(await hasWebGL(page), "software WebGL is not available");
  await mapShot(page, `home-map-${lang}.png`);

  // 2. Journey page with a drawn route (2 transfers)
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await pickStation(page, 0, ar ? "حلوان" : "Helwan", ar ? /^حلوان(?!.*جامعة).*الخط الأول/ : /^Helwan(?! University).*Line 1/);
  await pickStation(page, 1, ar ? "الحي السابع" : "7th District", ar ? /الحي السابع.*مونوريل/ : /7th District.*Monorail/);
  await plan();
  await page.locator("article").first().waitFor({ timeout: 20000 });
  await mapShot(page, `journey-route-${lang}.png`);

  // 3. Uncovered-leg card: Madinaty -> Sadat, scrolled to the card
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await page.getByRole("combobox").nth(0).fill(ar ? "مدينتي" : "Madinaty");
  const place = page.getByRole("option").filter({ hasNotText: /Line|الخط|Monorail|مونوريل/ }).first();
  await place.waitFor({ timeout: 15000 });
  await place.click();
  await pickStation(page, 1, ar ? "السادات" : "Sadat", ar ? /^السادات.*الخط الأول/ : /^Sadat.*Line 1/);
  await plan();
  const card = page.locator("article").first();
  await card.waitFor({ timeout: 20000 });
  const cardText = await card.innerText();
  assert.ok(/not covered|غير مغطى/i.test(cardText), "the uncovered card does not say 'not covered'");
  await scrollUnderHeader(page, card);
  await page.screenshot({ path: `${OUT}/uncovered-card-${lang}.png` });
  await ctx.close();

  // 4. Fallback card (walking router forced to fail; the plan comes from the real network)
  ({ ctx, page } = await newPage(lang));
  const planCors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST" };
  await page.route("**/plan", (r) => r.request().method() === "OPTIONS" ? r.fulfill({ status: 204, headers: planCors }) : r.fulfill({ json: FALLBACK, headers: planCors }));
  await page.route("**/places?*", (r) => r.fulfill({ json: { places: [{ label: "Zamalek", lat: 30.0626, lon: 31.2197 }, { label: "Heliopolis Square", lat: 30.0905, lon: 31.3226 }] }, headers: { "access-control-allow-origin": "*" } }));
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await page.getByRole("combobox").nth(0).fill("Zamalek");
  await page.getByRole("option", { name: "Zamalek" }).first().click();
  await page.getByRole("combobox").nth(1).fill("Heliopolis Square");
  await page.getByRole("option", { name: "Heliopolis Square" }).first().click();
  await plan();
  const fb = page.locator("article").first();
  await fb.waitFor({ timeout: 20000 });
  const fbText = await fb.innerText();
  assert.ok(ar ? /قُدّرت أزمنة المشي من المسافة/.test(fbText) : /Walking times were estimated from distance because the walking-route service was busy/.test(fbText), "fallback warning missing on the card");
  assert.ok(ar ? /تقدير/.test(fbText) : /estimate/i.test(fbText), "walking legs are not marked as estimates");
  await scrollUnderHeader(page, fb);
  await page.screenshot({ path: `${OUT}/fallback-card-${lang}.png` });
  console.log(`ok  ${lang}: home map, journey route, uncovered card, fallback card (warning + estimate marks)`);
  await ctx.close();
}
await browser.close();
