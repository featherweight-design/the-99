// probe:tour — the first-run tour (discovery R3·1b), run through in a real browser at 390x844 and 1300x900, and its
// step 1 at 375x667 (discovery r4, PR A: `stepOneOnPhone` holds the acceptance numbers from `step-geometry.md`).
// Discovery r5 adds step 1 from md at 1300x900, 1280x800 and 768x1024 (`stepOneOnDesktop`): the setup group above it,
// the cutout scrolled to 14 under the top, and the page foot padded for the run alone. PROBE_ONLY=step-one-desktop runs
// those legs alone.
//
// It proves what jsdom cannot: every step's cutout sits on its real control (the ring's box is the control's box plus
// its room), nothing under the scrim takes a press (the app is inert, so a click on a locked slot opens no note), the
// tour is spent once as step 1 appears (`tour_seen_at` written, and a reload shows nothing), a theme selected at step 5
// survives a skip, and step 6 stands centred with no cutout when Home draws no About line (R3 gap 6).
//
// NO FLASH BETWEEN STEPS (Hugh's walkthrough, 2026-11-29): every Next samples the card's own opacity and visibility
// each frame for 300ms. Only the content inside the card crossfades; the card stays opaque, so the page under the
// scrim never shows through it. The old code faded the whole card from 0, and this check fails on it.
//
// FIXTURE. The dedicated empty account on Clerk's development instance (`onboard-probe+clerk_test@the99.app`), which
// first-run Home is drawn for. Each width resets the account's
// `tour_seen_at` to null and writes nothing else of the account's but its About seen-state, which it captures first and
// restores after. It refuses staging and production by `neon.branch_id`, and refuses an account that holds cards or
// decks (`assertDisposableAccount`), whose first run it would not see.
//
// PROBE_SHOTS=<dir> also photographs every step at each width, and step 6's fallback: the tour's contact sheet, since
// the shared one signs in as an account with data, which never sees a first run.
//
// THE TOUR TAKEN AGAIN (R3·2, plan decision 6), at both widths:
//   - a first-run account whose tour is spent: `Take the tour →` at About's head lands on `/?tour=1`, which runs the
//     first-run tour itself, strips the parameter and moves no stamp;
//   - a dashboard account with cards (`E2E_AUDIT_USER_EMAIL`, the nav unlocked), through the account menu's row: step 1
//     lights the Collection slot with no precon line, Commanders and Decks are lit where the shell draws them, the
//     replay's bodies show (the lock sentence dropped), step 6 lights the banner or nothing, and a second replay moves no stamp. The only write to
//     that account is the tour's own spend, which writes `tour_seen_at` only while it is null;
//   - a decks-only account (the dedicated account above, given one empty deck for the leg and deleted after, so its nav
//     is locked on a dashboard Home): the Commanders body keeps its lock sentence;
//
//   PROBE_BASE=http://localhost:3311 pnpm probe:tour
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertDisposableAccount, ONBOARD_PROBE_EMAIL } from "./lib/probe-account.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";

const { DATABASE_URL, E2E_AUDIT_USER_EMAIL: DASHBOARD_EMAIL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY", "E2E_AUDIT_USER_EMAIL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const sql = neon(DATABASE_URL);
const SHOTS = process.env.PROBE_SHOTS;
const shot = async (page, vp, name) => SHOTS && page.screenshot({ path: `${SHOTS}/tour-${name}-${vp.width < 768 ? "phone" : "desktop"}.png` });
const REFUSED = new Set(["br-polished-pond-a6e63y0b", "br-noisy-violet-a6vw4ess"]);

/**
 * A context at the leg's width with Next's dev overlay hidden. In `pnpm dev` its portal (`nextjs-portal`, the issues
 * badge in a corner) sits over the page and takes presses meant for the app: the replays' press on the account button
 * landed on it. It is development chrome, never part of what this probe measures.
 */
async function probeContext(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  await context.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    }),
  );
  return context;
}

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page, email = ONBOARD_PROBE_EMAIL) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 90_000 });
  const result = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return { error: `sign-in status: ${attempt.status}` };
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return { userId: window.Clerk.user?.id };
    } catch (error) {
      return { error: error?.errors?.[0]?.longMessage ?? String(error) };
    }
  }, email);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

const seenAt = async (userId) => (await sql`select tour_seen_at from user_prefs where user_id = ${userId}`)[0]?.tour_seen_at ?? null;
/** The stamp once it has committed: the tour spends itself without waiting on the write, so step 1 can show first. */
async function committedSeenAt(userId, ms = 10_000) {
  for (const end = Date.now() + ms; ; ) {
    const at = await seenAt(userId);
    if (at || Date.now() > end) return at;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Step 1's ways rows on the phone, in order: Precons I own, Scan your cards, Import a deck, Add cards by hand. */
const WAYS_ROWS = '[data-ways-group="step1"] [data-ways-rows] > *';

/**
 * Each step's real control at this width, and the room its cutout keeps around it. Below md step 1 lights a box with
 * the controls column's x and width, from Upload a CSV's top to the foot of the ways group's first row, Precons I own
 * (discovery r4, call 1): read off those controls themselves, never off the box the app registers. The header's
 * account button is its 38px square inside a 3px pad (1px past the button).
 */
const controls = (phone) => ({
  collection: phone
    ? { sel: "[data-step1-controls]", top: "[data-step1-upload]", foot: WAYS_ROWS, pad: 8 }
    : { sel: "[data-step1-card]", pad: 8 },
  // The slots by their own label, not by the target they register, so a target on the wrong slot fails here.
  commanders: { sel: '[data-locked-slot="Commanders"]', pad: 5 },
  decks: { sel: '[data-locked-slot="Decks"]', pad: 5 },
  buying: { sel: '[data-locked-slot="Decks"]', pad: 5 },
  // The account button has one target, a box over the button (`TargetBox`).
  look: { sel: '[data-target="tour:account"]', pad: phone ? 1 : 4 },
  whatsNew: { sel: "[data-arrivals-banner] section", pad: 8 },
});

/** The ring's box against the first drawn match of the step's control, padded by its room. */
async function ringOnControl(page, key, phone) {
  const { sel, top, foot, pad } = controls(phone)[key];
  // The ring glides for 240ms; read it settled.
  await page.waitForTimeout(400);
  return page.evaluate(
    ({ sel, top, foot, pad }) => {
      const ring = document.querySelector("[data-tour-ring]")?.getBoundingClientRect();
      const drawn = (s) => [...document.querySelectorAll(s)].find((e) => e.checkVisibility() && !e.closest("[data-tour]"));
      const el = drawn(sel);
      if (!ring || !el) return { ok: false, why: ring ? "no control drawn" : "no ring" };
      let r = el.getBoundingClientRect();
      // A box cut from the control's column: its top from one control, its foot from another.
      if (top || foot) {
        const t = top ? drawn(top)?.getBoundingClientRect().top : r.top;
        const b = foot ? drawn(foot)?.getBoundingClientRect().bottom : r.bottom;
        if (t === undefined || b === undefined) return { ok: false, why: "no top or foot control drawn" };
        r = { x: r.x, y: t, width: r.width, height: b - t };
      }
      const off = Math.max(Math.abs(ring.x - (r.x - pad)), Math.abs(ring.y - (r.y - pad)), Math.abs(ring.width - (r.width + pad * 2)), Math.abs(ring.height - (r.height + pad * 2)));
      return { ok: off <= 2, why: `off by ${off.toFixed(1)}px` };
    },
    { sel, top, foot, pad },
  );
}

/**
 * Step 1 below md on a bare first run (discovery r4, README › Acceptance, `step-geometry.md`): Upload a CSV and Precons
 * I own inside the cutout and the three rows after Precons outside it, the cutout's foot 12 or more above the card's
 * top (the ring's 6px halo, twice), the card docked 14 above the screen's foot over the tab bar, and the cutout 14
 * under the screen's top, the page scrolled so the lit box sits at 22.
 */
async function stepOneOnPhone(page, label) {
  const m = await page.evaluate((rows) => {
    const ring = document.querySelector("[data-tour-ring]")?.getBoundingClientRect();
    const card = document.querySelector("[data-tour-card]")?.getBoundingClientRect();
    const drawn = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility() && !e.closest("[data-tour]"));
    const upload = drawn("[data-step1-upload]")[0]?.getBoundingClientRect();
    const ways = drawn(rows).map((e) => ({ name: e.textContent.replace("›", "").trim(), r: e.getBoundingClientRect() }));
    if (!ring || !card || !upload || ways.length < 4) return null;
    const inside = (r) => r.top >= ring.top - 0.5 && r.bottom <= ring.bottom + 0.5 && r.left >= ring.left - 0.5 && r.right <= ring.right + 0.5;
    // Outside the lit box, the ring less its 8 of room: Scan's top is Precons I own's foot, inside that room.
    const outside = (r) => r.top >= ring.bottom - 8 - 0.5 || r.bottom <= ring.top + 8 + 0.5;
    const box = (r) => `${r.x.toFixed(0)}, ${r.y.toFixed(0)}, ${r.width.toFixed(0)} × ${r.height.toFixed(0)}`;
    return {
      cutout: box(ring),
      ringTop: ring.top,
      ringFoot: ring.bottom,
      cardTop: card.top,
      cardFoot: card.bottom,
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      lit: [{ name: "Upload a CSV", ok: inside(upload) }, ...ways.slice(0, 1).map((w) => ({ name: w.name, ok: inside(w.r) }))],
      unlit: ways.slice(1).map((w) => ({ name: w.name, ok: outside(w.r) })),
    };
  }, WAYS_ROWS);
  if (!report(`${label}: step 1 draws its cutout, card, upload and four ways rows`, m !== null)) return;
  const at = `cutout ${m.cutout}, card ${m.cardTop.toFixed(1)} to ${m.cardFoot.toFixed(1)}, scrollY ${m.scrollY}`;
  for (const { name, ok } of m.lit) report(`${label}: step 1 lights ${name}`, ok, at);
  for (const { name, ok } of m.unlit) report(`${label}: step 1 leaves ${name} under the scrim`, ok, at);
  report(`${label}: step 1's cutout foot keeps 12 or more above the card`, m.ringFoot + 12 <= m.cardTop, `${(m.cardTop - m.ringFoot).toFixed(1)} clear, ${at}`);
  report(`${label}: step 1's card docks 14 above the screen's foot`, Math.abs(m.innerHeight - 14 - m.cardFoot) <= 1, `foot ${m.cardFoot.toFixed(1)} of ${m.innerHeight}`);
  report(`${label}: step 1's cutout sits 14 under the screen's top`, Math.abs(m.ringTop - 14) <= 1, `top ${m.ringTop.toFixed(1)}`);
}

/**
 * Step 1 alone at a width the full walk does not take (375x667, the short phone): the tour opens on the first-run
 * Home, step 1 is measured and photographed, widened to 1300 and narrowed back (the lit box's md crossing), and Esc
 * ends it. It writes the account's `tour_seen_at`, reset to null first, as the walk does, and marks every About entry
 * seen so no sheet covers Home, restoring the About state after.
 */
async function stepOne(browser, vp) {
  console.log(`\n${vp.label}`);
  const context = await probeContext(browser, vp);
  try {
    const page = await context.newPage();
    const userId = await signIn(page);
    await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:tour" });
    const about = await captureAboutSeen(userId, sql);
    try {
      // No About sheet over Home, so the tour opens on its own; restored in the `finally`.
      await clearAboutSheet(page, userId);
      await sql`update user_prefs set tour_seen_at = null where user_id = ${userId}`;
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      const card = page.locator("[data-tour-card]");
      if (!report(`${vp.label}: the tour opens on a first-run Home`, await card.waitFor({ timeout: 15_000 }).then(() => true, () => false))) return;
      const at = await ringOnControl(page, "collection", true);
      await shot(page, vp, `collection-${vp.width}x${vp.height}`);
      report(`${vp.label}: step collection: the cutout sits on its control`, at.ok, at.why);
      await stepOneOnPhone(page, vp.label);
      // Across md and back with step 1 up: the lit box hands the target to the whole card at desktop, and takes it
      // back on the phone, measured afresh.
      await page.setViewportSize({ width: 1300, height: 900 });
      await page.waitForTimeout(600);
      const wide = await ringOnControl(page, "collection", false);
      report(`${vp.label}: widened to 1300 with step 1 up, the cutout moves to the whole card`, wide.ok, wide.why);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(600);
      await stepOneOnPhone(page, `${vp.label}, back from 1300`);
      await page.keyboard.press("Escape");
    } finally {
      await restoreAboutSeen(about, sql);
    }
  } finally {
    await context.close();
  }
}

/**
 * Step 1 from md on a bare first run (discovery r5, `step-geometry.md`): the setup group (signature, store, news) sits
 * above step 1 and Friends under step 3, so the tour scrolls step 1's card to the top, its cutout 14 under the screen's
 * top with Upload a CSV inside it, and the tour card clear below the cutout and above the screen's foot. The run pads
 * the page foot by a viewport so a short page can scroll that far, and the pad goes when the tour ends. Prints the
 * group's geometry, for the numbers the handoff pins.
 */
async function stepOneOnDesktop(page, label) {
  const m = await page.evaluate(() => {
    const box = (s) => document.querySelector(s)?.getBoundingClientRect() ?? null;
    const ring = box("[data-tour-ring]");
    const card = box("[data-tour-card]");
    const upload = [...document.querySelectorAll("[data-step1-upload]")].find((e) => e.checkVisibility() && !e.closest("[data-tour]"))?.getBoundingClientRect();
    const group = document.querySelector("[data-setup-group]");
    const step1 = document.querySelector("[data-step1-card]");
    const step3 = document.querySelector("#first-run-step-3-title");
    const friends = document.querySelector("[data-friends-row]");
    const follows = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const rows = group ? ["[data-signature-row]", "[data-first-run-store]", "[data-first-run-news]"].map((s) => group.querySelector(s)) : [];
    const shown = rows.filter(Boolean);
    const cols = shown.map((e) => Math.round(e.getBoundingClientRect().width));
    const kicker = group?.querySelector("p")?.getBoundingClientRect();
    const frame = shown[0]?.parentElement.getBoundingClientRect();
    return {
      ring: ring && { top: ring.top, bottom: ring.bottom, x: ring.x, w: ring.width, h: ring.height },
      card: card && { top: card.top, bottom: card.bottom, x: card.x },
      upload: upload && { top: upload.top, bottom: upload.bottom, left: upload.left, right: upload.right },
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      pad: document.body.style.paddingBottom,
      order: shown.length >= 2 && shown.every((e, i) => i === 0 || follows(shown[i - 1], e)) && follows(group, step1),
      friendsAfterStep3: !friends || follows(step3, friends),
      rows: shown.length,
      cols,
      geometry: kicker && frame ? `kicker ${Math.round(kicker.top + window.scrollY)}, group ${Math.round(frame.top + window.scrollY)} to ${Math.round(frame.bottom + window.scrollY)}, columns ${cols.join("/")}, step 1 ${Math.round(step1.getBoundingClientRect().top + window.scrollY)}` : "(no group)",
    };
  });
  if (!report(`${label}: step 1 draws its cutout, card and upload`, !!(m.ring && m.card && m.upload))) return;
  const at = `cutout ${m.ring.x.toFixed(0)}, ${m.ring.top.toFixed(0)}, ${m.ring.w.toFixed(0)} x ${m.ring.h.toFixed(0)}, card ${m.card.top.toFixed(0)} to ${m.card.bottom.toFixed(0)} at x ${m.card.x.toFixed(0)}, scrollY ${m.scrollY}`;
  console.log(`  ${label}: ${m.geometry}; ${at}`);
  report(`${label}: the setup group's rows come before step 1, in order`, m.order, `${m.rows} rows`);
  report(`${label}: Friends stays under step 3`, m.friendsAfterStep3);
  report(`${label}: step 1's cutout sits 14 under the screen's top`, Math.abs(m.ring.top - 14) <= 1, at);
  const inside = m.upload.top >= m.ring.top - 0.5 && m.upload.bottom <= m.ring.bottom + 0.5 && m.upload.left >= m.ring.x - 0.5 && m.upload.right <= m.ring.x + m.ring.w + 0.5;
  report(`${label}: Upload a CSV sits inside the cutout`, inside, at);
  report(`${label}: the tour card clears the cutout`, m.card.top >= m.ring.bottom - 0.5, at);
  report(`${label}: the tour card stays 14 or more above the screen's foot`, m.card.bottom <= m.innerHeight - 14 + 0.5, `foot ${m.card.bottom.toFixed(1)} of ${m.innerHeight}`);
  report(`${label}: the run pads the page foot by a viewport`, m.pad === `${m.innerHeight}px`, `padding-bottom ${m.pad || "(none)"}`);
}

/**
 * Step 1 from md at each desktop width (discovery r5): opens the tour on the first-run Home, measures step 1, then
 * ends it with Esc and checks the foot pad went with it. Writes only `tour_seen_at` (reset to null first) and the About
 * seen-state, restored after, as the walk does.
 */
async function stepOneDesktop(browser, vp) {
  console.log(`\n${vp.label}`);
  const context = await probeContext(browser, vp);
  try {
    const page = await context.newPage();
    const userId = await signIn(page);
    await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:tour" });
    const about = await captureAboutSeen(userId, sql);
    try {
      await clearAboutSheet(page, userId);
      await sql`update user_prefs set tour_seen_at = null where user_id = ${userId}`;
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      const card = page.locator("[data-tour-card]");
      if (!report(`${vp.label}: the tour opens on a first-run Home`, await card.waitFor({ timeout: 15_000 }).then(() => true, () => false))) return;
      await page.waitForTimeout(400);
      await shot(page, vp, `collection-${vp.width}x${vp.height}`);
      await stepOneOnDesktop(page, vp.label);
      await page.keyboard.press("Escape");
      await card.waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
      const pad = await page.evaluate(() => document.body.style.paddingBottom);
      report(`${vp.label}: the foot pad goes when the tour ends`, pad === "", `padding-bottom ${pad || "(none)"}`);
    } finally {
      await restoreAboutSeen(about, sql);
    }
  } finally {
    await context.close();
  }
}

/**
 * Presses Next and reports the lowest opacity the card itself drew over the 300ms after the press landed, and whether
 * it was ever hidden. Sampled every frame from before the press, and the window opens on the press's own `click`
 * event, so neither a slow actionability wait nor a fade between samples can hide the flash. A window with no sample
 * after the press fails rather than passing empty.
 */
async function nextWithoutFlash(page, card, label) {
  await page.evaluate(() => {
    const w = window;
    w.__tourFlash = { min: 1, hidden: false, done: false, samples: 0, t0: null };
    document.addEventListener("click", () => { w.__tourFlash.t0 = performance.now(); }, { capture: true, once: true });
    const tick = () => {
      const f = w.__tourFlash;
      const el = document.querySelector("[data-tour-card]");
      if (el && f.t0 !== null) {
        const cs = getComputedStyle(el);
        f.min = Math.min(f.min, Number(cs.opacity));
        if (cs.visibility === "hidden") f.hidden = true;
        f.samples += 1;
      }
      if (f.t0 === null || performance.now() - f.t0 < 300) requestAnimationFrame(tick);
      else f.done = true;
    };
    requestAnimationFrame(tick);
  });
  const from = await card.getAttribute("data-tour-card");
  await card.getByRole("button", { name: "Next", exact: true }).click();
  await page.waitForFunction(() => window.__tourFlash.done, null, { timeout: 5_000 });
  const { min, hidden, samples } = await page.evaluate(() => window.__tourFlash);
  const to = await card.getAttribute("data-tour-card");
  report(
    `${label}: the card stays opaque through Next (only its content changes)`,
    samples > 0 && min === 1 && !hidden && to !== from,
    `lowest opacity ${min}${hidden ? ", hidden" : ""}, ${samples} frames after the press, ${from} to ${to}`,
  );
}

async function walk(browser, vp) {
  console.log(`\n${vp.label}`);
  const context = await probeContext(browser, vp);
  const page = await context.newPage();
  const userId = await signIn(page);
  await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:tour" });
  const [{ cards }] = await sql`select count(*)::int as cards from collection_items where user_id = ${userId}`;
  if (cards > 0) throw new Error(`probe:tour: ${ONBOARD_PROBE_EMAIL} holds ${cards} cards, so Home is not its first run`);
  const about = await captureAboutSeen(userId, sql);
  try {
    // About's line stays on Home for step 6.
    // A brand-new account's About state, so Home draws About's first-run line for step 6. Restored in the `finally`.
    await sql`update user_prefs set tour_seen_at = null, about_version_seen = 0, about_seen_ids = '{}' where user_id = ${userId}`;
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const card = page.locator("[data-tour-card]");
    report("the tour opens on a first-run Home", await card.waitFor({ timeout: 15_000 }).then(() => true, () => false));
    const first = await committedSeenAt(userId);
    report("tour_seen_at is written as step 1 appears", first !== null);
    // The card is hidden until measured; focus must still land on Next once it shows, so Enter advances at once.
    await page.waitForTimeout(300);
    report("Next holds focus as step 1 appears", await page.evaluate(() => document.activeElement?.closest("[data-tour-card]") !== null && document.activeElement?.textContent === "Next"));
    report("the app is inert under the scrim", await page.evaluate(() => document.querySelector("main")?.closest("[inert]") !== null));

    for (const key of ["collection", "commanders", "decks", "buying", "look", "whatsNew"]) {
      // An account holding a live welcome lot has a Credits stop between Buying and Your look (`probe:tour-credits` proves it).
    if (key === "look" && (await page.locator('[data-tour-card="credits"]').count()) > 0) await nextWithoutFlash(page, card, "credits");
    await page.waitForFunction((k) => document.querySelector(`[data-tour-card="${k}"]`), key, { timeout: 5_000 });
      const at = await ringOnControl(page, key, vp.width < 768);
      await shot(page, vp, key);
      if (key === "collection" && vp.width < 768) await stepOneOnPhone(page, `step 1 at ${vp.width}`);
      report(`step ${key}: the cutout sits on its control`, at.ok, at.why);
      if (key === "commanders") {
        // A press where the locked slot is: the scrim and the inert app take nothing, so no note opens.
        const slot = page.locator('[data-locked-slot="Commanders"]').filter({ visible: true }).first();
        const box = await slot.boundingBox();
        if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        report("a press under the scrim does nothing", (await page.locator('[data-lock-note="open"]').count()) === 0 && (await card.count()) === 1);
      }
      if (key === "look") {
        const pick = card.getByRole("radio", { name: /^Canopy/ });
        await pick.click();
        report("step 5 applies a theme at once", (await page.evaluate(() => document.documentElement.dataset.theme)) === "ixalan");
        // The tallest step on a short screen (a phone on its side): the card stays on screen and scrolls inside.
        await page.setViewportSize({ width: vp.width, height: 375 });
        await page.waitForTimeout(300);
        const fits = await page.evaluate(() => {
          const el = document.querySelector("[data-tour-card]");
          const r = el?.getBoundingClientRect();
          return !!r && r.top >= 0 && r.bottom <= window.innerHeight && (el.scrollHeight <= el.clientHeight || getComputedStyle(el).overflowY === "auto");
        });
        report("on a 375-tall screen the card stays on screen and scrolls inside", fits);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(300);
      }
      if (key !== "whatsNew") await nextWithoutFlash(page, card, `step ${key}`);
    }
    // Skip from step 6; the theme chosen at step 5 stays.
    await card.getByRole("button", { name: "Close to skip", exact: true }).click();
    report("✕ ends the tour", (await card.count()) === 0);
    report("a theme selected then skipped keeps the theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "ixalan");
    // Back to a Home the router kept from before the spend: the tab's spent mark keeps the tour from running again.
    // A client navigation, so Back restores the router's kept Home rather than loading a fresh one.
    await page.evaluate(() => window.next.router.push("/collection"));
    await page.waitForURL(/\/collection/, { timeout: 15_000 });
    await page.goBack({ waitUntil: "networkidle" });
    await page.waitForTimeout(2_000);
    report("Back to Home shows no tour", (await page.locator("[data-tour-card]").count()) === 0);
    // The tab's own spent mark would hide the tour on its own; clear it, so the reload proves the server's stamp.
    await page.evaluate((id) => sessionStorage.removeItem(`the99.tour.spent:${id}`), userId);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(2_000);
    report("a reload shows no tour", (await page.locator("[data-tour-card]").count()) === 0);
    const after = await seenAt(userId);
    report("tour_seen_at is written once", after !== null && first !== null && after.getTime() === first.getTime());

    // Home with no About line: step 6 stands centred with no cutout.
    await sql`update user_prefs set tour_seen_at = null where user_id = ${userId}`;
    await clearAboutSheet(page, userId);
    // A new tour in the same tab: the tab's spent mark goes too, as a new tab would start without it.
    await page.evaluate((id) => sessionStorage.removeItem(`the99.tour.spent:${id}`), userId);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await card.waitFor({ timeout: 15_000 });
    for (let i = 0; i < 5; i++) await card.getByRole("button", { name: "Next", exact: true }).click();
    await page.waitForTimeout(300);
    await shot(page, vp, "whatsNew-fallback");
    const fallback = await page.evaluate(() => ({ rings: document.querySelectorAll("[data-tour-ring]").length, at: document.querySelector("[data-tour-card]")?.getAttribute("data-tour-card") ?? null }));
    report("with no About line, step 6 lights nothing", fallback.rings === 0 && fallback.at === "whatsNew", `at ${fallback.at}, ${fallback.rings} ring(s)`);
    await page.keyboard.press("Escape");
    report("Esc ends the tour", (await card.count()) === 0);

    // Two tabs on one first-run Home, both waiting: only the tab whose claim stamps the tour opens it.
    await sql`update user_prefs set tour_seen_at = null where user_id = ${userId}`;
    await page.evaluate((id) => sessionStorage.removeItem(`the99.tour.spent:${id}`), userId);
    const second = await context.newPage();
    await Promise.all([page.goto(`${BASE}/`, { waitUntil: "networkidle" }), second.goto(`${BASE}/`, { waitUntil: "networkidle" })]);
    await Promise.all([page.bringToFront(), second.bringToFront()]);
    await page.waitForTimeout(6_000);
    const open = (await page.locator("[data-tour-card]").count()) + (await second.locator("[data-tour-card]").count());
    report("two tabs on one first-run Home open the tour once between them", open === 1, `${open} open`);
    await second.close();
  } finally {
    await restoreAboutSeen(about, sql);
    await context.close();
  }
}

// ---- The tour taken again (R3·2) ----------------------------------------------------------------------------------

/**
 * A nav slot by its own label or route, locked or live, in the rail or the tab bar: never through the target it
 * registers, so a target on the wrong slot fails here. The tab bar's live slots carry no name, so they go by route.
 */
const slot = (href, label) => `[data-locked-slot="${label}"], [data-rail-nav] a[href="${href}"], nav[data-hide-on-note-focus] a[href="${href}"]`;
const replayControls = (phone) => ({
  ...controls(phone),
  collection: { sel: slot("/collection", "Collection"), pad: 5 },
  commanders: { sel: slot("/commanders", "Commanders"), pad: 5 },
  decks: { sel: slot("/decks", "Decks"), pad: 5 },
  buying: { sel: slot("/decks", "Decks"), pad: 5 },
});

async function replayRing(page, key, phone) {
  const { sel, pad } = replayControls(phone)[key];
  await page.waitForTimeout(400);
  return page.evaluate(
    ({ sel, pad }) => {
      const ring = document.querySelector("[data-tour-ring]")?.getBoundingClientRect();
      const el = [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && !e.closest("[data-tour]"));
      if (!ring || !el) return { ok: false, why: ring ? "no control drawn" : "no ring" };
      const r = el.getBoundingClientRect();
      const off = Math.max(Math.abs(ring.x - (r.x - pad)), Math.abs(ring.y - (r.y - pad)), Math.abs(ring.width - (r.width + pad * 2)), Math.abs(ring.height - (r.height + pad * 2)));
      return { ok: off <= 2, why: `off by ${off.toFixed(1)}px` };
    },
    { sel, pad },
  );
}

const accountButton = (page) => page.getByRole("button", { name: /^Account: / }).filter({ visible: true }).first();
const stripped = (page) => page.evaluate(() => !new URLSearchParams(location.search).has("tour"));

/** Opens the account menu and reports whether `Take the tour` sits directly under About The 99. */
async function menuRow(page) {
  await accountButton(page).click();
  const items = page.getByRole("menuitem").filter({ visible: true });
  await items.first().waitFor({ timeout: 5_000 });
  const names = await items.allTextContents();
  const at = names.findIndex((n) => n.trim() === "Take the tour");
  return { present: at !== -1, underAbout: at > 0 && names[at - 1].trim() === "About The 99", names };
}

/** Starts the replay by one of the two presses and waits for step 1. */
async function startReplay(page, via) {
  if (via === "about") {
    await page.goto(`${BASE}/about`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Take the tour →" }).filter({ visible: true }).first().click();
  } else {
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const { present, underAbout, names } = await menuRow(page);
    report("the account menu's Take the tour sits directly under About The 99", present && underAbout, names.join(" / "));
    await page.getByRole("menuitem", { name: "Take the tour" }).filter({ visible: true }).first().click();
  }
  const card = page.locator("[data-tour-card]");
  const opened = await card.waitFor({ timeout: 20_000 }).then(() => true, () => false);
  return { card, opened };
}

/** A dashboard Home (`locked`: the shell's nav, as the account's cards decide it), walked through all six stops. */
async function replayDashboard(page, vp, userId, { locked, via }) {
  const phone = vp.width < 768;
  const before = await seenAt(userId);
  const { card, opened } = await startReplay(page, via);
  if (!report(`${locked ? "decks-only" : "dashboard"}: ${via === "about" ? "About's press" : "the menu row"} opens the tour on Home`, opened)) return;
  report("the parameter is stripped", await stripped(page));
  report("the shell draws the nav as expected", (await page.locator("[data-locked-slot]").filter({ visible: true }).count() > 0) === locked);
  const LOCK = "Unlocked once you import your collection.";
  const captions = locked
    ? { collection: "Drop in a file from ManaBox", commanders: LOCK, decks: "Import your existing decks" }
    : { collection: "You can upload a new file when it changes", commanders: "ranked by how much of the 99 you already own.", decks: "Import your existing decks" };
  for (const key of ["collection", "commanders", "decks", "buying", "look", "whatsNew"]) {
    await page.waitForFunction((k) => document.querySelector(`[data-tour-card="${k}"]`), key, { timeout: 5_000 });
    await shot(page, vp, `again-${locked ? "locked" : "open"}-${key}`);
    const text = (await card.textContent()) ?? "";
    if (key === "whatsNew") {
      const banner = await page.locator("[data-arrivals-banner] section").filter({ visible: true }).count();
      if (banner > 0) {
        const at = await ringOnControl(page, key, phone);
        report("step 6 lights the banner", at.ok, at.why);
      } else {
        await page.waitForTimeout(400);
        report("step 6 with no banner lights nothing", (await page.locator("[data-tour-ring]").count()) === 0);
      }
      report("step 6 lights one thing at most", (await page.locator("[data-tour-ring]").count()) <= 1);
    } else {
      const at = await replayRing(page, key, phone);
      report(`step ${key}: the cutout sits on its real-app control`, at.ok, at.why);
    }
    if (key === "collection") report("step 1 drops the precon line", !text.includes("Precons I own"));
    if (captions[key]) report(`step ${key} says "${captions[key]}"`, text.includes(captions[key]), text.slice(0, 160));
    if (key === "commanders" && !locked) report("step commanders drops the lock sentence", !text.includes(LOCK), text.slice(0, 160));
    if (key !== "whatsNew") await card.getByRole("button", { name: "Next", exact: true }).click();
  }
  await card.getByRole("button", { name: "Finish" }).click();
  report("Finish ends the replay", (await card.count()) === 0);
  const after = await committedSeenAt(userId);
  // The spend writes only while the stamp is null, so a stamp that was set stays exactly where it was.
  if (before !== null) report("the replay moves no stamp", after !== null && after.getTime() === before.getTime());
  return after;
}

async function replays(browser, vp) {
  console.log(`\n${vp.label}: the tour taken again`);

  // A first-run account whose tour is spent: the replay is the first-run tour, from About's head.
  {
    const context = await probeContext(browser, vp);
    const page = await context.newPage();
    const userId = await signIn(page);
    await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:tour" });
    const about = await captureAboutSeen(userId, sql);
    try {
      await clearAboutSheet(page, userId);
      await sql`update user_prefs set tour_seen_at = '2026-01-01T00:00:00Z' where user_id = ${userId}`;
      const before = await seenAt(userId);
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      await page.waitForTimeout(2_000);
      report("first run, spent: Home opens no tour by itself", (await page.locator("[data-tour-card]").count()) === 0);
      const { card, opened } = await startReplay(page, "about");
      report("first run: About's Take the tour → runs the tour again", opened);
      if (opened) {
        report("first run: the parameter is stripped", await stripped(page));
        report("first run: the replay is the first-run tour (step 1 on its card)", (await ringOnControl(page, "collection", vp.width < 768)).ok);
        await card.getByRole("button", { name: "Close to skip", exact: true }).click();
      }
      const after = await seenAt(userId);
      report("first run: the replay moves no stamp", after !== null && after.getTime() === before.getTime());
    } finally {
      await restoreAboutSeen(about, sql);
      await context.close();
    }
  }

  // A decks-only account: a dashboard Home under a locked nav. The dedicated account, given one empty deck.
  {
    const context = await probeContext(browser, vp);
    const page = await context.newPage();
    const userId = await signIn(page);
    await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:tour" });
    const about = await captureAboutSeen(userId, sql);
    const [{ oracle }] = await sql`select oracle_id as oracle from cards where type_line like 'Legendary Creature%' order by name limit 1`;
    const [{ id: deckId }] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, 'probe:tour decks-only', ${oracle}) returning id`;
    try {
      await clearAboutSheet(page, userId);
      await sql`update user_prefs set tour_seen_at = '2026-01-01T00:00:00Z' where user_id = ${userId}`;
      await replayDashboard(page, vp, userId, { locked: true, via: "about" });
    } finally {
      await sql`delete from decks where id = ${deckId} and user_id = ${userId}`;
      await restoreAboutSeen(about, sql);
      await context.close();
    }
  }

  // A dashboard account with cards: the nav unlocked, through the account menu. Its only write is the tour's spend.
  {
    const context = await probeContext(browser, vp);
    const page = await context.newPage();
    const userId = await signIn(page, DASHBOARD_EMAIL);
    const [{ cards }] = await sql`select count(*)::int as cards from collection_items where user_id = ${userId}`;
    if (cards === 0) throw new Error(`probe:tour: ${DASHBOARD_EMAIL} holds no cards, so its nav is locked`);
    try {
      const first = await replayDashboard(page, vp, userId, { locked: false, via: "menu" });
      // Taken again once more: the stamp, written by the first spend if it was null, does not move.
      const { card, opened } = await startReplay(page, "about");
      // The stamp check means nothing unless the second replay ran: an unopened tour writes nothing either.
      report("dashboard: a second replay opens", opened);
      if (opened) await card.getByRole("button", { name: "Close to skip", exact: true }).click();
      const second = await seenAt(userId);
      report("dashboard: a second replay moves no stamp", opened && !!first && !!second && first.getTime() === second.getTime());
    } finally {
      await context.close();
    }
  }
}

const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || REFUSED.has(branch)) throw new Error(`probe:tour refuses branch ${branch ?? "(unknown)"}: point DATABASE_URL at local-dev or a scratch branch.`);
await clerkSetup();
const browser = await chromium.launch();
try {
  // PROBE_ONLY=step-one-desktop runs the r5 desktop step-1 legs alone.
  for (const vp of [
    { label: "desktop 1300x900", width: 1300, height: 900 },
    { label: "desktop 1280x800", width: 1280, height: 800 },
    { label: "tablet 768x1024", width: 768, height: 1024 },
  ])
    await stepOneDesktop(browser, vp);
  if (process.env.PROBE_ONLY !== "step-one-desktop") {
    await walk(browser, { label: "desktop 1300x900", width: 1300, height: 900 });
    await walk(browser, { label: "phone 390x844", width: 390, height: 844 });
    await stepOne(browser, { label: "phone 375x667", width: 375, height: 667 });
    await replays(browser, { label: "desktop 1300x900", width: 1300, height: 900 });
    await replays(browser, { label: "phone 390x844", width: 390, height: 844 });
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nprobe:tour passed" : `\nprobe:tour: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
