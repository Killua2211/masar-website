// Buses, trains and saved journeys on the journey page at phone width, against the real API.
//   node e2e/options.mjs [baseUrl]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: EXE, headless: true });

for (const lang of ["en", "ar"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-12-26T07:00:00Z")); // 9 in the morning in Cairo: buses are running
  const errors = [];
  const urls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => urls.push(r.url()));
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.goto(`${BASE}/journey`);
  const boxes = page.getByRole("combobox");
  const pick = async (n, text) => {
    await boxes.nth(n).fill(text);
    await page.getByRole("option").getByRole("button", { name: new RegExp(text, "i") }).first().click();
  };
  await pick(0, "Sheikh Zayed");
  await pick(1, "Mall of Arabia");
  await page.getByRole("button", { name: /plan journey|خط|ابحث/i }).last().click();
  await page.getByRole("heading", { name: lang === "ar" ? "بالأتوبيس أو الميكروباص" : "By bus or microbus" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: lang === "ar" ? "احفظ هذه الرحلة" : "Save this journey" }).click();
  await page.reload();
  await page.getByText(lang === "ar" ? "الرحلات المحفوظة" : "Saved journeys").waitFor();
  await page.getByRole("button", { name: /→/ }).first().click(); // planned again from the saved list
  await page.getByRole("heading", { name: lang === "ar" ? "بالأتوبيس أو الميكروباص" : "By bus or microbus" }).waitFor({ timeout: 60000 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page overflows");
  assert.ok(!urls.some((u) => /from_lat|to_lat/.test(u)), "coordinates are in a URL");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/options-${lang}.png`, fullPage: true });
  assert.deepEqual(errors, []);
  console.log(`ok  ${lang}: bus options, save, reload, plan again from the saved journey`);
  await ctx.close();
}
await browser.close();
