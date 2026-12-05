// Proves Who's playing keeps ONE size on every screen (D10 S1, Hugh 2026-12-05: the deck picker sheet changed size with the
// length of a deck list). Opens Home's Who's playing (/play?from=home), then walks the players screen and the decks screen and
// measures the dialog's height on each: they must match, and the desktop dialog must be min(640px, 80dvh), the phone's 86% of
// the visual viewport. Writes nothing (a guest lives in the sheet's state until Done, which this never presses).
//
//   PROBE_BASE=http://localhost:3391 node scripts/probe-steady-picker.mjs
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
  { label: "desktop-short", width: 1300, height: 640, mobile: false },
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
    await page.locator("[data-testid='who-tiles']").waitFor({ timeout: 30_000 });
    await page.waitForTimeout(700);
    const height = () => page.getByRole("dialog").evaluate((d) => d.getBoundingClientRect().height);
    const players = await height();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/steady-${w.label}-players.png` });
    // A guest seats a second player with no friend fixture; Next then opens the decks step.
    await page.locator("[data-testid='who-guest-open']").click();
    await page.locator("[data-testid='who-guest-name']").fill("Sam Reyes");
    await page.locator("[data-testid='who-guest-seat']").click();
    await page.waitForTimeout(300);
    await page.locator("[data-testid='who-next']").click();
    await page.locator("[data-testid='who-decks']").waitFor({ timeout: 10_000 });
    await page.waitForTimeout(500);
    const decks = await height();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/steady-${w.label}-decks.png` });
    const want = w.mobile ? w.height * 0.86 : Math.min(640, w.height * 0.8);
    check(`${tag}: players and decks screens are the same height`, Math.abs(players - decks) <= 1, `players ${players.toFixed(1)} decks ${decks.toFixed(1)}`);
    check(`${tag}: the height is the steady one`, Math.abs(decks - want) <= 2, `got ${decks.toFixed(1)} want ${want.toFixed(1)}`);
  } catch (e) {
    check(`${tag}: ran`, false, String(e).slice(0, 200));
  }
  await context.close();
}
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
