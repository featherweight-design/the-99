// probe:quick-add-dock — Hugh's 2026-12-12 reports: on Deck details the Add a card dock sat too low near the end of the
// deck, with its slot above the tab bar empty, and only moved up at the very bottom (#3886); then, once fixed, it slid
// into place at the end of the deck, where it should already be in place.
//
// The claims: scrolling Deck details from the top to the very bottom, whenever any part of the dock shows above the app
// tab bar it sits in its drawn place, stuck above the tab bar or in its own slot in the page, and never over the tab
// bar. On a phone the dock may still step away on scroll down (shell motion H4), but only by hiding wholly behind the
// tab bar. And frame by frame, scrolling slowly into the end of the deck, back up out of it and down again: on no frame
// where the dock's slot shows is the dock anywhere between its stepped-away place and that drawn place, so nothing
// slides there.
//
// Measured at 390x844 and 1300x900, in 60px steps of real downward travel, against a deck this script writes for the
// signed-in account (a copy of the template, no versions), deleted in a `finally`. Each step waits for the dock's own
// transitions to finish before it measures.
// Writes only its own deck on the database the dev server uses: local-dev or a scratch branch, never staging or prod.
//   PROBE_BASE=http://localhost:3711 node scripts/probe-quick-add-dock.mjs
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
const STEP_PX = 60;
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
    [userId, "Probe · quick-add dock", t.commander_oracle_id, t.partner_oracle_id],
  );
  const deckId = rows[0].id;
  createdDeckIds.push(deckId);
  await pool.query(
    `insert into deck_cards (deck_id, oracle_id, quantity, auto) select $1, oracle_id, quantity, false from deck_cards where deck_id = $2`,
    [deckId, TEMPLATE],
  );
  return deckId;
}

/** The dock's box, its slide (the `translate` y in px; Tailwind 4 sets `translate`, and a `%` is of the dock's own
 *  height), the top of the app tab bar (the viewport's foot where there is none), and whether its sticky has let go. */
const measure = (page) =>
  page.evaluate(async () => {
    const d = document.querySelector('[data-testid="quick-add-dock"]');
    if (!d) return null;
    await Promise.all(d.getAnimations().map((a) => a.finished.catch(() => null)));
    const r = d.getBoundingClientRect();
    const raw = getComputedStyle(d).translate.split(" ")[1] ?? "0";
    const slide = raw.endsWith("%") ? (parseFloat(raw) / 100) * r.height : parseFloat(raw) || 0;
    const vh = window.innerHeight;
    const bars = [...document.querySelectorAll("[data-shell-nav]")]
      .map((n) => n.getBoundingClientRect())
      .filter((b) => b.height > 0 && b.top > vh / 2);
    const navTop = bars.length ? Math.min(...bars.map((b) => b.top)) : vh;
    const stuckBottom = vh - (parseFloat(getComputedStyle(d).bottom) || 0);
    const box = d.parentElement.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(d.parentElement).paddingBottom) || 0);
    return {
      y: Math.round(window.scrollY), top: Math.round(r.top), bottom: Math.round(r.bottom), slide: Math.round(slide),
      navTop: Math.round(navTop), released: box < stuckBottom - 0.5, slotBottom: Math.round(box),
      atFoot: Math.round(window.scrollY + vh) >= document.documentElement.scrollHeight - 2,
    };
  });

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
    await page.waitForTimeout(800);

    const room = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    check(w.name, "fixture deck is tall enough to scroll past the dock's release", room > 1200, `scrollable ${room}px`);

    // Top to bottom, in real downward steps, measuring at every offset.
    const out = [];
    let away = 0;
    let releasedSteps = 0;
    for (let guard = 0; guard < 400; guard++) {
      const m = await measure(page);
      if (!m) { out.push({ step: guard, missing: true }); break; }
      if (m.released) releasedSteps++;
      const hidden = m.top >= m.navTop - 1;
      if (m.slide > 0 && hidden) away++;
      // In place: stuck (no slide, above the tab bar), or drawn in its own slot in the page (the end of the deck).
      else if (!(m.slide === 0 && m.bottom <= m.navTop + 1) && Math.abs(m.bottom - m.slotBottom) > 1) out.push(m);
      if (m.atFoot) break;
      await page.evaluate((px) => window.scrollBy({ top: px, behavior: "instant" }), STEP_PX);
      await page.waitForTimeout(40);
    }
    const foot = await measure(page);
    check(w.name, "the walk reached the page foot", foot !== null && foot.atFoot, JSON.stringify(foot));
    check(w.name, "the walk crossed the stretch where the dock's sticky lets go", releasedSteps > 1, `${releasedSteps} steps`);
    check(
      w.name,
      "at every offset the dock is in its slot above the tab bar, or wholly behind it",
      out.length === 0,
      out.length ? `${out.length} off: ${JSON.stringify(out.slice(0, 3))}` : `${away} steps away behind the tab bar`,
    );
    if (w.phone) check(w.name, "mid-page scroll down still steps the dock away (H4)", away > 0, `${away} steps`);
    else check(w.name, "desktop dock never steps away", away === 0, `${away} steps`);
    check(w.name, "at the foot the dock is in its slot", foot !== null && foot.slide === 0 && foot.bottom <= foot.navTop + 1, JSON.stringify(foot));

    // Frame by frame (rAF), 4px a frame: down into the end of the deck from 900px above the foot, up 400px, down again.
    const frames = await page.evaluate(async () => {
      const d = document.querySelector('[data-testid="quick-add-dock"]');
      const foot = () => document.documentElement.scrollHeight - window.innerHeight;
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const sample = () => {
        const r = d.getBoundingClientRect();
        const vh = window.innerHeight;
        const bars = [...document.querySelectorAll("[data-shell-nav]")]
          .map((n) => n.getBoundingClientRect())
          .filter((b) => b.height > 0 && b.top > vh / 2);
        const navTop = bars.length ? Math.min(...bars.map((b) => b.top)) : vh;
        const stuck = vh - (parseFloat(getComputedStyle(d).bottom) || 0);
        const slot = d.parentElement.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(d.parentElement).paddingBottom) || 0);
        const h = d.offsetHeight;
        return {
          y: Math.round(window.scrollY), bottom: +r.bottom.toFixed(1), slot: +slot.toFixed(1), stuck, h, navTop,
          moving: d.getAnimations().length > 0,
        };
      };
      const out = [];
      const walk = async (target) => {
        for (let guard = 0; guard < 2000; guard++) {
          await frame();
          out.push(sample());
          const left = target - window.scrollY;
          if (Math.abs(left) < 0.5) return;
          const before = window.scrollY;
          window.scrollBy({ top: Math.sign(left) * Math.min(4, Math.abs(left)), behavior: "instant" });
          if (window.scrollY === before) return;
        }
      };
      window.scrollTo({ top: foot() - 900, behavior: "instant" });
      for (let i = 0; i < 30; i++) await frame();
      await walk(foot());
      await walk(foot() - 400);
      await walk(foot());
      for (let i = 0; i < 20; i++) { await frame(); out.push(sample()); }
      return out;
    });
    // The slot shows once its top is above the tab bar. Then the dock's bottom is at its stuck place or at its slot's.
    const inView = frames.filter((f) => f.slot - f.h < f.navTop - 0.5);
    const between = inView.filter(
      (f) => Math.abs(f.bottom - Math.min(f.slot, f.stuck)) > 1 && Math.abs(f.bottom - f.slot) > 1,
    );
    check(w.name, "the frame walk saw the dock's slot in view", inView.length > 40, `${inView.length} of ${frames.length} frames`);
    check(
      w.name,
      "on no frame with its slot in view is the dock between its stepped-away place and its drawn place",
      between.length === 0,
      between.length ? `${between.length} frames: ${JSON.stringify(between.slice(0, 3))}` : `${inView.length} frames in view`,
    );
    check(
      w.name,
      "no transition runs on the dock while its slot is in view",
      inView.every((f) => !f.moving),
      `${inView.filter((f) => f.moving).length} frames moving`,
    );

    // Phone: focus entering the dock while it is stepped away and drawn in its slot brings it to its stuck place with no
    // transition (a focused control must never sit off screen, and nothing slides at the end of the deck).
    if (w.phone) {
      const focus = await page.evaluate(async () => {
        const d = document.querySelector('[data-testid="quick-add-dock"]');
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        const foot = () => document.documentElement.scrollHeight - window.innerHeight;
        const slot = () => d.parentElement.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(d.parentElement).paddingBottom) || 0);
        const stuck = () => window.innerHeight - (parseFloat(getComputedStyle(d).bottom) || 0);
        window.scrollTo({ top: foot() - 900, behavior: "instant" });
        for (let i = 0; i < 30; i++) await frame();
        // Down 4px a frame until the stepped-away dock is drawn in its slot, the slot in view and the sticky not let go.
        let pinned = false;
        for (let i = 0; i < 400 && !pinned; i++) {
          window.scrollBy({ top: 4, behavior: "instant" });
          await frame();
          pinned = /px$/.test(d.style.translate) && slot() - d.offsetHeight < stuck() && slot() > stuck() + 1;
        }
        if (!pinned) return { pinned };
        d.querySelector("input").focus({ preventScroll: true });
        const out = [];
        for (let i = 0; i < 30; i++) {
          await frame();
          out.push({ bottom: +d.getBoundingClientRect().bottom.toFixed(1), slot: +slot().toFixed(1), stuck: stuck(), moving: d.getAnimations().length > 0 });
        }
        return { pinned, out };
      });
      check(w.name, "the focus walk reached a dock drawn in its slot before the sticky lets go", focus.pinned, JSON.stringify(focus.out?.[0] ?? null));
      const after = focus.out ?? [];
      check(
        w.name,
        "focus entering the dock there brings it to its stuck place with no transition",
        after.length > 0 && after.every((f) => !f.moving) && after.slice(1).every((f) => Math.abs(f.bottom - f.stuck) <= 1),
        `${after.filter((f) => f.moving).length} frames moving; last ${JSON.stringify(after.at(-1) ?? null)}`,
      );
    }
    await context.close();
  }
} finally {
  for (const id of createdDeckIds) await pool.query(`delete from decks where id = $1`, [id]).catch((e) => console.error("cleanup failed", id, e.message));
  await pool.end();
  await browser.close();
}
console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  FAIL ${f}`); process.exit(1); }
