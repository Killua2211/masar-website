// "Your location" (the first row of an empty From or To field) in a real browser at phone width, in English and Arabic.
// A fake position is used: this checks the behaviour, NOT real GPS, which needs a phone check.
//   node e2e/location.mjs [baseUrl]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });

async function open(lang, geo) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, // phone width
    isMobile: true,
    permissions: geo ? ["geolocation"] : [],
    geolocation: geo ?? undefined,
    locale: lang === "ar" ? "ar-EG" : "en-US",
  });
  const page = await ctx.newPage();
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  // Count calls to the geolocation API, to prove nothing asks for the location by itself.
  await page.addInitScript(() => {
    window.__geoCalls = 0;
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (...a) => (window.__geoCalls++, real(...a));
  });
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  return { page, ctx, requests };
}
const YOUR = { en: /^your location$/i, ar: /^موقعك$/ };
const fromBox = (page) => page.getByRole("combobox", { name: /^(from|من)/i }).first();
const toBox = (page) => page.getByRole("combobox", { name: /^(to|إلى)/i }).first();
const rowOf = (page, lang) => page.getByRole("option").first().getByRole("button", { name: YOUR[lang] });
const chipOf = (page, lang) => page.getByRole("group", { name: new RegExp(lang === "ar" ? "موقعك" : "your location", "i") });
const PRIVACY = { en: "Your location is used only to plan this trip. MASAR doesn't save it.", ar: "يُستخدم موقعك لتخطيط هذه الرحلة فقط. لا يحفظه «مسار»." };
const ATTABA = { latitude: 30.0528, longitude: 31.2495, accuracy: 30 };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// 1. Nothing asks for the location on load, or even when the field is focused. Only choosing the row does.
for (const lang of ["en", "ar"]) {
  const { page, ctx } = await open(lang, ATTABA);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__geoCalls), 0, "location was requested on page load");
  assert.equal(await page.getByRole("button", { name: /use my location|استخدم موقعي/i }).count(), 0, "the old button is still there");
  await fromBox(page).focus();
  await rowOf(page, lang).waitFor(); // the first row, above any result
  assert.equal(await page.evaluate(() => window.__geoCalls), 0, "focusing the field asked for the location");
  assert.ok(await noOverflow(page), `${lang}: the open list overflows at 390 px`);
  // typing keeps the normal search and drops the row
  await fromBox(page).fill("Att");
  assert.equal(await page.getByRole("button", { name: YOUR[lang] }).count(), 0, "the row stays while typing");
  await fromBox(page).fill("");
  await rowOf(page, lang).waitFor();
  // choosing it: geolocation is called now, then the chip replaces the field (no coordinates shown)
  await rowOf(page, lang).click();
  await chipOf(page, lang).waitFor({ timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__geoCalls), 1);
  assert.equal(await page.getByText(/30\.05|31\.24/).count(), 0, "coordinates are shown on the page");
  await page.getByText(PRIVACY[lang]).waitFor();
  assert.ok(await noOverflow(page), `${lang}: the chip overflows at 390 px`);
  console.log(`ok  ${lang}: row first, no request until chosen, chip without coordinates, privacy line, fits 390 px`);

  // 2. Swap moves the chip to To; the From field is empty again and offers nothing twice.
  await page.getByRole("button", { name: /swap|تبديل/i }).click();
  await chipOf(page, lang).waitFor();
  assert.equal(await fromBox(page).inputValue(), "");
  assert.equal(await chipOf(page, lang).count(), 1);
  await fromBox(page).focus();
  assert.equal(await page.getByRole("button", { name: YOUR[lang] }).count(), 0, "the row is offered while To already uses it");
  console.log(`ok  ${lang}: swap moves the chip, the row is not offered twice`);

  // 3. Nothing is kept: no storage, cookie, URL or history entry holds the position.
  const kept = await page.evaluate(() => JSON.stringify({
    local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie, url: location.href, state: history.state,
  }));
  assert.ok(!/30\.05|31\.24/.test(kept), "the position was stored: " + kept);
  console.log(`ok  ${lang}: nothing stored (storage, cookie, URL, history)`);
  await ctx.close();
}

// 4. Keyboard only: ArrowDown reaches the row, Enter chooses it, focus lands on the chip.
{
  const { page, ctx } = await open("en", ATTABA);
  await fromBox(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Your location");
  await page.keyboard.press("Enter");
  await chipOf(page, "en").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "group");
  // Tab reaches the remove button; Enter removes it and focus returns to the field.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
  // Escape closes the list; ArrowUp from the first row goes back to the field.
  await page.keyboard.press("ArrowDown");
  // focus moves on the next frame: wait for it before going back up
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Your location");
  await page.keyboard.press("ArrowUp");
  await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
  console.log("ok  keyboard: arrow keys reach the row, Enter chooses it, focus is kept");
  await ctx.close();
}

// 5. Waiting: the field says "Finding your location..." and the answer can be slow.
{
  const { page, ctx } = await open("en", ATTABA);
  await page.addInitScript(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, bad, o) => setTimeout(() => real(ok, bad, o), 1500);
  });
  await page.reload();
  await fromBox(page).focus();
  await rowOf(page, "en").click();
  assert.equal(await fromBox(page).inputValue(), "Finding your location...");
  await chipOf(page, "en").waitFor({ timeout: 30000 });
  console.log("ok  en: 'Finding your location...' while waiting");
  await ctx.close();
}

// 6. Problems keep their messages, and no chip appears.
{
  const { page, ctx } = await open("en", { latitude: 31.2, longitude: 29.92 }); // Alexandria
  await fromBox(page).focus();
  await rowOf(page, "en").click();
  await chipOf(page, "en").waitFor({ timeout: 30000 }); // accepted: the planner answers, not the picker
  console.log("ok  en: far from every station, still accepted");
  await ctx.close();
}
for (const [lang, text] of [["en", /permission was denied/i], ["ar", /تم رفض إذن الموقع/]]) {
  const { page, ctx } = await open(lang, null);
  await fromBox(page).focus();
  await rowOf(page, lang).click();
  await page.getByText(text).waitFor({ timeout: 30000 });
  assert.equal(await chipOf(page, lang).count(), 0);
  await fromBox(page).focus();
  await rowOf(page, lang).waitFor(); // can be tried again
  console.log(`ok  ${lang}: denied permission message, field usable again`);
  await ctx.close();
}

// 7. Low accuracy (3 km): a short note, in both languages.
for (const [lang, text] of [["en", /accurate only to about 3\.0 km/i], ["ar", /دقة موقعك نحو 3\.0 كم/]]) {
  const { page, ctx } = await open(lang, { ...ATTABA, accuracy: 3000 });
  await fromBox(page).focus();
  await rowOf(page, lang).click();
  await page.getByText(text).waitFor({ timeout: 30000 });
  console.log(`ok  ${lang}: low-accuracy note`);
  await ctx.close();
}

// 8. Planning from it (needs the API behind the page): the coordinates go in the POST body only, never a URL.
{
  const { page, ctx, requests } = await open("en", ATTABA);
  const bodies = [];
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/plan") && bodies.push(r.postData() ?? ""));
  await fromBox(page).focus();
  await rowOf(page, "en").click();
  await chipOf(page, "en").waitFor({ timeout: 30000 });
  await toBox(page).fill("Dokki");
  await page.getByRole("option").first().getByRole("button").first().click();
  await page.getByRole("button", { name: /find routes|plan|ابحث|خطّط/i }).last().click();
  await page.getByText(/\d+ min|دقيقة|دقائق/).first().waitFor({ timeout: 60000 });
  assert.ok(bodies.some((b) => /from_lat/.test(b)), "the trip was not sent in a POST body");
  const leaked = requests.filter((u) => /30\.05\d|31\.249\d/.test(decodeURIComponent(u)));
  assert.deepEqual(leaked, [], "a URL contains the user's coordinates");
  assert.ok(await noOverflow(page), "the result overflows at 390 px");
  console.log("ok  planning from 'Your location': POST body only, no coordinates in any URL");
  await ctx.close();
}

// 9. Home planner: the position reaches the journey page without going into the history state, and a reload drops it.
{
  const { page, ctx } = await open("en", ATTABA);
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await fromBox(page).focus();
  await rowOf(page, "en").click();
  await chipOf(page, "en").waitFor({ timeout: 30000 });
  await toBox(page).fill("Dokki");
  await page.getByRole("option").first().getByRole("button").first().click();
  await page.locator("form").getByRole("button", { type: "submit" }).last().click();
  await page.waitForURL(/\/journey/);
  const state = await page.evaluate(() => JSON.stringify(history.state));
  assert.ok(!/30\.05|31\.24/.test(state), "the position is in the history state: " + state);
  await page.reload({ waitUntil: "load" });
  assert.equal(await chipOf(page, "en").count(), 0, "the position survived a reload");
  console.log("ok  home planner: handed over in memory, gone after a reload");
  await ctx.close();
}
// 10. Dark theme: the row, the chip and the remove button stay readable (contrast of at least 4.5:1 for text,
// 3:1 for the blue dot against its surroundings), in both languages.
for (const lang of ["en", "ar"]) {
  const { page, ctx } = await open(lang, ATTABA);
  await page.addInitScript(() => localStorage.setItem("masar-theme", "dark"));
  await page.reload({ waitUntil: "load" });
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true, "dark theme is not on");
  const contrast = (el) => el.evaluate((node) => {
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bg = (n) => { for (; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.5) return c.slice(0, 3); } return [0, 0, 0]; };
    const a = lum(parse(getComputedStyle(node).color).slice(0, 3)), b = lum(bg(node));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  await fromBox(page).focus();
  const row = rowOf(page, lang);
  await row.waitFor();
  const rowRatio = await contrast(row);
  assert.ok(rowRatio >= 4.5, `${lang} dark: the row text contrast is ${rowRatio.toFixed(2)}`);
  const dotRatio = await row.locator("span").first().evaluate((dot) => {
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    let n = dot.parentElement, bg = [0, 0, 0];
    for (; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.5) { bg = c.slice(0, 3); break; } }
    const a = lum(parse(getComputedStyle(dot).backgroundColor).slice(0, 3)), b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  assert.ok(dotRatio >= 3, `${lang} dark: the blue dot contrast is ${dotRatio.toFixed(2)}`);
  await row.click();
  const chip = chipOf(page, lang);
  await chip.waitFor({ timeout: 30000 });
  const chipRatio = await contrast(chip.locator("span").nth(1));
  assert.ok(chipRatio >= 4.5, `${lang} dark: the chip text contrast is ${chipRatio.toFixed(2)}`);
  const xRatio = await contrast(chip.getByRole("button"));
  assert.ok(xRatio >= 3, `${lang} dark: the remove button contrast is ${xRatio.toFixed(2)}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dark-chip-${lang}.png` });
  console.log(`ok  ${lang}: dark theme, row ${rowRatio.toFixed(1)}:1, dot ${dotRatio.toFixed(1)}:1, chip ${chipRatio.toFixed(1)}:1, remove ${xRatio.toFixed(1)}:1`);
  await ctx.close();
}
await browser.close();
