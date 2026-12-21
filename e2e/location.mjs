// "Use my location" in a real browser at phone width, in English and Arabic.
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
const button = (page) => page.getByRole("button", { name: /use my location|استخدم موقعي/i });

// 1. Nothing asks for the location until the button is tapped.
{
  const { page, ctx } = await open("en", { latitude: 30.0528, longitude: 31.2495 });
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__geoCalls), 0, "location was requested before the button was tapped");
  // 2. Near Attaba subway station (Line 3): fills From with the nearest station and shows its line.
  await button(page).click();
  await page.getByText(/nearest station: attaba.*line 3.*about \d+ m away.*approximate/i).waitFor({ timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__geoCalls), 1);
  assert.match(await page.getByRole("combobox", { name: /from/i }).inputValue(), /attaba/i);
  await page.getByText(/your location is used only to plan this trip\. masar doesn't save it/i).waitFor();
  // The field can still be edited afterwards.
  await page.getByRole("combobox", { name: /from/i }).fill("Dokki");
  assert.equal(await page.getByText(/nearest station:/i).count(), 0);
  console.log("ok  en: nearest station with its line, privacy note, editable");
  await ctx.close();
}

// 3. Far away (Alexandria): no station is filled.
{
  const { page, ctx } = await open("en", { latitude: 31.2, longitude: 29.92 });
  await button(page).click();
  await page.getByText("No MASAR station near you").waitFor({ timeout: 30000 });
  assert.equal(await page.getByRole("combobox", { name: /from/i }).inputValue(), "");
  console.log("ok  en: more than 3 km away, nothing filled");
  await ctx.close();
}

// 4. Permission denied: a clear message and the button is not left spinning.
{
  const { page, ctx } = await open("en", null);
  await button(page).click();
  await page.getByText(/permission was denied/i).waitFor({ timeout: 30000 });
  await button(page).waitFor(); // back to "Use my location"
  console.log("ok  en: denied permission message");
  await ctx.close();
}

// 5. Arabic: the same flow, with Arabic text.
{
  const { page, ctx } = await open("ar", { latitude: 30.0528, longitude: 31.2495 });
  await button(page).click();
  await page.getByText(/أقرب محطة.*الخط الثالث.*نحو \d+ م/).waitFor({ timeout: 30000 });
  await page.getByText("يُستخدم موقعك لتخطيط هذه الرحلة فقط. لا يحفظه «مسار».").waitFor();
  console.log("ok  ar: nearest station, line and privacy note in Arabic");
  await ctx.close();
}
{
  const { page, ctx } = await open("ar", null);
  await button(page).click();
  await page.getByText(/تم رفض إذن الموقع/).waitFor({ timeout: 30000 });
  console.log("ok  ar: denied permission message");
  await ctx.close();
}

// 6. The position is never sent: no request URL contains coordinates.
{
  const { page, ctx, requests } = await open("en", { latitude: 30.0528, longitude: 31.2495 });
  await button(page).click();
  await page.getByText(/nearest station/i).waitFor({ timeout: 30000 });
  const leaked = requests.filter((u) => /30\.05\d|31\.249\d/.test(decodeURIComponent(u)));
  assert.deepEqual(leaked, [], "a request contains the user's coordinates");
  console.log("ok  no request contains the coordinates");
  await ctx.close();
}
await browser.close();
