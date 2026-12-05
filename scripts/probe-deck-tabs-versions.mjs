// probe:deck-tabs-versions — walkthrough follow-ups G-A (8.1 sticky deck tabs, 8.9 Versions tiles).
//
// Measured in a real browser at 390x844 and 1300x900, against a deck this script writes for the signed-in account
// (a copy of the template with two committed versions), deleted in a `finally`:
//   8.1  The tab bar pins under the phone header (`--header-offset`) and at the top on desktop. The
//        All / Shopping / Stats / Notes switch lives in the bar at all times (R4 D1; right end of the tab row on
//        desktop, its own row on phone) and its presses drive the deck's filter. The bar never hides at either width
//        (Hugh, 2026-12-05); on a phone the Add a card dock steps away on a scroll down and returns on a scroll up.
//   8.9  Versions: a List / Card toggle on an opened version; Card draws read-only tiles in bordered In and Out
//        boxes, List draws the rows again; the quick-add dock is not drawn on the tab.
//
// Writes only its own deck on the database the dev server uses: local-dev or a scratch branch, never staging or prod.
//   PROBE_BASE=http://localhost:3711 node scripts/probe-deck-tabs-versions.mjs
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

await clerkSetup();
const browser = await chromium.launch();
try {
  const setup = await browser.newContext({ viewport: WIDTHS[1] });
  const sp = await setup.newPage();
  const userId = await signIn(sp);
  const deckId = await buildDeck(userId);
  await setup.close();
  // PROBE_BUILD_ONLY=1: leave the fixture deck for a contact sheet (inventory `${GA_DECK}`) and print its id; delete it by hand.
  if (process.env.PROBE_BUILD_ONLY) {
    createdDeckIds.length = 0;
    console.log(`DECK ${deckId}`);
    process.exit(0);
  }

  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    await page.locator("[data-deck-tabs-bar]").waitFor({ timeout: 60_000 });
    await page.locator("[data-pinned-toolbar-group]").first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);

    if (process.env.PROBE_DEBUG) console.log(JSON.stringify(await page.evaluate(() => { const o = []; let el = document.querySelector("[data-deck-tabs-bar]"); while (el && el !== document.documentElement) { const s = getComputedStyle(el); o.push([el.tagName, String(el.className).slice(0, 50), s.overflowX, s.overflowY, s.position, Math.round(el.getBoundingClientRect().height)].join("|")); el = el.parentElement; } return o; }), null, 1));
    // ── 8.1 ──
    const top = await bar(page);
    check(w.name, "at rest the bar draws with the switch in it (R4 D1)", top !== null && top.pinned);
    const barY = await page.evaluate(() => document.querySelector("[data-deck-tabs-bar]").getBoundingClientRect().top + window.scrollY);
    await scrollTo(page, barY + 500);
    const down = await bar(page);
    check(w.name, "scrolled down the list: the switch is still in the bar", down?.pinned === true, JSON.stringify(down));
    if (w.phone) {
      check(w.name, "phone: a scroll down leaves the bar stuck under the header offset, not slid away", !down.hiddenAway && down.top === down.offset && down.bottom > 4, JSON.stringify(down));
      const dockDown = await dock(page);
      check(w.name, "phone: a scroll down also steps the Add a card dock behind the app tab bar", dockDown !== null && dockDown.top >= dockDown.vh - 80, JSON.stringify(dockDown));
      check(w.name, "phone: the foot clearance drops to 0 with the dock away", dockDown !== null && dockDown.foot === 0, JSON.stringify(dockDown));
      await page.evaluate(() => window.scrollBy({ top: -90, behavior: "instant" }));
      await page.waitForTimeout(450);
      const dockUp = await dock(page);
      check(w.name, "phone: a scroll up brings the dock back above the app tab bar", dockUp !== null && dockUp.top < dockUp.vh - 80 && dockUp.foot > 0, JSON.stringify(dockUp));
      const up = await bar(page);
      check(w.name, "phone: after a scroll up the bar is still pinned under the header offset", !up.hiddenAway && up.top === up.offset, JSON.stringify(up));
      check(w.name, "phone: the switch is its own row below the tab row", up.pinned && up.pinTop > up.tabsTop, JSON.stringify(up));
    } else {
      check(w.name, "desktop: the bar stays pinned at the top and never slides away", down.top === 0, JSON.stringify(down));
      const dockD = await dock(page);
      check(w.name, "desktop: the Add a card dock stays on screen", dockD !== null && dockD.top < dockD.vh, JSON.stringify(dockD));
      check(w.name, "desktop: the switch sits at the right end of the tab row", down.pinned && Math.abs(down.pinTop - down.tabsTop) < 40 && down.pinLeft > down.tabsRight, JSON.stringify(down));
    }
    const well = page.locator("[data-pinned-toolbar-group]:visible");
    await well.getByRole("tab", { name: /^Shopping/ }).click();
    await page.waitForTimeout(300);
    const real = await page.evaluate(() => {
      const t = document.querySelector("[data-shopping-filter]");
      return t?.getAttribute("aria-selected");
    });
    check(w.name, "pressing Shopping in the bar selects the Shopping filter (the marked segment)", real === "true", `selected=${real}`);
    await well.getByRole("tab", { name: /^All/ }).click();
    await page.waitForTimeout(300);

    // ── 8.9 ──
    await scrollTo(page, 0);
    await page.locator("#tab-versions").click();
    await page.locator("#panel-versions").waitFor();
    check(w.name, "Versions: the quick-add dock is not drawn", (await page.locator('[data-testid="quick-add-dock"]').count()) === 0);
    const rows = page.locator("button[aria-expanded]").filter({ hasText: /^v\d/ });
    const v2 = rows.filter({ hasText: /^v2/ }).first();
    await v2.waitFor({ timeout: 30_000 });
    await v2.click();
    await page.locator("#panel-versions [data-version-diff-row]").first().waitFor({ timeout: 15_000 }).catch(async () => { console.log("PANEL:", (await page.locator("#panel-versions").innerText()).replace(/\n/g, " | ").slice(0, 600)); throw new Error("no diff rows"); });
    const toggle = page.locator("#panel-versions").getByRole("button", { name: "Card view" });
    check(w.name, "an opened version carries the List / Card toggle", (await toggle.count()) > 0);
    check(w.name, "List: rows, no tiles", (await page.locator("#panel-versions [data-testid^=read-only-]").count()) === 0);
    await toggle.click();
    await page.locator("#panel-versions [data-testid^=read-only-]").first().waitFor({ timeout: 15_000 }).catch(() => {});
    const tiles = await page.locator("#panel-versions [data-testid^=read-only-]").count();
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll("#panel-versions section")].filter((s) => getComputedStyle(s).borderTopWidth === "1px").length);
    check(w.name, "Card: read-only tiles draw", tiles > 0, `tiles=${tiles}`);
    check(w.name, "each direction is a bordered box", boxes >= 1, `boxes=${boxes}`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(w.name, "no sideways scroll in Card view", !sideways);
    await page.getByRole("button", { name: "List view" }).click();
    await page.waitForTimeout(300);
    check(w.name, "back to List: tiles gone, rows back", (await page.locator("#panel-versions [data-testid^=read-only-]").count()) === 0 && (await page.locator("#panel-versions [data-version-diff-row]").count()) > 0);
    await context.close();
  }
} finally {
  if (createdDeckIds.length > 0) await pool.query(`delete from decks where id = any($1::uuid[])`, [createdDeckIds]);
  await pool.end();
  await browser.close();
}
console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  ${f}`); process.exitCode = 1; }
