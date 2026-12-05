// probe:deck-dock-foot — #3739: the phone's Add a card dock at the very foot of the deck page.
//
// Measured at 390x844 (and 1300x900 for the desktop contrast), against a deck this script writes for the signed-in account
// (a copy of the template, no versions), deleted in a `finally`:
//   - a scroll down mid-page still steps the dock behind the app tab bar, and a first scroll up brings it back;
//   - scrolled to the very bottom the dock sits in its own slot, above the Fan Content notice: it overlaps no part of
//     the notice, and the notice is whole on screen. (The dead band was the dock's own emptied slot, so a dock in its slot
//     leaves none; no check measures list content directly.)
// Writes only its own deck on the database the dev server uses: local-dev or a scratch branch, never staging or prod.
//   PROBE_BASE=http://localhost:3711 node scripts/probe-deck-dock-foot.mjs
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

/** A copy of the template deck for the account, no versions. Refuses production and staging. */
async function buildDeck(userId) {
  const branch = (await pool.query(`select current_setting('neon.branch_id', true) as branch`)).rows[0]?.branch;
  if (!branch || branch === PRODUCTION_BRANCH || branch === STAGING_BRANCH) {
    throw new Error(`refusing to write a fixture deck: DATABASE_URL names ${branch ?? "an unknown branch"}. Use local-dev or a scratch branch.`);
  }
  const t = (await pool.query(`select commander_oracle_id, partner_oracle_id from decks where id = $1`, [TEMPLATE])).rows[0];
  if (!t) throw new Error(`No template deck ${TEMPLATE}.`);
  const { rows } = await pool.query(
    `insert into decks (user_id, name, commander_oracle_id, partner_oracle_id, filled) values ($1, $2, $3, $4, true) returning id`,
    [userId, "Probe · dock foot", t.commander_oracle_id, t.partner_oracle_id],
  );
  const deckId = rows[0].id;
  createdDeckIds.push(deckId);
  await pool.query(
    `insert into deck_cards (deck_id, oracle_id, quantity, auto) select $1, oracle_id, quantity, false from deck_cards where deck_id = $2`,
    [deckId, TEMPLATE],
  );
  return deckId;
}

const measure = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('[data-testid="quick-add-dock"]');
    const n = document.querySelector("[data-fan-content-notice]");
    if (!d || !n) return null;
    const dr = d.getBoundingClientRect();
    const nr = n.getBoundingClientRect();
    // Tailwind 4's translate-y-* sets the `translate` property, not `transform`: read the y offset from it.
    const ty = parseFloat(getComputedStyle(d).translate.split(" ")[1] ?? "0") || 0;
    return {
      dockTop: Math.round(dr.top), dockBottom: Math.round(dr.bottom), noticeTop: Math.round(nr.top), noticeBottom: Math.round(nr.bottom),
      slide: Math.round(ty), vh: window.innerHeight,
      atFoot: Math.round(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2,
    };
  });
const scrollTo = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y); await page.waitForTimeout(500); };
const scrollSteps = async (page, to) => {
  // Real wheel-like travel: several small downward steps, so the hook sees a direction, then lands on `to`.
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => window.scrollBy({ top: 120, behavior: "instant" }));
    await page.waitForTimeout(60);
  }
  await scrollTo(page, to);
};

await clerkSetup();
const browser = await chromium.launch();
try {
  const setup = await browser.newContext({ viewport: WIDTHS[1] });
  const userId = await signIn(await setup.newPage());
  const deckId = await buildDeck(userId);
  await setup.close();

  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-testid="quick-add-dock"]').waitFor({ timeout: 60_000 });
    await page.locator("[data-fan-content-notice]").waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);

    if (w.phone) {
      // The mid-page step needs room below it: a short fixture would put y=900 at the foot and blame the hook.
      const room = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      check(w.name, "fixture deck is tall enough for a mid-page scroll", room > 900 + 120, `scrollable ${room}px`);
      await scrollSteps(page, 900);
      const mid = await measure(page);
      check(w.name, "mid-page scroll down still steps the dock away", mid !== null && mid.slide > 0, JSON.stringify(mid));
      await page.evaluate(() => window.scrollBy({ top: -90, behavior: "instant" }));
      await page.waitForTimeout(500);
      const back = await measure(page);
      check(w.name, "first scroll up brings the dock back", back !== null && back.slide === 0, JSON.stringify(back));
      await scrollSteps(page, 900);
    }
    // To the very bottom, by real downward travel and then the end of the page.
    await scrollSteps(page, 1e6);
    await page.waitForTimeout(500);
    const foot = await measure(page);
    check(w.name, "scrolled to the very bottom (the page foot is reached)", foot !== null && foot.atFoot, JSON.stringify(foot));
    check(w.name, "at the foot the dock is in its own slot (not slid down)", foot !== null && foot.slide === 0, JSON.stringify(foot));
    check(w.name, "at the foot the dock covers no part of the Fan Content notice", foot !== null && foot.dockBottom <= foot.noticeTop + 1, JSON.stringify(foot));
    check(w.name, "at the foot the notice is whole on screen", foot !== null && foot.noticeBottom <= foot.vh + 1, JSON.stringify(foot));
    await context.close();
  }
} finally {
  for (const id of createdDeckIds) await pool.query(`delete from decks where id = $1`, [id]).catch((e) => console.error("cleanup failed", id, e.message));
  await pool.end();
  await browser.close();
}
console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  FAIL ${f}`); process.exit(1); }
