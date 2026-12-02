// probe:walkthrough-b2: the gap above the upload how-to line on first-run Home (walkthrough 2.1), at 390 and 1300.
//
// Read-only: it signs in as the dedicated first-run account (`onboard-probe+clerk_test@the99.app`, Clerk's development
// instance) and measures; it presses and writes nothing. Pass: the line "Coming from ..." sits at least 12px under the
// button group above it, not pressed against it.
//
// Run by hand: PROBE_BASE=http://localhost:3212 PROBE_OUT=<dir> node scripts/probe-walkthrough-b2.mjs
// Not part of `pnpm test`: it needs a browser and a signed-in session on a dev server.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { requireEnv } from "./lib/env.mjs";

requireEnv(["CLERK_SECRET_KEY"]);
const EMAIL = process.env.PROBE_EMAIL ?? "onboard-probe+clerk_test@the99.app";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const OUT = process.env.PROBE_OUT ?? "/tmp/walkthrough-b2";
const MIN_GAP = 12;
mkdirSync(OUT, { recursive: true });
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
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
try {
  for (const vp of [{ width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
    const page = await ctx.newPage();
    await signIn(page);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const lead = page.getByText(/^Coming from /).first();
    await lead.waitFor({ state: "attached", timeout: 30_000 });
    await lead.scrollIntoViewIfNeeded();
    const gap = await lead.evaluate((p) => {
      const buttons = document.querySelector("[data-step1-upload]")?.parentElement;
      if (!buttons) return null;
      return Math.round((p.getBoundingClientRect().top - buttons.getBoundingClientRect().bottom) * 10) / 10;
    });
    check(gap !== null && gap >= MIN_GAP, `how-to line sits ${gap}px under the buttons (>= ${MIN_GAP}) @${vp.width}`);
    await page.screenshot({ path: `${OUT}/howto-gap-${vp.width}.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
}
if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
console.log("\nall ok");
