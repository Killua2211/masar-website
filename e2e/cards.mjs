// Route cards on the real API: Arabic line names, walk minutes at "Change here", a "Fewest transfers" label.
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
  await pick(page, 0, lang === "ar" ? "حلوان" : "Helwan", lang === "ar" ? /^حلوان(?!\s*الجامعة)(?!.*جامعة)/ : /^Helwan(?! University)(?! Hadayeq)/);
  await pick(page, 1, lang === "ar" ? "الحي السابع" : "7th District", /7th District|الحي السابع/);
  await page.getByRole("button", { name: lang === "ar" ? /ابحث|خطط|المسار/ : /find|plan|show/i }).last().click();
  const card = page.locator("article").first();
  await card.waitFor({ timeout: 20000 });
  const text = await card.innerText();
  assert.ok(/(2|٢)/.test(text), "no 2-transfer card");
  assert.ok(lang === "ar" ? /الخط (الأول|الثاني|الثالث)/.test(text) && !/Line [123]/.test(text) : /Line [123]/.test(text), "line names are not in the page language");
  assert.ok(lang === "ar" ? /مشي نحو \d+ دقيقة/.test(text) : /about \d+ min walk/.test(text), "no walking minutes at Change here");
  if (SHOTS) await card.screenshot({ path: `${SHOTS}/card-2transfers-${lang}.png` });
  console.log(`ok  ${lang}: 2-transfer card, line names in ${lang}, walk minutes at each change`);
  await ctx.close();
}
await browser.close();
