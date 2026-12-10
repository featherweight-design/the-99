// probe:decks-stats-sort — Stats on /decks: the deck table's sort is an Instant press (decks stats R1, T2/T3).
// Real browser, signed in as the audit account, /decks?view=stats at 390 and 1300.
//
// Claims: (1) Value is the sorted head on arrival (desktop) / the Sort menu reads Value (phone);
// (2) one press on another head (desktop) or a menu pick (phone) moves the sort state inside the next frame, with no
// Server Action or network request behind it and no busy marker; (3) exactly one head carries aria-sort and the
// visible rows reorder to match; (4) with every Server Action and RSC reply held 2 s, the press still lands inside
// the frame (a sort that awaited the server would fail).
//
// Mutation it fails: make the head's onClick (desktop) and the OrderMenu onChange (phone) no-ops in
// src/components/decks/lineup/deck-table-card.tsx.
//
// Read-only. Needs an audit account with at least two decks that have build figures.
//
//   PROBE_BASE=http://localhost:3148 pnpm probe:decks-stats-sort
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:decks-stats-sort signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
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



const rowsOf = (page, desktop) => page.evaluate((d) => {
  const root = d ? document.querySelector('[data-stats-card="decks"] [role="table"]') : document.querySelector('[data-stats-card="decks"] .md\\:hidden');
  return [...root.querySelectorAll("[data-stats-deck-row]")].map((r) => r.getAttribute("data-stats-deck-row"));
}, desktop);

async function run(browser, state, width) {
  const desktop = !width.isMobile;
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  // Hold every non-GET and RSC reply 2 s: an Instant press must not wait on any of them.
  await context.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "GET" || req.url().includes("_rsc=")) await new Promise((r) => setTimeout(r, 2000));
    await route.continue();
  });
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  const posts = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(r.url()); });
  await page.goto(`${BASE}/decks?view=stats`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-stats-card="decks"]', { timeout: 120_000 });
  const card = page.locator('[data-stats-card="decks"]');
  const before = await rowsOf(page, desktop);
  report(before.length >= 2, "the table draws at least two decks", `${before.length} rows`);
  let afterPress;
  if (desktop) {
    const sortedHeads = () => card.locator('[role="columnheader"][aria-sort]').allTextContents();
    const first = await sortedHeads();
    report(first.length === 1 && /^Value/i.test(first[0].trim()), "Value is the sorted head on arrival", JSON.stringify(first));
    posts.length = 0;
    // One press, read in the page inside the next frame: the state must already have moved.
    const seen = await page.evaluate(() => new Promise((resolve) => {
      const btn = [...document.querySelectorAll('[data-stats-card="decks"] [role="columnheader"] button')].find((b) => /^ramp/i.test(b.textContent.trim()));
      btn.click();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const heads = [...document.querySelectorAll('[data-stats-card="decks"] [role="columnheader"][aria-sort]')].map((h) => h.textContent.trim());
        resolve({ heads, busy: !!document.querySelector('[data-stats-card="decks"] [aria-busy="true"]') });
      }));
    }));
    report(seen.heads.length === 1 && /^Ramp/i.test(seen.heads[0]), "one press moves aria-sort to Ramp inside two frames", JSON.stringify(seen.heads));
    report(!seen.busy, "no busy marker on the press");
    afterPress = await rowsOf(page, true);
  } else {
    const trigger = card.getByRole("button", { name: /^Sort · /i });
    report(/Value/i.test((await trigger.getAttribute("aria-label")) ?? ""), "the Sort menu reads Value on arrival", await trigger.getAttribute("aria-label"));
    await trigger.click();
    posts.length = 0;
    const item = page.getByRole("menuitemradio", { name: /^Ramp$/ });
    await item.click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    report(/Ramp/i.test((await trigger.getAttribute("aria-label")) ?? ""), "a menu pick moves the Sort label to Ramp inside two frames", await trigger.getAttribute("aria-label"));
    afterPress = await rowsOf(page, false);
  }
  report(posts.length === 0, "the press sends no request", `${posts.length} non-GET`);
  report(afterPress.length === before.length, "no deck lost or gained by the sort", `${before.length} -> ${afterPress.length}`);
  await page.waitForTimeout(1500);
  report((await rowsOf(page, desktop)).join() === afterPress.join(), "the order holds once the page settles");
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
