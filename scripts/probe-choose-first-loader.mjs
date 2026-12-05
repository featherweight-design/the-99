// probe:choose-first-loader: pressing Help me choose on the Commanders strip draws the loading screen at press,
// before the server answers. The page used to keep showing For you, with only the tab highlight moved, until the
// server's first byte (a kept route draws no overlay, and its own boundary commits only when the router can paint it).
//
// The probe holds the route's navigation request for HOLD_MS, so the server is slow on purpose, then presses the real
// tab at 390 and 1300 and checks, from the first frame after the press: the pending overlay is up, the address and page
// are still For you's, the form has not arrived, and the strip is still on screen above the screen. It then lets the
// request through and checks the form lands and the overlay clears. Read-only: it signs in and presses a tab, and
// writes nothing (`PROBE_SHOTS=<dir>` also saves the held screen at each width). Local server only (`PROBE_BASE`), a signed-in `+clerk_test` user like its siblings.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const HOLD_MS = 3000;
// One frame is 16ms; the press runs a React transition before the report lands, so allow a few.
const FRAMES_MS = 100;

const baseHost = new URL(BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(baseHost)) throw new Error(`probe:choose-first-loader refuses PROBE_BASE ${BASE}; it runs against a local server only.`);

const VIEWPORTS = [
  { label: 390, width: 390, height: 844 },
  { label: 1300, width: 1300, height: 900 },
];

let failures = 0;
function report(label, ok, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
}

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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}



await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/commanders`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);

    // Hold the tab's own navigation request (the RSC fetch for the route), never a prefetch or the document.
    let held = 0;
    await page.route("**/commanders/choose**", async (route) => {
      const h = route.request().headers();
      if (h["rsc"] && !h["next-router-prefetch"]) {
        held += 1;
        await new Promise((r) => setTimeout(r, HOLD_MS));
      }
      await route.continue();
    });

    await page.evaluate(() => {
      window.__first = null;
      window.__pressAt = null;
      document.addEventListener("click", (e) => { window.__pressAt = e.timeStamp; }, { capture: true });
      const tick = () => {
        if (window.__pressAt !== null && window.__first === null && document.querySelector('[data-testid="pending-overlay"]')) {
          window.__first = { at: performance.now(), path: location.pathname, form: Boolean(document.querySelector("main textarea")) };
        }
        requestAnimationFrame(tick);
      };
      tick();
    });

    const tab = page.getByTestId("commanders-tab-choose").first();
    await tab.click();
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => ({ first: window.__first, press: window.__pressAt, overlay: Boolean(document.querySelector('[data-testid="pending-overlay"]')), path: location.pathname, form: Boolean(document.querySelector("main textarea")) }));
    const lag = seen.first ? Math.round(seen.first.at - seen.press) : null;
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/choose-first-loader-${vp.label}.png` });
    report(`${vp.label} the loading screen is up within ${FRAMES_MS}ms of the press`, lag !== null && lag <= FRAMES_MS, `lag ${lag}ms, held ${held}`);
    report(`${vp.label} it draws before the server answers (still on For you, no form yet)`, seen.overlay && seen.path === "/commanders" && !seen.form, JSON.stringify({ overlay: seen.overlay, path: seen.path, form: seen.form }));
    const tabHit = await tab.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(top) && el.contains(top);
    });
    report(`${vp.label} the strip stays above it (the tab is the topmost thing at its own centre)`, tabHit);

    await onPage(page, "textarea").waitFor({ timeout: HOLD_MS + 30_000 });
    await page.waitForTimeout(800);
    report(`${vp.label} the form lands and the screen clears`, (await page.locator('[data-testid="pending-overlay"]').count()) === 0, `path ${new URL(page.url()).pathname}`);
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures > 0) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks pass");
