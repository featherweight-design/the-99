// probe:kbd-inputs — a focused text field stays in view when the phone keyboard opens (Hugh, 2026-12-03: the guest
// "Their name" field in Who's playing sat half under the sheet's foot with the keyboard up). Chromium cannot open a
// soft keyboard, so the probe stands in for one the way the unit tests do: `window.visualViewport` is replaced by a
// stub the probe resizes, which is the one input `useVisualViewportFrame` and `field-in-view.ts` read. It opens
// Who's playing at 390x844, seats three guests so the field sits at the foot of the sheet's scroller, opens the guest
// field, "raises the keyboard" (visible height 844 -> 470) and asserts the field lies inside the scroller's box, above
// the sheet footer and inside the visible window. At 1300 (no keyboard) it asserts the field is visible and the page
// behind did not scroll. Browser-only: the game lives in localStorage, nothing is written to the database.
//
//   PROBE_BASE=http://localhost:3392 node scripts/probe-kbd-inputs.mjs
// Optional: PLAY_DECK_ID=<deck> opens Track a game on a deck; PROBE_SHOTS=<dir> keeps a photograph of each width.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHOTS = process.env.PROBE_SHOTS;
const DECK = process.env.PLAY_DECK_ID;
const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 }, keyboard: 470 },
  { label: 1300, viewport: { width: 1300, height: 820 }, keyboard: 0 },
];

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL).catch((error) => {
    // setActive can navigate the page before evaluate returns; the reload below checks the session either way.
    if (/Execution context was destroyed/.test(String(error?.message))) return null;
    throw error;
  });
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  // Signing in reloads the page; wait it out (waitForFunction survives the navigation) so the walk's first
  // evaluate never races it.
  await page.waitForFunction(() => window.Clerk?.loaded && window.Clerk.user, null, { timeout: 60_000 });
  await page.waitForLoadState("load");
}

/** A controllable visual viewport: the page reads offsetTop/height/width and listens for resize and scroll. */
const STUB = `(() => {
  const vv = new EventTarget();
  Object.assign(vv, { offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1, width: innerWidth, height: innerHeight });
  Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
  window.__setVisibleHeight = (h) => { vv.height = h; vv.dispatchEvent(new Event("resize")); };
})();`;

async function walk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport, hasTouch: width.label === 390 });
  await context.addInitScript(STUB);
  const page = await context.newPage();
  const L = (s) => `${width.label}: ${s}`;
  try {
    await signIn(page);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/play${DECK ? `?deck=${DECK}` : ""}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    await page.getByTestId("who-guest-open").click();
    const field = page.getByTestId("who-guest-name");
    await field.waitFor();
    for (const name of ["Sam", "Ada", "Bo"]) {
      await field.fill(name);
      await field.press("Enter");
      await page.waitForTimeout(80);
    }
    await field.blur();
    await page.waitForTimeout(100);
    // The order a phone does it in: the field takes focus and the browser scrolls it into view against the FULL window,
    // then the keyboard rises and the window shrinks under it.
    await field.focus();
    await page.waitForTimeout(150);
    if (width.keyboard) await page.evaluate((h) => window.__setVisibleHeight(h), width.viewport.height - width.keyboard);
    await page.waitForTimeout(400);
    const m = await field.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const body = el.closest("[data-social-modal-body]");
      const footer = document.querySelector("[data-social-modal-footer]");
      const vv = window.visualViewport;
      return {
        top: r.top,
        bottom: r.bottom,
        bodyTop: body.getBoundingClientRect().top,
        bodyBottom: body.getBoundingClientRect().bottom,
        footerTop: footer ? footer.getBoundingClientRect().top : null,
        vvBottom: vv.offsetTop + vv.height,
        scrollY: window.scrollY,
      };
    });
    const inBody = m.top >= m.bodyTop - 0.5 && m.bottom <= m.bodyBottom + 0.5;
    report(L("the focused field lies inside the sheet body's visible box"), inBody, JSON.stringify(m));
    report(L("the focused field is above the sheet footer"), m.footerTop == null || m.bottom <= m.footerTop + 0.5);
    report(L("the focused field is inside the visible window"), m.bottom <= m.vvBottom + 0.5 && m.top >= 0);
    report(L("the page behind did not scroll"), m.scrollY === 0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/kbd-inputs-${width.label}.png` });
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) await walk(browser, width);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
