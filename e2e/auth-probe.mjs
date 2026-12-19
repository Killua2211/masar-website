// Reads the real network and console errors of the live sign-up form and the Google button. Creates nothing when it fails.
import { chromium } from "playwright-core";
const BASE = process.argv[2] ?? "https://masar-website-zeta.vercel.app";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const STAMP = Date.now();
console.log(`test email: masar-probe-${STAMP}@example.com`);
const browser = await chromium.launch({ executablePath: EXE, headless: true });
async function probe(label, act) {
  const page = await (await browser.newContext()).newPage();
  const log = [];
  page.on("console", (m) => m.type() === "error" && log.push("console: " + m.text().split("\n")[0].slice(0, 200)));
  page.on("requestfailed", (r) => log.push(`requestfailed: ${r.method()} ${new URL(r.url()).pathname} ${r.failure()?.errorText}`));
  page.on("response", async (r) => {
    if (r.url().includes("neonauth")) {
      let body = ""; try { body = (await r.text()).split("\n")[0].slice(0, 160); } catch {}
      log.push(`response: ${r.request().method()} ${new URL(r.url()).pathname} -> HTTP ${r.status()} ${body}`);
    }
  });
  await page.goto(`${BASE}/signup`, { waitUntil: "load" });
  await act(page);
  await page.waitForTimeout(4000);
  console.log("url after:", page.url());
  const shown = await page.getByRole("status").allInnerTexts().catch(() => []);
  console.log(`\n== ${label}\n` + log.join("\n") + `\nshown on page: ${JSON.stringify(shown)}`);
}
await probe("email sign-up", async (p) => {
  await p.locator('input[name="firstName"]').fill("Probe");
  await p.locator('input[name="lastName"]').fill("Test");
  await p.locator('input[name="email"]').fill(`masar-probe-${STAMP}@example.com`);
  await p.locator('input[name="password"]').fill("Probe-pass-12345");
  await p.locator('input[name="confirmPassword"]').fill("Probe-pass-12345");
  await p.locator('button[type="submit"]').click();
});
await probe("Google button", async (p) => { await p.getByRole("button", { name: /google/i }).click(); });
await browser.close();
