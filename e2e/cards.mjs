// Route cards on the real API: numbered steps, Arabic line names, walk minutes at each change, "Show all stops".
//   node e2e/cards.mjs [baseUrl] [screenshotDir]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const SHOTS = process.argv[3];
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });

async function pick(page, index, text, nameRx) {
  const box = page.getByRole("combobox").nth(index);
  await box.fill(text);
  await page.getByRole("option", { name: nameRx }).first().click();
}

for (const lang of ["en", "ar"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  // Stations only (their option shows the line next to the name); a searched place of the same name would need the walking router.
  await pick(page, 0, lang === "ar" ? "حلوان" : "Helwan", lang === "ar" ? /^حلوان(?!.*جامعة).*الخط الأول/ : /^Helwan(?! University).*Line 1/);
  await pick(page, 1, lang === "ar" ? "الحي السابع" : "7th District", lang === "ar" ? /الحي السابع.*(مونوريل|المونوريل)/ : /7th District.*Monorail/);
  await page.getByRole("button", { name: lang === "ar" ? /خطّط الرحلة/ : /plan journey/i }).click();
  const card = page.locator("article").first();
  await card.waitFor({ timeout: 20000 }).catch(async (e) => {
    console.log("page text:", (await page.locator("main").innerText()).slice(0, 600));
    throw e;
  });
  const text = await card.innerText();
  if (process.env.DUMP) console.log(text);
  // Numbered steps: take <line> toward <last station>, ride N stops, then a "walk to the next line" step at each change.
  const takes = (text.match(lang === "ar" ? /استقل .* في اتجاه/g : /Take .* toward/g) ?? []).length;
  assert.equal(takes, 3, "a 2-transfer trip has three rides, each with 'Take <line> toward <station>'");
  const changes = (text.match(lang === "ar" ? /امشِ نحو \d+ (دقيقة|دقائق) إلى/g : /Walk about \d+ min to /g) ?? []).length;
  assert.equal(changes, 2, "not a 2-transfer card, or a change has no walking minutes");
  assert.ok(lang === "ar" ? /ركب .*محط|اركب .*محط/.test(text) : /Ride \d+ stops?, about \d+ min\. Get off at /.test(text), "no ride step");
  assert.ok(lang === "ar" ? /الخط (الأول|الثاني|الثالث)/.test(text) && !/Line [123]/.test(text) : /Line [123]/.test(text), "line names are not in the page language");
  const stopsList = card.getByRole("button", { name: lang === "ar" ? /عرض كل المحطات/ : /show all stops/i });
  const fares = await card.getByRole("link").evaluateAll((as) => as.map((a) => a.href));
  assert.deepEqual(fares, ["https://www.cairometro.gov.eg/en/bookings/4", "https://www.mobilitycairo.com/en/tickets/choose-your-ticket"], "fare links under the card");
  assert.ok(!/\d+\s*(LE|EGP|جنيه)/.test(text), "no prices on the card");
  await stopsList.click();
  assert.ok((await card.getByRole("listitem").count()) > 6, "the stops did not open");
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/card-2transfers-${lang}.png` });
  console.log(`ok  ${lang}: 2-transfer card, line names in ${lang}, walk minutes at each change`);
  await ctx.close();
}
await browser.close();
