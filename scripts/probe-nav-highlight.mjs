// probe:nav-highlight — the nav's highlight moves to the pressed item at press time, not when the
// page commits. In a real browser at 1300x900 (the rail) and 390x844 (the tab bar).
//
// From Home, press Collection with its route's RSC reply held for HOLD_MS. In the page, from the
// press's pointerdown (a capture listener) to the first animation frame where it matters:
//   1. Collection's slot is `aria-current="page"` within a frame or two of the press, while the
//      router is still on `/` (the reply is held, so nothing has committed).
//   2. Home's slot has dropped `aria-current` in that same frame: one highlight, never two or none.
//   3. After the reply lands the router is on `/collection` and Collection is still the one lit.
//   4. Pressing the slot of the page already open leaves it lit and moves nothing.
//
// Mutation it is built to fail: `useHighlightedPath` returning `pathname` (the highlight waits for
// the commit, so check 1 reads Home lit at the press frame and Collection unlit).
//
// Read-only: it signs in and presses, nothing is written. Local dev only (the development Clerk
// instance, a +clerk_test address, code 424242). Never staging or production.
//
//   PROBE_BASE=http://localhost:3101 pnpm probe:nav-highlight
//   PROBE_SHOTS=<dir> also saves the held frame at each width.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:nav-highlight signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const HOLD_MS = 2500;
const SHOTS = process.env.PROBE_SHOTS ?? null;
// A press this long after the pointerdown is still "at press": two frames at 60Hz plus slack.
const AT_PRESS_MS = 100;
const WIDTHS = [
  { label: "desktop 1300", viewport: { width: 1300, height: 900 } },
  { label: "phone 390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

let failures = 0;
function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " ok " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  await page.evaluate(async (email) => {
    const s = window.Clerk.client.signIn;
    let a = await s.create({ identifier: email });
    if (a.status !== "complete") {
      const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
      await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
      a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
    }
    if (a.status !== "complete") throw new Error(`sign-in status ${a.status}`);
    await window.Clerk.setActive({ session: a.createdSessionId });
  }, EMAIL);
  const state = await context.storageState();
  await context.close();
  return state;
}

// Armed before the press. Stamps the pointerdown, then on every frame whether the nav's visible
// slot for `href` is the current page and whether any other visible slot still is.
const WATCH = (href) => {
  const visibleSlot = (h) =>
    [...document.querySelectorAll(`[data-shell-nav] a[href="${h}"]`)].find((el) => el.getClientRects().length > 0);
  const lit = () =>
    [...document.querySelectorAll("[data-shell-nav] a[aria-current='page']")]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => el.getAttribute("href"));
  const seen = (window.__hl = { down: null, litAt: null, litSet: null, path: null, done: false });
  window.addEventListener("pointerdown", () => { seen.down ??= performance.now(); }, { capture: true, once: true });
  const tick = () => {
    if (window.__hl !== seen) return;
    if (seen.down != null && seen.litAt == null && visibleSlot(href)?.getAttribute("aria-current") === "page") {
      seen.litAt = performance.now();
      seen.litSet = lit();
      seen.path = location.pathname;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const litNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-shell-nav] a[aria-current='page']")]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => el.getAttribute("href")),
  );

async function run(browser, state, width) {
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  const page = await context.newPage();
  let hold = false;
  await page.route("**/collection**", async (route) => {
    const req = route.request();
    if (hold && req.method() === "GET" && (req.headers()["rsc"] || req.url().includes("_rsc"))) {
      await new Promise((r) => setTimeout(r, HOLD_MS));
    }
    await route.continue().catch(() => {});
  });
  // Compile /collection on a dev server before the held run, then come back to Home by a full load.
  await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1", { timeout: 90_000 }).catch(() => {});
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-shell-nav] a[href='/collection']", { state: "attached", timeout: 60_000 });
  await page.waitForTimeout(1500);
  console.log(`\n${width.label}`);
  report(new URL(page.url()).pathname === "/", "starts on Home", page.url());
  report(JSON.stringify(await litNow(page)) === JSON.stringify(["/"]), "Home is the lit slot at rest", JSON.stringify(await litNow(page)));

  await page.evaluate(WATCH, "/collection");
  hold = true;
  const slot = page.locator("[data-shell-nav] a[href='/collection']:visible").first();
  const box = await slot.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForFunction(() => window.__hl?.litAt != null, null, { timeout: HOLD_MS + 5000 });
  const hl = await page.evaluate(() => window.__hl);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/held-${width.viewport.width}.png` });
  const delay = hl.litAt - hl.down;
  report(delay <= AT_PRESS_MS, `Collection lit within ${AT_PRESS_MS}ms of the press`, `${Math.round(delay)}ms`);
  report(hl.path === "/", "the router was still on Home at that frame (nothing had committed)", `path ${hl.path}`);
  report(JSON.stringify(hl.litSet) === JSON.stringify(["/collection"]), "exactly one slot lit, Collection, in that frame", JSON.stringify(hl.litSet));

  await page.waitForURL("**/collection", { timeout: HOLD_MS + 20_000 });
  await page.waitForSelector("h1", { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(500);
  hold = false;
  report(JSON.stringify(await litNow(page)) === JSON.stringify(["/collection"]), "after the commit, Collection is still the one lit", JSON.stringify(await litNow(page)));

  // A press on the slot of the page already open starts no run and moves nothing.
  const own = page.locator("[data-shell-nav] a[href='/collection']:visible").first();
  const ob = await own.boundingBox();
  await page.mouse.click(ob.x + ob.width / 2, ob.y + ob.height / 2);
  await page.waitForTimeout(300);
  report(JSON.stringify(await litNow(page)) === JSON.stringify(["/collection"]), "pressing the open page's slot leaves it lit", JSON.stringify(await litNow(page)));
  await context.close();
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  const state = await signIn(browser);
  for (const width of WIDTHS) await run(browser, state, width);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
