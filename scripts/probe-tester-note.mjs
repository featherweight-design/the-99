// probe:tester-note — the card-shop tester's thank-you note (addendum-tester-note), pressed in a real browser at 1300x900,
// 390x844 and 375x667.
//
// It proves what jsdom cannot: a reader in a flyer-fed flag group with `tester_note_seen_at` null gets the note on Home
// (first-run branch included), it is spent as it opens (the stamp is written and a reload shows nothing), the first-run
// tour waits behind it and arrives after it closes, each way out (the foot button, the ✕, Esc, the scrim) closes it, a
// reader outside any flyer group sees nothing, reduced motion stills the pack band, and at 375x667 the sheet fits the
// screen with its foot button on screen.
//
// FIXTURE. The dedicated empty account on Clerk's development instance (`onboard-probe+clerk_test@the99.app`). The probe
// seeds one flag group, one flyer code and one membership for it, and removes all three in `finally`, then puts back the
// account's `tour_seen_at` and `tester_note_seen_at`. It refuses production, staging and local-dev: it writes rows
// that other lanes' probes could trip on, so it runs on a scratch branch made from local-dev.
//
//   PROBE_BASE=http://localhost:3311 pnpm probe:tester-note
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { ONBOARD_PROBE_EMAIL } from "./lib/probe-account.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { DATABASE_URL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const sql = neon(DATABASE_URL);
const GROUP = "probe-tester-note";
const CODE = "PRBNT2";

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}
const shot = (page, vp, name) => SHOTS && page.screenshot({ path: `${SHOTS}/tester-note-${name}-${vp.width}x${vp.height}.png` });

async function signIn(page) {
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
  }, ONBOARD_PROBE_EMAIL);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

async function context(browser, vp, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, ...extra });
  await ctx.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    }),
  );
  return ctx;
}

const prefs = async (userId) => (await sql`select tester_note_seen_at, tour_seen_at from user_prefs where user_id = ${userId}`)[0] ?? {};
async function setPrefs(userId, { note, tour }) {
  await sql`insert into user_prefs (user_id) values (${userId}) on conflict (user_id) do nothing`;
  await sql`update user_prefs set tester_note_seen_at = ${note}, tour_seen_at = ${tour} where user_id = ${userId}`;
}
async function committed(userId, key, ms = 10_000) {
  for (const end = Date.now() + ms; ; ) {
    const v = (await prefs(userId))[key];
    if (v || Date.now() > end) return v ?? null;
    await new Promise((r) => setTimeout(r, 250));
  }
}
async function seedFlyerGroup(userId) {
  const [g] = await sql`insert into flag_groups (name, created_by) values (${GROUP}, 'probe') returning id`;
  await sql`insert into flyer_codes (code, label, group_id, created_by) values (${CODE}, 'probe', ${g.id}, 'probe')`;
  await sql`insert into flag_group_members (user_id, group_id, added_by) values (${userId}, ${g.id}, 'probe') on conflict (user_id) do update set group_id = ${g.id}`;
}
async function dropFlyerGroup(userId) {
  await sql`delete from flag_group_members where user_id = ${userId}`;
  await sql`delete from flyer_codes where code = ${CODE}`;
  await sql`delete from flag_groups where name = ${GROUP}`;
}

const NOTE = "[data-tester-note]";
const TOUR = "[data-tour-ring], [data-tour]";
const open = (page) => page.locator(NOTE).first().isVisible().catch(() => false);
async function load(page) {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
}

async function leg(browser, vp) {
  console.log(`\n== ${vp.label}`);
  const ctx = await context(browser, vp);
  const page = await ctx.newPage();
  const userId = await signIn(page);
  try {
    // A. The tour is owed: the note opens first and the tour waits behind it.
    await setPrefs(userId, { note: null, tour: null });
    await load(page);
    await page.locator(NOTE).first().waitFor({ state: "visible", timeout: 30_000 });
    report("note opens for a flyer-group reader", true);
    await page.waitForTimeout(1200);
    await shot(page, vp, "open");
    report("the stamp is written as it opens", !!(await committed(userId, "tester_note_seen_at")));
    await page.waitForTimeout(1500);
    report("the tour waits behind the open note (past its 600ms arrival)", (await page.locator(TOUR).count()) === 0);
    const label = (await page.locator("[data-tester-note-button]").first().innerText()).trim();
    report("the foot button leads into the tour while it is owed", label.length > 0 && !/^close$/i.test(label), label);
    await page.locator("[data-tester-note-button]").first().click();
    report("the foot button closes the note", !(await open(page)));
    const arrived = await page.locator(TOUR).first().waitFor({ state: "attached", timeout: 8_000 }).then(() => true, () => false);
    report("the tour arrives after the note closes", arrived);
    await load(page);
    await page.waitForTimeout(2500);
    report("a reload shows no note", !(await open(page)));

    // B. Each way out, the tour spent so only the note is on screen.
    const routes = [
      ["the foot button", (p) => p.locator("[data-tester-note-button]").first().click()],
      ["the ✕", (p) => p.locator(`${NOTE} button[aria-label]`).first().click()],
      ["Escape", (p) => p.keyboard.press("Escape")],
      ["the scrim", (p) => p.mouse.click(4, 4)],
    ];
    for (const [name, press] of routes) {
      await setPrefs(userId, { note: null, tour: new Date() });
      await load(page);
      await page.locator(NOTE).first().waitFor({ state: "visible", timeout: 30_000 });
      const label2 = (await page.locator("[data-tester-note-button]").first().innerText()).trim();
      if (name === "the foot button") report("with the tour spent the button reads Close", /^close$/i.test(label2), label2);
      await press(page);
      await page.waitForTimeout(400);
      report(`${name} closes the note`, !(await open(page)));
    }

    // C. A reader in no flyer group sees nothing.
    await dropFlyerGroup(userId);
    await setPrefs(userId, { note: null, tour: new Date() });
    await load(page);
    await page.waitForTimeout(3000);
    report("a reader outside any flyer group sees no note", !(await open(page)));
    await seedFlyerGroup(userId);
  } finally {
    await ctx.close();
  }
}

async function phoneFit(browser, vp) {
  console.log(`\n== ${vp.label}: the sheet fits`);
  const ctx = await context(browser, vp);
  const page = await ctx.newPage();
  const userId = await signIn(page);
  try {
    await setPrefs(userId, { note: null, tour: new Date() });
    await load(page);
    await page.locator(NOTE).first().waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(500);
    await shot(page, vp, "sheet");
    const m = await page.evaluate(() => {
      const sheet = document.querySelector("[data-tester-note]").getBoundingClientRect();
      const button = document.querySelector("[data-tester-note-button]").getBoundingClientRect();
      const letter = [...document.querySelectorAll("[data-tester-note] *")].find((e) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY));
      return { sheetTop: sheet.top, sheetBottom: sheet.bottom, buttonBottom: button.bottom, vh: innerHeight, scrolls: !!letter };
    });
    report("the sheet sits inside the screen", m.sheetTop >= 0 && m.sheetBottom <= m.vh + 1, `top ${m.sheetTop.toFixed(0)}, bottom ${m.sheetBottom.toFixed(0)}, screen ${m.vh}`);
    report("the foot button is on screen", m.buttonBottom <= m.vh + 1, `bottom ${m.buttonBottom.toFixed(0)}`);
    report("the letter scrolls under the fixed foot on a short phone", m.scrolls);
  } finally {
    await ctx.close();
  }
}

async function reduced(browser, vp) {
  console.log(`\n== ${vp.label}: reduced motion`);
  const ctx = await context(browser, vp, { reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const userId = await signIn(page);
  try {
    await setPrefs(userId, { note: null, tour: new Date() });
    await load(page);
    await page.locator(NOTE).first().waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(500);
    const states = await page.evaluate(() => [...document.querySelectorAll("[data-note-band] .a")].map((e) => getComputedStyle(e).animationPlayState));
    report("every animated piece of the band is paused", states.length > 0 && states.every((s) => s === "paused"), `${states.length} pieces`);
  } finally {
    await ctx.close();
  }
}

const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
assertScratchBranch(branch, "probe:tester-note");
await clerkSetup();
const browser = await chromium.launch();
let userId;
try {
  const bootstrap = await context(browser, { width: 1300, height: 900 });
  const bp = await bootstrap.newPage();
  userId = await signIn(bp);
  await bootstrap.close();
  const before = await prefs(userId);
  await dropFlyerGroup(userId);
  await seedFlyerGroup(userId);
  try {
    await leg(browser, { label: "desktop 1300x900", width: 1300, height: 900 });
    await leg(browser, { label: "phone 390x844", width: 390, height: 844 });
    await phoneFit(browser, { label: "phone 375x667", width: 375, height: 667 });
    await reduced(browser, { label: "phone 390x844", width: 390, height: 844 });
  } finally {
    await dropFlyerGroup(userId);
    await setPrefs(userId, { note: before.tester_note_seen_at ?? null, tour: before.tour_seen_at ?? null });
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nprobe:tester-note passed" : `\nprobe:tester-note: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
