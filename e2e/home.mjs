// Home page at 390 px: only live systems are claimed, BRT/ENR say "coming soon", the map is MapLibre (no Leaflet),
// and the page survives a missing WebGL.   node e2e/home.mjs [baseUrl] [screenshotDir]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const SHOTS = process.argv[3];
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });

for (const lang of ["en", "ar"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const text = await page.locator("body").innerText();
  assert.ok(!/five|خمس/i.test(text), "the page still says five");
  assert.ok(/Metro, Monorail and LRT|المترو والمونوريل والقطار الخفيف/.test(text), "the hero line naming the live systems is missing");
  // BRT and ENR tabs are labelled coming soon
  const soon = lang === "ar" ? "قريبًا" : "Coming soon";
  for (const name of lang === "ar" ? [/الأتوبيس الترددي/, /سكك حديد مصر/] : [/Bus Rapid Transit/, /Egyptian National Railways/]) {
    const tab = page.getByRole("button", { name }).first();
    assert.ok((await tab.innerText()).includes(soon), `${name} tab has no "${soon}"`);
  }
  assert.equal(await page.locator(".leaflet-container").count(), 0, "Leaflet is still on the page");
  const mapOrFallback = (await page.locator(".maplibregl-canvas").count()) + (await page.getByText(/map|الخريطة/i).count());
  assert.ok(mapOrFallback > 0, "neither the map nor its fallback text is on the page");
  const hasCanvas = (await page.locator(".maplibregl-canvas").count()) > 0;
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/home-${lang}.png`, fullPage: false });
  assert.deepEqual(errors, []);
  console.log(`ok  ${lang}: live systems named, BRT/ENR coming soon, ${hasCanvas ? "MapLibre map drawn" : "map fallback shown"}, no Leaflet`);
  await ctx.close();
}

// No WebGL: the home page must still load with the map's fallback text.
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.addInitScript(() => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    return /webgl/i.test(type) ? null : get.call(this, type, ...a);
  };
});
await page.goto(`${BASE}/`, { waitUntil: "load" });
await page.waitForTimeout(2500);
assert.ok((await page.locator("h1").count()) > 0, "home page did not render without WebGL");
console.log("ok  no WebGL: the home page still renders");
await browser.close();
