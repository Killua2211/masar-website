import { chromium } from "playwright-core";
const BASE = "https://masar-website-zeta.vercel.app", S = process.argv[2];
const b = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
for (const lang of ["en", "ar"]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  // (a) fewest-transfers label: Faisal -> Marshal Ahmed Ismail (fastest has 3 changes, another option has 2)
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await page.getByRole("combobox").nth(0).fill(lang === "ar" ? "فيصل" : "Faisal");
  await page.getByRole("option", { name: lang === "ar" ? /^فيصل.*الخط الثاني/ : /^Faisal.*Line 2/ }).first().click();
  await page.getByRole("combobox").nth(1).fill(lang === "ar" ? "المشير أحمد" : "Marshal Ahmed");
  await page.getByRole("option", { name: /Marshal Ahmed Ismail|المشير أحمد/ }).first().click();
  await page.getByRole("button", { name: lang === "ar" ? /خطّط الرحلة/ : /plan journey/i }).click();
  await page.locator("article").first().waitFor({ timeout: 20000 });
  const labels = await page.locator("article p.uppercase, article p[class*=tracking]").allInnerTexts();
  console.log(lang, "labels:", JSON.stringify(labels.slice(0, 4)));
  await page.screenshot({ path: `${S}/planner-labels-${lang}.png`, fullPage: false });
  // (b) uncovered-leg trip: a place far from any station (New Cairo) to Sadat
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await page.getByRole("combobox").nth(0).fill(lang === "ar" ? "الرحاب" : "Al Rehab City");
  await page.waitForTimeout(2500);
  const opts = await page.getByRole("option").allInnerTexts();
  console.log(lang, "options:", JSON.stringify(opts.slice(0, 4)));
  await ctx.close();
}
await b.close();
