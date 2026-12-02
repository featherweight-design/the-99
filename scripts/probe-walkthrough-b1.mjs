// probe:walkthrough-b1: the walkthrough bug batch 1 behaviors, each pressed for real at 390 (touch) and 1300.
//
// LEGS (LEG=name, default all):
//  - toast-inert (3.12): with card details open, the Edit copies toast's Undo and close are not inert and a real press lands.
//  - play-next (10.1b): Who's playing > Next: the table stays on the table (no return to the sheet).
//  - play-new-game (10.1a): Home Start with an ended, unlogged game shows its result, with Log and Start a new game; pressing
//    the second opens Who's playing.
//  - end-game (10.7): End game stays on one line at 320 and 390.
//  - remove-friend (9.21): the Remove friend confirm is whole in the viewport and its buttons center their text.
//  - notes (8.13): the Notes field is a textarea and its tooltip draws over the sticky Add a card bar at 1300.
//
// Run by hand: PROBE_BASE=http://localhost:3211 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app node scripts/probe-walkthrough-b1.mjs
// Not part of `pnpm test`: it needs a browser and a signed-in session on a dev server.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const LEG = process.env.LEG ?? "all";
const OUT = process.env.PROBE_OUT ?? "/tmp/walkthrough-b1";
const failures = [];
export const check = (ok, what) => {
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

const WIDTHS = [{ width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }];
const legs = {};
export const leg = (name, fn) => { legs[name] = fn; };

await clerkSetup();
const browser = await chromium.launch();
try {
  const mod = await import("./probe-walkthrough-b1-legs.mjs");
  mod.register({ leg, check, OUT, BASE });
  for (const vp of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
    const page = await ctx.newPage();
    await signIn(page);
    for (const [name, fn] of Object.entries(legs)) {
      if (LEG !== "all" && LEG !== name) continue;
      console.log(`-- ${name} @${vp.width}`);
      try { await fn(page, vp); } catch (e) { check(false, `${name} @${vp.width} threw: ${String(e).split("\n")[0]}`); }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
console.log("\nall ok");
