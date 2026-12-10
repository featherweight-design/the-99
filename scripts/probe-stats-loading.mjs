// probe:stats-loading — Decks > Stats arrival draws its loading skeleton, laid out card for card like the loaded page
// (stats loading L1-L8, handoff design_handoff_the99_stats_loading).
//
// Real browser, signed in as the audit account, at 390 and 1300. Claims:
//  (1) arriving on /decks?view=stats from another page, with the RSC reply held, the Stats skeleton replaces the generic
//      loading screen at 400 ms: seven `data-stats-skeleton` cards;
//  (2) every skeleton card's top is within 1 px of the loaded page's card top (same width, six-deck account) — a skeleton
//      that drifts makes the cards jump when the page lands;
//  (3) the skeleton is inert and aria-hidden, with one `role=status` reading "Loading…";
//  (4) pressing Stats from inside /decks (the in-page switch) never draws the skeleton, even with the reply held.
//
// Mutation it fails: in src/lib/shell/pending-routes.ts make the `decks` case ignore `viewOf(href)` (no stats shape):
// claim (1) fails. Edit a height in STATS_CARD_HEIGHT: claim (2) fails.
//
// Read-only. Needs an audit account with six decks (the heights are the six-deck figures); local-dev has 21, so run it on a
// scratch branch off local-dev trimmed to six (docs/probes.md).
//
//   PROBE_BASE=http://localhost:3181 pnpm probe:stats-loading
//
//   PROBE_BASE=http://localhost:3148 pnpm probe:stats-loading
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:stats-loading signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const WIDTHS = [
  { label: "phone 390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { label: "desktop 1300", viewport: { width: 1300, height: 900 } },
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

// Tops from the page title, the one anchor both screens draw: the skeleton is an overlay on whatever page was open.
const tops = (page, sel, key, root) =>
  page.evaluate(([s, k, r]) => {
    const h = document.querySelector(r + " h1").getBoundingClientRect().top;
    return Object.fromEntries([...document.querySelectorAll(s)].map((e) => [e.dataset[k], Math.round(e.getBoundingClientRect().top - h)]));
  }, [sel, key, root]);

async function run(browser, state, w) {
  const context = await browser.newContext({ storageState: state, viewport: w.viewport, isMobile: w.isMobile, hasTouch: w.hasTouch });
  const page = await context.newPage();
  console.log(`\n${w.label}`);
  await page.goto(`${BASE}/decks?view=stats`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-stats-card="collection"]', { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const loaded = await tops(page, "[data-stats-card]", "statsCard", "main");

  // Arrival from elsewhere (About's Open Stats link), the Stats reply held.
  await page.goto(`${BASE}/about/decks`, { waitUntil: "domcontentloaded" });
  const open = page.locator('a[href^="/decks?view=stats"]:visible').first();
  await open.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  let release;
  const held = new Promise((r) => (release = r));
  await page.route(/\/decks\?view=stats/, async (route) => { await held; await route.continue(); });
  await open.click();
  const shown = await page.waitForSelector('[data-testid="stats-loading"]', { timeout: 6_000 }).then(() => true, () => false);
  report(shown, "arriving on /decks?view=stats draws the Stats skeleton once the 400 ms is up");
  if (shown) {
    await page.waitForTimeout(300);
    const sk = await tops(page, "[data-stats-skeleton]", "statsSkeleton", '[data-testid="stats-loading"]');
    report(Object.keys(sk).length === 7, "the skeleton draws seven cards", Object.keys(sk).join(","));
    const drift = Object.keys(loaded).filter((id) => !(id in sk) || Math.abs(sk[id] - loaded[id]) > 1).map((id) => `${id} ${sk[id]} vs ${loaded[id]}`);
    report(drift.length === 0, "every skeleton card top is within 1 px of the loaded one", drift.join("; ") || "all 7 match");
    const a = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="stats-loading"]');
      const body = root.querySelector("[inert]");
      const status = root.querySelectorAll('[role="status"]');
      return { inert: !!body && body.getAttribute("aria-hidden") === "true", status: status.length, text: status[0]?.textContent ?? "" };
    });
    report(a.inert, "the skeleton body is inert and aria-hidden");
    report(a.status === 1 && /^Loading/.test(a.text), "one role=status reads Loading", `${a.status} "${a.text}"`);
  }
  release();
  await page.waitForSelector('[data-stats-card="collection"]', { timeout: 60_000 });
  await page.unroute(/\/decks\?view=stats/);

  // The in-page press never draws it.
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[role="tab"]', { timeout: 60_000 });
  await page.waitForTimeout(1000);
  let release2;
  const held2 = new Promise((r) => (release2 = r));
  await page.route(/view=stats/, async (route) => { await held2; await route.continue(); });
  await page.locator("#decks-view-tab-stats").click();
  await page.waitForTimeout(1200);
  const inPage = await page.locator('[data-testid="stats-loading"]').count();
  report(inPage === 0, "pressing Stats inside /decks never draws the skeleton", `${inPage} skeletons`);
  release2();
  await context.close();
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const state = await signIn(browser);
  for (const w of WIDTHS) await run(browser, state, w);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
