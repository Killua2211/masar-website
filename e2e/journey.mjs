// End-to-end check of /journey in a real browser (Edge or Chrome) with playwright-core.
//   npm run build && npx vite preview --port 5173   (in another terminal)
//   node e2e/journey.mjs [baseUrl]
// Runs the flow twice: normally, and with WebGL switched off (so the map cannot start).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5173";
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

async function pick(page, label, text, optionText) {
  const box = page.getByRole("combobox", { name: label });
  await box.fill(text);
  await page.getByRole("option", { name: new RegExp(optionText, "i") }).first().click();
}

async function run(name, { noWebGL }) {
  const browser = await chromium.launch({
    executablePath: EXE,
    headless: true,
    args: noWebGL ? ["--disable-gpu", "--disable-3d-apis", "--disable-webgl", "--disable-software-rasterizer"] : [],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  await page.goto(`${BASE}/journey`, { waitUntil: "load" });
  await page.getByRole("combobox", { name: /from/i }).waitFor();

  await pick(page, /from/i, "Cairo University", "Cairo University.*Line 2"); // the line is shown next to the name
  await pick(page, /^to/i, "Justice City", "^Justice City(?!,)"); // the station, not the searched place of the same name
  await page.getByRole("button", { name: /plan journey/i }).click();

  // The result: "At least N min" for a trip whose waiting time is missing, plus the warnings.
  await page.getByText(/at least \d/i).first().waitFor({ timeout: 60000 });
  await page.getByText(/waiting time not included/i).first().waitFor();
  await page.getByText(/riding time on board/i).first().waitFor();
  await page.getByText(/waiting at the first station and getting to the station are not included/i).first().waitFor();
  await page.getByText(/walking times between stations are estimates/i).first().waitFor();
  await page.getByText(/travel times on this route are estimates/i).first().waitFor();
  assert.ok(await page.locator("header").count(), `${name}: header is gone`);
  assert.ok(await page.locator("footer").count(), `${name}: footer is gone`);
  if (noWebGL) await page.getByText(/map can't be shown|تعذّر عرض الخريطة/i).first().waitFor();
  const app = await page.evaluate(() => document.getElementById("root")?.children.length);
  assert.equal(app, 1, `${name}: the app was unmounted`);
  console.log(`ok  ${name}` + (errors.length ? `  (console errors: ${errors.length})` : ""));
  errors.forEach((e) => console.log("    ", e.slice(0, 200)));
  await browser.close();
}

await run("with the map", { noWebGL: false });
await run("map disabled (no WebGL)", { noWebGL: true });
