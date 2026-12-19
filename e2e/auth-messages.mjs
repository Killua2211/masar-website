// Error messages on the live sign-in / sign-up forms. Needs an existing test account: node e2e/auth-messages.mjs <baseUrl> <email>
import { chromium } from "playwright-core";
const [BASE, EMAIL] = [process.argv[2], process.argv[3]];
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });
async function run(lang, label, path, fill, block) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  if (block) await page.route("**/neonauth.**/**", (r) => r.abort());
  await page.goto(BASE + path, { waitUntil: "load" });
  await fill(page);
  await page.locator('button[type="submit"]').click();
  await page.waitForTimeout(3000);
  console.log(`${lang} | ${label}: ${JSON.stringify(await page.getByRole("status").allInnerTexts())}`);
  await ctx.close();
}
const signin = (pw) => async (p) => { await p.locator('input[name="email"]').fill(EMAIL); await p.locator('input[name="password"]').fill(pw); };
const signup = async (p) => {
  await p.locator('input[name="firstName"]').fill("Probe"); await p.locator('input[name="lastName"]').fill("Test");
  await p.locator('input[name="email"]').fill(EMAIL);
  await p.locator('input[name="password"]').fill("Probe-pass-12345"); await p.locator('input[name="confirmPassword"]').fill("Probe-pass-12345");
};
for (const lang of ["en", "ar"]) {
  await run(lang, "wrong password", "/signin", signin("Wrong-pass-999"));
  await run(lang, "account exists", "/signup", signup);
  await run(lang, "service unreachable", "/signin", signin("Wrong-pass-999"), true);
}
await browser.close();
