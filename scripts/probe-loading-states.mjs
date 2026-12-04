// probe:loading-states — what the first Analyze press does on screen (loading-states handoff, rules A4 and F1-F4), at
// 390x844 and 1300x900, on a never-analyzed whole deck:
//
//   a. The press moves to the skeleton AT ONCE: `analysis-skeleton` is drawn and `analysis-empty` is gone in the frame after
//      the press, not after the model answers (A4).
//   b. Phone, tab row scrolled off: the press brings the tab row back to 8px clear of the top, only upward (F1, F2), and
//      focus lands on the tab panel (F4).
//   c. Reduced motion: the same press lands there instantly, in one frame (F3).
//   d. Tab row on screen already (desktop): nothing moves (F1).
//
// It WRITES a reading on the deck it walks (the stub answers; `assertModelStandIn` refuses a live model), and DELETES it again
// in a `finally`. Point PROBE_TARGET_URL at a scratch branch or local-dev, never staging or production.
//
//   PROBE_SHOTS=<dir> also photographs the skeleton at each width (the PR's contact sheet).
//   PROBE_TARGET_URL=<scratch> PROBE_EMAIL=<+clerk_test account> PROBE_BASE=http://localhost:3250 node scripts/probe-loading-states.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertModelStandIn, pageGet } from "./lib/model-stand-in.mjs";
import { PAGE } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
// The server under test reads its own DATABASE_URL, so the probe's reads and cleanup must hit that same database;
// the branch refusal in `run` keeps it off staging and production.
const TARGET = process.env.PROBE_TARGET_URL ?? process.env.DATABASE_URL;
const EMAIL = process.env.PROBE_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!TARGET) throw new Error("Set PROBE_TARGET_URL to a scratch branch or local-dev.");
if (!EMAIL.includes("+clerk_test")) throw new Error("PROBE_EMAIL must be a +clerk_test account.");
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
const sql = neon(TARGET);

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const s = window.Clerk.client.signIn;
      let a = await s.create({ identifier: email });
      if (a.status === "needs_first_factor" || a.status === "needs_client_trust") {
        const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
        await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f.emailAddressId });
        a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (a.status !== "complete") return `sign-in status: ${a.status}`;
      await window.Clerk.setActive({ session: a.createdSessionId });
      return null;
    } catch (e) {
      return e?.errors?.[0]?.longMessage ?? String(e);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user.id);
  const { version } = JSON.parse(readFileSync(new URL("../src/lib/copy/about.version.json", import.meta.url), "utf8"));
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}

// Samples the page's scroll, the tab row's top and the skeleton/empty state every frame from before the press.
const OBSERVE = () => {
  const log = [];
  window.__log = log;
  const t0 = performance.now();
  const sample = (ts) => {
    const row = document.querySelector("#panel-analysis")?.parentElement?.querySelector("[role='tablist']") ?? document.querySelector("[role='tablist']");
    log.push({
      at: Math.round(ts - t0),
      y: Math.round(window.scrollY),
      rowTop: row ? Math.round(row.getBoundingClientRect().top) : null,
      skeleton: Boolean(document.querySelector("#panel-analysis [data-testid='analysis-skeleton']")),
      empty: Boolean(document.querySelector("#panel-analysis [data-testid='analysis-empty']")),
      focused: document.activeElement?.id === "panel-analysis",
    });
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
};

async function pressTab(page, name) {
  await page.locator(`${PAGE} [role='tab']:visible`, { hasText: name }).first().click();
}

async function walk(browser, deckId, width, reducedMotion, at) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: reducedMotion ? "reduce" : "no-preference" });
  const page = await context.newPage();
  await signIn(page);
  await assertModelStandIn(BASE, ["synopsis"], { get: pageGet(page) });
  await page.addInitScript(OBSERVE);
  await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
  await page.locator(`${PAGE} [role='tab']:visible`, { hasText: "Analysis" }).first().waitFor();
  await page.waitForTimeout(1_500);
  await pressTab(page, "Analysis");
  const analyze = page.locator(`${PAGE} button:visible`, { hasText: /^Analyze/ }).first();
  await analyze.waitFor({ timeout: 60_000 });
  // Scroll the tab row off the top (the reader pressed Analyze from further down), when the page is tall enough.
  const scrolled = await page.evaluate(() => {
    const row = document.querySelector("[role='tablist']");
    window.scrollTo(0, window.scrollY + row.getBoundingClientRect().top + 120);
    return Math.round(window.scrollY);
  });
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => ({ y: Math.round(window.scrollY), rowTop: Math.round(document.querySelector("[role='tablist']").getBoundingClientRect().top) }));
  await page.evaluate(() => { window.__log.length = 0; });
  await analyze.click();
  if (process.env.PROBE_SHOTS) {
    await page.locator(`${PAGE} [data-testid='analysis-skeleton']`).first().waitFor({ timeout: 5_000 });
    await page.screenshot({ path: `${process.env.PROBE_SHOTS}/skeleton-${width}${reducedMotion ? "-reduced" : ""}.png` });
  }
  await page.waitForTimeout(2_500);
  const log = await page.evaluate(() => window.__log);
  const early = log.filter((s) => s.skeleton);
  const firstSkeleton = early[0];
  const stillEmptyWhenSkeleton = early.some((s) => s.empty);
  report(at("the press draws the skeleton at once, never beside the empty state"), Boolean(firstSkeleton) && !stillEmptyWhenSkeleton,
    JSON.stringify({ firstSkeleton: firstSkeleton?.at ?? null, emptyBesideIt: stillEmptyWhenSkeleton }));
  const settled = early.at(-1) ?? log.at(-1);
  if (before.rowTop < 0) {
    report(at("the tab row comes back to 8px clear of the top"), Math.abs(settled.rowTop - 8) <= 1, JSON.stringify({ before, settled }));
    report(at("the page only moved up"), log.every((s, i) => i === 0 || s.y <= log[i - 1].y + 1), `from ${before.y} to ${settled.y}`);
    report(at("focus is on the tab panel"), settled.focused, String(settled.focused));
    if (reducedMotion) {
      const moved = log.filter((s) => s.y !== log[0].y);
      const frames = new Set(moved.map((s) => s.y)).size;
      report(at("reduced motion lands in one jump"), frames <= 2, `${frames} distinct scroll positions`);
    }
  } else {
    report(at("tab row already on screen: nothing moves"), log.every((s) => s.y === log[0].y), `scrolled ${scrolled}, row top ${before.rowTop}`);
  }
  await context.close();
}

async function run() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
    throw new Error(`probe:loading-states refuses branch ${branch ?? "(unknown)"}; point PROBE_TARGET_URL at local-dev or a scratch branch.`);
  }
  await clerkSetup();
  const browser = await chromium.launch();
  const created = new Set();
  try {
    const seed = await browser.newContext();
    const sp = await seed.newPage();
    const userId = await signIn(sp);
    await seed.close();
    const [bare] = await sql`
      select d.id from decks d where d.user_id = ${userId}
        and not exists (select 1 from deck_profiles p where p.deck_id = d.id)
        and (select coalesce(sum(quantity), 0) from deck_cards c where c.deck_id = d.id) >= 98
      order by d.name limit 1`;
    if (!bare) throw new Error("No unanalyzed whole deck to open.");
    for (const [width, reduced] of [[390, false], [390, true], [1300, false]]) {
      created.add(bare.id);
      await walk(browser, bare.id, width, reduced, (s) => `${s} @ ${width}${reduced ? " reduced motion" : ""}`);
      await sql`delete from deck_profiles where deck_id = ${bare.id}`;
    }
  } finally {
    await browser.close();
    for (const id of created) {
      try {
        await sql`delete from deck_profiles where deck_id = ${id}`;
      } catch (error) {
        console.error(`cleanup: the reading on ${id} was left behind:`, error.message);
      }
    }
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
