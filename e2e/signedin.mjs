// Signed-in header, redirects and sign-out. The auth service is FAKED in the browser (no account is created, nothing
// is sent to the real service).   node e2e/signedin.mjs [baseUrl] [screenshotDir]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://localhost:5173";
const SHOTS = process.argv[3];
const EXE = process.env.BROWSER_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const EMAIL = "test.person@example.com";

async function open(lang, { signed }) {
  const state = { signed, signOutCalls: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem("masar-lang", l), lang);
  await page.route(/neonauth/, (route) => {
    const req = route.request();
    const headers = {
      "access-control-allow-origin": req.headers()["origin"] ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (req.url().includes("/sign-out")) {
      state.signOutCalls += 1;
      state.signed = false;
      return route.fulfill({ json: { success: true }, headers });
    }
    if (req.url().includes("/get-session")) {
      const now = new Date().toISOString();
      return route.fulfill({
        headers,
        json: state.signed
          ? { session: { id: "s1", userId: "u1", token: "fake", expiresAt: new Date(Date.now() + 864e5).toISOString(), createdAt: now, updatedAt: now },
              user: { id: "u1", name: lang === "ar" ? "منى" : "Mona", email: EMAIL, emailVerified: false, createdAt: now, updatedAt: now } }
          : null,
      });
    }
    return route.fulfill({ json: {}, headers });
  });
  return { page, ctx, state };
}

for (const lang of ["en", "ar"]) {
  const { page, ctx, state } = await open(lang, { signed: true });
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  const avatar = page.locator("header [aria-label]", { hasText: /^[A-Zم]$/ }).first();
  await avatar.waitFor({ timeout: 8000 });
  assert.equal((await avatar.innerText()).trim(), lang === "ar" ? "م" : "M");
  assert.equal(await page.getByRole("link", { name: /sign in|تسجيل الدخول/i }).count(), 0, "no Sign in link while signed in");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/header-${lang}.png`, clip: { x: 0, y: 0, width: 390, height: 120 } });

  // Mobile menu: name + Sign out
  await page.getByRole("button", { name: /menu|القائمة/i }).click();
  const out = page.getByRole("button", { name: lang === "ar" ? /تسجيل الخروج/ : /sign out/i });
  await out.waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-${lang}.png`, clip: { x: 0, y: 0, width: 390, height: 520 } });

  // /signin and /signup redirect home while signed in
  for (const path of ["/signin", "/signup"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "load" });
    await page.waitForURL(`${BASE}/`, { timeout: 8000 });
  }
  // The signed-in email shows on the Card page
  await page.goto(`${BASE}/card`, { waitUntil: "load" });
  await page.getByTestId("signed-in-as").waitFor({ timeout: 8000 });
  assert.ok((await page.getByTestId("signed-in-as").innerText()).includes(EMAIL));

  // Sign out clears the session and returns home
  await page.getByRole("button", { name: /menu|القائمة/i }).click();
  await page.getByRole("button", { name: lang === "ar" ? /تسجيل الخروج/ : /sign out/i }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
  await page.waitForTimeout(800);
  assert.equal(state.signOutCalls, 1);
  await page.getByRole("button", { name: /menu|القائمة/i }).click();
  await page.getByRole("link", { name: lang === "ar" ? /تسجيل الدخول/ : /sign in/i }).waitFor();
  assert.equal(await page.getByRole("button", { name: lang === "ar" ? /تسجيل الخروج/ : /sign out/i }).count(), 0);
  // Signed out: /signin shows the form again, /card goes to /signin
  await page.goto(`${BASE}/card`, { waitUntil: "load" });
  await page.waitForURL(/\/signin$/, { timeout: 8000 });
  console.log(`ok  ${lang}: avatar letter, Sign out in the menu, /signin and /signup redirect, email on /card, sign-out clears the session and returns home`);
  await ctx.close();
}
await browser.close();
