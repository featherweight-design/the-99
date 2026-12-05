// probe:trade-one-sided — the one-sided trade confirm (handoff `design_handoff_the99_friend_trades/addendum-one-sided-confirm`,
// D1 to D4 and F1) on the friend page's Trades with Rin box, at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click at the control's centre, one width per run:
//  - D1: the first Mark traded on an Accepted row opens the reader's confirm at once, without waiting on the friend.
//  - D3: a trade the reader marked but has not confirmed is a full row with a filled Update collection press and no ✕.
//  - F1: three days after the reader's OWN mark that row folds to one line of about 44px and keeps Update collection ›; its press
//    opens the confirm.
//  - D2: once the reader has confirmed, the row waits on the friend: no Update press, no ✕, and it never folds.
// On main the first mark opens nothing (only the second mark opened the confirm) and a marked row is never an update row, so every leg fails.
//
// FIXTURE: a SCRATCH branch seeded by scripts/seed-trade-sheet-fixture.mts with migration 0293 applied, RIN_PUBLIC_ID, TRADE_A
// (the seed's TRADE_YOU_MARKED, the row the probe stamps) and TRADE_ACCEPTED (marked by no one), and a dev server on that branch.
// The probe rewrites their stamps itself, per leg. It refuses any branch but the one named:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_WIDTH=phone PROBE_BASE=http://localhost:3611 \
//     RIN_PUBLIC_ID=... TRADE_A=... TRADE_ACCEPTED=... E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-one-sided.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.TRADES_PROBE_DATABASE_URL;
const NAMED = process.env.TRADES_PROBE_BRANCH;
if (!TARGET || !NAMED) throw new Error("set TRADES_PROBE_DATABASE_URL and TRADES_PROBE_BRANCH (the seeded scratch branch)");
const q = neon(TARGET);
const [{ branch }] = await q`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-trade-one-sided");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "TRADE_A", "TRADE_ACCEPTED"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const ALL = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
const WIDTHS = ALL.filter((w) => w.label === process.env.PROBE_WIDTH);
if (WIDTHS.length !== 1) throw new Error("set PROBE_WIDTH to phone or desktop");
const CONFIRM = '[data-testid="trade-confirm"]';
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

/** Waits out the page's finite animations (a sheet sliding in), so a press lands where a person's would; spinners are skipped. */
const calm = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
  .map((a) => a.finished.catch(() => {}))));
/** A navigation the app's own address write cut short (net::ERR_ABORTED) is tried once more. */
async function visit(page, url) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (error) {
    if (!String(error.message).includes("ERR_ABORTED")) throw error;
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
}
/** One real tap or click at the element's centre, after it is visible (never `locator.click`, which waits out movement). */
async function press(page, touch, locator) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  await locator.scrollIntoViewIfNeeded();
  await calm(page);
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box to press");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
/** Centres the control in the viewport first, clear of the phone's fixed bottom nav, as a person scrolls to it. */
const centre = async (locator) => { await locator.waitFor({ state: "visible", timeout: 20_000 }); await locator.evaluate((el) => el.scrollIntoView({ block: "center" })); };
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
const gone = (page, selector, timeout = 10_000) => page.locator(selector).first().waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const count = (page, selector) => page.locator(selector).count();

const ROW = '[data-testid="trade-row"][data-row-state="youMarked"]';
/** Rewrites one trade's stamps as an Accepted trade the reader (the proposer) marked `ageHours` ago, the friend not, confirmed by the reader or not. */
async function stampMarked(trade, ageHours, confirmed) {
  await q`update trades set status = 'accepted', proposer_marked_at = now() - make_interval(hours => ${ageHours}), recipient_marked_at = null, recipient_confirmed_at = null,
    proposer_confirmed_at = ${confirmed ? new Date().toISOString() : null}::timestamptz where id = ${ID[trade]}`;
}
/** Puts a trade back to Accepted with no marks at all. */
async function stampFresh(trade) {
  await q`update trades set status = 'accepted', proposer_marked_at = null, recipient_marked_at = null, proposer_confirmed_at = null, recipient_confirmed_at = null where id = ${ID[trade]}`;
}
const open = async (page) => {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="trades-head"]', 60_000);
};
const rows = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((li) => {
  const buttons = [...li.querySelectorAll("button")].map((b) => b.dataset.testid ?? b.getAttribute("aria-label") ?? "");
  return { folded: li.hasAttribute("data-folded"), height: Math.round(li.getBoundingClientRect().height), text: li.textContent ?? "", buttons };
}), ROW);
const shot = (page, name) => (process.env.PROBE_SHOT_DIR ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.PROBE_SHOT_DIR}/${name}.png` })) : Promise.resolve());

async function run(page, touch, tag) {
  // D1: the first mark opens the confirm.
  await stampFresh("TRADE_A");
  await stampFresh("TRADE_ACCEPTED");
  await open(page);
  const mark = page.locator('[data-testid="trade-row"][data-row-state="accepted"] [data-testid="trade-row-mark"]').first();
  await centre(mark);
  await press(page, touch, mark);
  const opened = await shown(page, CONFIRM, 30_000);
  if (!opened) await shot(page, `${tag}-mark-miss`);
  report(`${tag}: the first Mark traded opens the confirm without waiting on the friend`, opened, "confirm");
  await shot(page, `${tag}-mark-confirm`);
  await page.keyboard.press("Escape");
  await gone(page, CONFIRM);
  const [{ n }] = await q`select count(*)::int as n from trades where id in (${ID.TRADE_A}, ${ID.TRADE_ACCEPTED}) and status = 'accepted' and (proposer_marked_at is not null or recipient_marked_at is not null)`;
  report(`${tag}: the mark wrote one side only, the trade stays Accepted`, n === 1, `${n} marked`);

  // D3 / F1: marked, not confirmed: A marked 2h ago (full), the seed's accepted trade marked 96h ago (folded).
  await stampMarked("TRADE_A", 2, false);
  await stampMarked("TRADE_ACCEPTED", 96, false);
  await open(page);
  let rs = await rows(page);
  const full = rs.find((r) => !r.folded), fold = rs.find((r) => r.folded);
  report(`${tag}: a marked, unconfirmed row is full with Update collection and no ✕`, Boolean(full) && full.buttons.includes("trade-row-update") && !full.buttons.some((b) => /clear/i.test(b)), `buttons ${JSON.stringify(full?.buttons)}`);
  report(`${tag}: three days after the reader's own mark it folds to about 44px`, Boolean(fold) && fold.height >= 40 && fold.height <= 48, `height ${fold?.height}`);
  report(`${tag}: the folded row keeps Update collection › in place of ✕`, Boolean(fold) && fold.buttons.includes("trade-row-update") && fold.text.includes("Update collection ›") && !fold.buttons.some((b) => /clear/i.test(b)), `buttons ${JSON.stringify(fold?.buttons)}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);
  await shot(page, `${tag}-unconfirmed`);
  const foldPress = page.locator(`${ROW}[data-folded] [data-testid="trade-row-update"]`);
  await centre(foldPress);
  await press(page, touch, foldPress);
  report(`${tag}: the folded row's Update collection › opens the confirm`, await shown(page, CONFIRM, 30_000), "confirm");
  await page.keyboard.press("Escape");
  await gone(page, CONFIRM);

  // D2: confirmed, both rows wait on the friend and neither folds.
  await stampMarked("TRADE_A", 2, true);
  await stampMarked("TRADE_ACCEPTED", 96, true);
  await open(page);
  rs = await rows(page);
  report(`${tag}: confirmed, a marked row waits on the friend: no Update, no ✕, never folded`, rs.length === 2 && rs.every((r) => !r.folded && !r.buttons.includes("trade-row-update") && !r.buttons.some((b) => /clear/i.test(b))),
    `rows ${JSON.stringify(rs.map((r) => ({ folded: r.folded, buttons: r.buttons })))}`);
  await shot(page, `${tag}-confirmed`);
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  const size = WIDTHS[0];
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
  const page = await context.newPage();
  const tag = `@${size.width}`;
  try {
    await signIn(page);
    await run(page, size.touch, tag);
  } catch (error) {
    console.error(`${tag}:`, error.message);
    failures += 1;
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
