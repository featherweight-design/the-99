// probe:help-me-choose-press: pressing the Help me choose door from a page outside the Commanders place (/decks/new)
// draws a loading screen before Help me choose arrives, within 1000ms of the press, never leaving the old page up until
// the route is ready and then jumping (#3656). The route response is held 1500ms so the wait is long enough to see.
//
// Dev has no loading-boundary prefetch, so this proves the overlay path (400ms) from outside the place, not the
// at-press paint a production prefetch gives. Needs a signed-in account (read-only: no write happens).
//
//   PROBE_BASE=http://localhost:3000 node scripts/probe-help-me-choose-press.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

// The server answers Help me choose slowly (1.5s), so the wait is long enough to see what the press draws.
const SLOW_MS = 1500;
// A loading screen of any kind: the route's own, the shell's page fallback, or the pending overlay.
const SCREEN = "[data-testid='pending-overlay']:not([data-leaving]), [data-loading-screen], [data-testid='choose-loading']";
// Pages outside the Commanders place that carry a link to Help me choose.
const STARTS = (process.env.PROBE_STARTS ?? "/decks/new").split(",");

// In the page, from the press's pointerdown: the first frame that draws a loading screen, and the first frame at the
// destination's address. The press's own address is read back so a screen drawn at the destination does not count.
const ARM = ([screen, dest]) => {
  const s = { at: null, screen: null, arrived: null, screenFirst: null };
  window.__press = s;
  addEventListener("pointerdown", () => { s.at ??= performance.now(); }, { capture: true, once: true });
  const tick = () => {
    if (window.__press !== s) return;
    if (s.at != null) {
      const now = performance.now();
      const atDest = location.pathname === dest;
      if (!atDest && s.screen == null && document.querySelector(screen)) s.screen = now;
      if (atDest && s.arrived == null) s.arrived = now;
      if (s.arrived != null) return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const width of [1300, 390]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
      const page = await context.newPage();
      await signIn(page);
      for (const start of STARTS) {
        const label = `${start} at ${width}`;
        await page.goto(`${BASE}${start}`, { waitUntil: "domcontentloaded" });
        const link = page.locator("a[href='/commanders/choose']:visible, a[href='/decks/new/choose']:visible").first();
        await link.waitFor({ state: "visible", timeout: 90_000 });
        const dest = new URL(await link.evaluate((a) => a.href)).pathname;
        await page.evaluate(ARM, [SCREEN, dest]);
        // Slow only the Help me choose request the press makes, never the page that is already open.
        const held = (u) => u.pathname === dest;
        await page.route(held, async (route) => {
          await new Promise((r) => setTimeout(r, SLOW_MS));
          await route.continue();
        });
        await link.click();
        await page.waitForFunction(() => window.__press?.arrived != null, null, { timeout: 90_000 });
        const s = await page.evaluate(() => window.__press);
        await page.unroute(held);
        const waited = s.arrived - s.at;
        report(
          `${label}: a loading screen draws before Help me choose arrives`,
          s.screen != null,
          s.screen == null ? `none drawn in the ${waited.toFixed(0)}ms between the press and the jump` : `drawn ${(s.screen - s.at).toFixed(0)}ms after the press, the page arrived at ${waited.toFixed(0)}ms`,
        );
        report(`${label}: the screen is up within 1000ms of the press`, s.screen != null && s.screen - s.at <= 1000, s.screen == null ? "never drawn" : `${(s.screen - s.at).toFixed(0)}ms`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
