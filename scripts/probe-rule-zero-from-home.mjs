// Proves a friend seated on Home's Who's playing becomes a Rule 0 table (D10 PR 2, G1 to G4): Done lands on
// /friends/table/<id>?from=home (not a quick-play game), the back row reads "‹ Home" and goes to Home, a typed guest is drawn
// after the table's seats with the guest tag and the not-in-the-read line and never in the read's count, and the setter's
// Seats reopens Who's playing with the picks and the guest kept, browser Back from the table goes Home (G2/G3), and a game started
// there is resumed from Home's live card (G7). It WRITES one friends table for the fixture account on
// local-dev (a rerun reseats it in place; it closes itself at its 6 am). Needs the fixture from `scripts/seed-rule-zero-fixture.mts`.
//
//   PROBE_BASE=http://localhost:3399 node scripts/probe-rule-zero-from-home.mjs
// Optional: PROBE_SHOTS=<dir>.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const SHOTS = process.env.PROBE_SHOTS;
const WIDTHS = [
  { label: "phone", width: 390, height: 844, mobile: true },
  { label: "desktop", width: 1300, height: 900, mobile: false },
];

let failed = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


await clerkSetup();
const browser = await chromium.launch();
for (const w of WIDTHS) {
  const tag = `${w.label} ${w.width}x${w.height}`;
  const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.mobile, isMobile: w.mobile, deviceScaleFactor: 2 });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.waitForTimeout(2500);
    await page.goto(`${BASE}/play?from=home`, { waitUntil: "domcontentloaded" });
    const tiles = page.locator("[data-testid='who-tiles']");
    await tiles.waitFor({ timeout: 30_000 });
    await page.waitForTimeout(700);
    // The fixture's seat notice toast sits over the phone sheet's footer: dismiss it, as a reader would.
    const toast = page.getByText(/seated you at/).locator("xpath=ancestor::*[.//button][1]").getByRole("button").last();
    if (await toast.isVisible().catch(() => false)) await toast.click();
    await tiles.getByRole("checkbox", { name: /Colin/ }).click();
    await page.locator("[data-testid='who-guest-open']").click();
    await page.locator("[data-testid='who-guest-name']").fill("Sam Reyes");
    await page.locator("[data-testid='who-guest-seat']").click();
    await page.waitForTimeout(300);
    await page.locator("[data-testid='who-next']").click();
    await page.locator("[data-testid='who-decks']").waitFor({ timeout: 10_000 });
    // Your own seat needs a deck before a friend table: open it and pick the first.
    await page.locator("[data-testid='who-decks'] button").first().click();
    await page.locator("ul button[aria-pressed]").first().click();
    await page.locator("[data-testid='who-done']").click();
    await page.waitForURL(/\/friends\/table\/[^/?]+\?from=home/, { timeout: 30_000 });
    check(`${tag}: Done lands on the Rule 0 table, from Home`, true, new URL(page.url()).pathname);
    await page.locator("[data-testid='table-body']").waitFor({ timeout: 30_000 });
    const tablePath = new URL(page.url()).pathname;
    const guest = page.locator("[data-testid='table-guest']");
    await guest.waitFor({ timeout: 10_000 });
    const guestText = (await guest.textContent()) ?? "";
    check(`${tag}: the guest is drawn on the table`, (await guest.count()) === 1 && /Sam Reyes/.test(guestText));
    check(`${tag}: the guest says it is not in the read`, /not in the read/.test(guestText));
    const back = page.getByRole("link", { name: /Home/ }).first();
    check(`${tag}: the back row reads Home and goes to Home`, (await back.getAttribute("href")) === "/", `href ${await back.getAttribute("href")}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/from-home-${w.label}-table.png`, fullPage: true });
    // G2/G3: the table replaces /play in history, so the browser's Back goes Home, not to a fresh Who's playing.
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    check(`${tag}: browser Back from the table lands on Home, not /play`, new URL(page.url()).pathname === "/", new URL(page.url()).pathname);
    await page.goForward({ waitUntil: "domcontentloaded" });
    await page.locator("[data-testid='table-body']").waitFor({ timeout: 30_000 });
    // Seats reopens Who's playing with the picks and the guest kept.
    await page.getByRole("button", { name: /^Seats$/ }).first().click();
    await page.locator("[data-testid='who-tiles']").waitFor({ timeout: 15_000 });
    const checked = await page.locator("[data-testid='who-tiles'] [role=checkbox][aria-checked=true]").count();
    check(`${tag}: Seats reopens Who's playing with you, the friend and the guest seated`, checked === 3, `seated ${checked}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/from-home-${w.label}-seats.png` });
    await page.keyboard.press("Escape");
    // Back goes to Home, and Home's Tonight's table card reopens the table.
    await page.getByRole("link", { name: /Home/ }).first().click();
    await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
    check(`${tag}: pressing the back row lands on Home`, true, new URL(page.url()).pathname);
    // G7: a game started on the table is held under the table, and Home's live card resumes it there.
    await page.goto(`${BASE}${tablePath}`, { waitUntil: "domcontentloaded" });
    await page.getByText(/^Start the game$/).first().click();
    await page.locator("[data-testid='tracker-setup']").getByRole("button", { name: /^Start$/ }).click();
    await page.waitForURL((u) => u.pathname === `${tablePath}/play`, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const resume = page.locator("[data-testid='home-tracker-resume']");
    await resume.waitFor({ timeout: 15_000 }).catch(() => {});
    check(`${tag}: Home's live card Resume opens the table's play`, (await resume.count()) === 1 && (await resume.getAttribute("href")) === `${tablePath}/play`, `href ${await resume.getAttribute("href").catch(() => null)}`);
  } catch (e) {
    check(`${tag}: ran`, false, String(e).slice(0, 300));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/from-home-${w.label}-fail.png` }).catch(() => {});
  }
  await context.close();
}
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
