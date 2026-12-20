// probe:deck-tab-switch: a plain tab switch from far down the page lands the panel at the top (#3851).
//
// At 390x844 (with and without reduced motion) and 1300x900, on a fixture deck this script writes for the signed-in
// account and deletes in a `finally`: scroll to the foot of the deck page, press Analysis, Tuning, Games, Versions and
// Your deck in turn, then the deck tab bar's Shopping, Stats, Notes and All. After each press the panel's top sits under the pinned bar, within 10px of its foot (8 by the code) (smooth scroll, so
// it waits for the scroll to settle); the panel holds focus; and a press with the tab row on screen moves nothing.
//
// Writes only its own deck: local-dev or a scratch branch, never staging or production.
//   PROBE_BASE=http://localhost:3711 node scripts/probe-deck-tab-switch.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { requireEnv } from "./lib/env.mjs";
import { PRODUCTION_BRANCH, STAGING_BRANCH } from "./lib/scratch-branch.mjs";

neonConfig.webSocketConstructor = ws;
const { E2E_AUDIT_USER_EMAIL: EMAIL, E2E_AUDIT_USER_PASSWORD: PASSWORD, DATABASE_URL } = requireEnv([
  "E2E_AUDIT_USER_EMAIL", "E2E_AUDIT_USER_PASSWORD", "CLERK_SECRET_KEY", "DATABASE_URL",
]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const TEMPLATE = process.env.PROBE_TEMPLATE_DECK ?? "a1111111-1111-1111-1111-111111111111";
const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];
const failures = [];
let passes = 0;
function check(w, label, ok, note = "") {
  if (ok) passes++;
  else failures.push(`[${w}] ${label}`);
  console.log(`${ok ? "PASS" : "FAIL"} [${w}] ${label}${note ? ` (${note})` : ""}`);
}

const pool = new Pool({ connectionString: DATABASE_URL });
const createdDeckIds = [];

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async ([email, password]) => {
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
  }, [EMAIL, PASSWORD]);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}

/** A 99-card deck for the account and two versions: v2 drops two cards v1 had and takes two new ones. */
async function buildDeck(userId) {
  // It writes only rows of its own (a deck it deletes in `finally`), so local-dev is fine; production and staging never are.
  const branch = (await pool.query(`select current_setting('neon.branch_id', true) as branch`)).rows[0]?.branch;
  if (!branch || branch === PRODUCTION_BRANCH || branch === STAGING_BRANCH) {
    throw new Error(`refusing to write a fixture deck: DATABASE_URL names ${branch ?? "an unknown branch"}. Use local-dev or a scratch branch.`);
  }
  const t = (await pool.query(`select commander_oracle_id, partner_oracle_id from decks where id = $1`, [TEMPLATE])).rows[0];
  if (!t) throw new Error(`No template deck ${TEMPLATE}.`);
  const { rows } = await pool.query(
    `insert into decks (user_id, name, commander_oracle_id, partner_oracle_id, filled) values ($1, $2, $3, $4, true) returning id`,
    [userId, "Probe · deck tabs", t.commander_oracle_id, t.partner_oracle_id],
  );
  const deckId = rows[0].id;
  createdDeckIds.push(deckId);
  await pool.query(
    `insert into deck_cards (deck_id, oracle_id, quantity, auto) select $1, oracle_id, quantity, false from deck_cards where deck_id = $2`,
    [deckId, TEMPLATE],
  );
  for (const number of [1, 2]) {
    const v = await pool.query(
      `insert into deck_versions (deck_id, number, commander_oracle_id, partner_oracle_id, committed_at, commander_since)
       values ($1, $2, $3, $4, now() - $5::interval, now() - $5::interval) returning id`,
      [deckId, number, t.commander_oracle_id, t.partner_oracle_id, `${(3 - number) * 20} days`],
    );
    const id = v.rows[0].id;
    // v1 holds everything but the first two cards; v2 holds everything but the last two: two in, two out.
    await pool.query(
      `insert into deck_version_cards (version_id, oracle_id, quantity)
       select $1, oracle_id, quantity from (
         select oracle_id, quantity, row_number() over (order by oracle_id) as rn, count(*) over () as total
         from deck_cards where deck_id = $2) c
       where ($3 = 1 and rn > 2) or ($3 = 2 and rn <= total - 2)`,
      [id, deckId, number],
    );
  }
  return deckId;
}

const bar = (page) =>
  page.evaluate(() => {
    const el = document.querySelector("[data-deck-tabs-bar]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const tl = el.querySelector('[role="tablist"]').getBoundingClientRect();
    const pin = [...el.querySelectorAll("[data-pinned-toolbar-group]")].map((g) => g.getBoundingClientRect()).find((r) => r.width > 0) ?? null;
    return {
      top: Math.round(r.top), bottom: Math.round(r.bottom), hiddenAway: el.hasAttribute("data-scrolled-away") || getComputedStyle(el).transform !== "none",
      pinned: pin !== null, pinTop: pin ? Math.round(pin.top) : null, pinLeft: pin ? Math.round(pin.left) : null,
      tabsTop: Math.round(tl.top), tabsRight: Math.round(tl.right),
      offset: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-offset")) || 0,
    };
  });
const dock = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-testid="quick-add-dock"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), vh: window.innerHeight, foot: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--deck-foot-h")) || 0 };
  });
const scrollTo = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y); await page.waitForTimeout(450); };


const settle = async (page) => {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const y = await page.evaluate(() => Math.round(window.scrollY));
    if (y === last) return y;
    last = y;
    await page.waitForTimeout(120);
  }
  return last;
};
const geometry = (page, panelId) =>
  page.evaluate((id) => {
    const bar = document.querySelector("[data-deck-tabs-bar]").getBoundingClientRect();
    const panel = document.getElementById(id);
    return {
      barBottom: Math.round(bar.bottom),
      panelTop: panel ? Math.round(panel.getBoundingClientRect().top) : null,
      focused: document.activeElement?.id === id,
      scrollY: Math.round(window.scrollY),
    };
  }, panelId);

await clerkSetup();
const browser = await chromium.launch();
try {
  const setup = await browser.newContext({ viewport: WIDTHS[1] });
  const sp = await setup.newPage();
  const userId = await signIn(sp);
  const deckId = await buildDeck(userId);
  await setup.close();

  for (const w of WIDTHS) {
    for (const reduced of w.phone ? [false, true] : [false]) {
      const label = reduced ? `${w.name} reduced motion` : w.name;
      const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone, reducedMotion: reduced ? "reduce" : "no-preference" });
      const page = await context.newPage();
      await signIn(page);
      await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.locator("[data-deck-tabs-bar]").waitFor({ timeout: 60_000 });
      await page.waitForTimeout(800);
      for (const [tab, panel] of [["tab-analysis", "panel-analysis"], ["tab-tuning", "panel-tuning"], ["tab-games", "panel-games"], ["tab-versions", "panel-versions"], ["tab-deck", "panel-deck"]]) {
        // Deep: below the tab row and the head of whatever panel is open.
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
        await page.waitForTimeout(500);
        const before = await page.evaluate(() => Math.round(window.scrollY));
        await page.locator(`#${tab}`).click();
        await page.locator(`#${panel}`).waitFor({ timeout: 30_000 });
        if (reduced) await page.waitForTimeout(150);
        await settle(page);
        const g = await geometry(page, panel);
        const clear = g.panelTop - g.barBottom;
        // A panel shorter than the viewport leaves the page unable to scroll the panel to the bar: allow the browser's own clamp.
        const maxY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        const clamped = g.scrollY >= maxY - 2;
        check(label, `${tab}: from y=${before} the panel's top lands under the bar (${clear}px clear)`, clear >= -1 && (clear <= 10 || clamped), JSON.stringify(g));
        check(label, `${tab}: focus is on the panel`, g.focused, JSON.stringify(g));
        if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/${label.replaceAll(" ", "-")}-${tab}.png` });
      }
      // The deck tab bar's All · Shopping · Stats · Notes switch (Hugh, 2026-12-20): from deep in the list, each body opens
      // with the deck panel's top under the bar, as a tab press does.
      for (const seg of ["shopping", "stats", "notes", "all"]) {
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
        await page.waitForTimeout(500);
        const before = await page.evaluate(() => Math.round(window.scrollY));
        await page.locator(`#deck-bar-tab-${seg}`).click();
        await page.locator(`#deck-bar-panel-${seg}`).waitFor({ timeout: 30_000 });
        if (reduced) await page.waitForTimeout(150);
        await settle(page);
        const g = await geometry(page, "panel-deck");
        const clear = g.panelTop - g.barBottom;
        const maxY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        const clamped = g.scrollY >= maxY - 2;
        check(label, `deck bar ${seg}: from y=${before} the deck panel's top lands under the bar (${clear}px clear)`, clear >= -1 && (clear <= 10 || clamped), JSON.stringify(g));
        if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/${label.replaceAll(" ", "-")}-deck-bar-${seg}.png` });
      }
      // Already on screen: with the tab row in view and the panel's top below the bar, a press moves nothing.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(400);
      await page.locator("#tab-deck").click();
      await settle(page);
      const rowY = await page.evaluate(() => Math.max(0, Math.round(document.querySelector('[role="tablist"]').getBoundingClientRect().top + window.scrollY - 120)));
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), rowY);
      await page.waitForTimeout(400);
      const placed = await page.evaluate(() => Math.round(window.scrollY));
      await page.locator("#tab-analysis").click();
      await page.locator("#panel-analysis").waitFor();
      await settle(page);
      const still = await page.evaluate(() => Math.round(window.scrollY));
      check(label, "tab row on screen: a switch does not scroll", Math.abs(still - placed) <= 2, `before=${placed} after=${still}`);
      await context.close();
    }
  }
} finally {
  if (createdDeckIds.length > 0) await pool.query(`delete from decks where id = any($1::uuid[])`, [createdDeckIds]);
  await pool.end();
  await browser.close();
}
console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  ${f}`); process.exitCode = 1; }
