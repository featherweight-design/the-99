// probe:trade-rows — a Traded trade's row (handoff `design_handoff_the99_friend_trades/addendum-trade-confirm`, C7 to C9)
// on the friend page's Trades with Rin box, at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click at the control's centre, one width per run:
//  - C7: a Traded trade the reader has not confirmed is a full row with a filled Update collection press and no ✕; the press
//    opens the confirm sheet.
//  - C8: once the reader has confirmed, the same row says `Your collection is updated.` and carries ✕, no Update press.
//  - C9: three days after the trade reached Traded, the row folds to one line of about 44px (✓, who, the day; the cards only
//    on desktop). Not confirmed, it keeps `Update collection ›` in place of ✕ and that press opens the confirm; confirmed, ✕.
// On main none of this exists (the Traded row has no Update press and never folds), so every leg fails there.
//
// FIXTURE: a SCRATCH branch seeded by scripts/seed-trade-sheet-fixture.mts with migration 0290 applied, two of Rin's seeded trades
// (TRADE_A is the seed's TRADE_TRADED, TRADE_B its TRADE_YOU_MARKED), RIN_PUBLIC_ID, and a dev server on that branch. The probe sets those two trades to Traded and rewrites
// their mark and confirm stamps itself, per leg, so it needs no reseed between widths. It refuses any branch but the one named:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_WIDTH=phone PROBE_BASE=http://localhost:3611 \
//     RIN_PUBLIC_ID=... TRADE_A=... TRADE_B=... E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-rows.mjs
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
assertScratchBranch(branch, "probe-trade-rows");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "TRADE_A", "TRADE_B"].map((k) => {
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

const ROW = '[data-testid="trade-row"][data-row-state="traded"]';
/** Rewrites one trade's stamps: marked `ageHours` ago by both sides, confirmed by the reader (the proposer) or not. */
async function stamp(trade, ageHours, confirmed) {
  await q`update trades set status = 'traded', proposer_marked_at = now() - make_interval(hours => ${ageHours}), recipient_marked_at = now() - make_interval(hours => ${ageHours}),
    proposer_confirmed_at = ${confirmed ? new Date().toISOString() : null}::timestamptz where id = ${ID[trade]}`;
}
const open = async (page) => {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="trades-head"]', 60_000);
};
/** The two Traded rows, in list order, described by what the reader sees. */
const rows = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((li) => {
  const buttons = [...li.querySelectorAll("button")].map((b) => b.dataset.testid ?? b.getAttribute("aria-label") ?? "");
  const cards = [...li.querySelectorAll("span")].find((s) => / for /.test(s.textContent ?? "") && s.className.includes("truncate"));
  return { folded: li.hasAttribute("data-folded"), height: Math.round(li.getBoundingClientRect().height), text: li.textContent ?? "", buttons, cardsShown: cards ? getComputedStyle(cards).display !== "none" : false };
}), ROW);
const shot = (page, name) => (process.env.PROBE_SHOT_DIR ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.PROBE_SHOT_DIR}/${name}.png` })) : Promise.resolve());

async function run(page, touch, tag) {
  // C7: A traded two hours ago and unconfirmed (full row), B traded four days ago and unconfirmed (folded).
  await stamp("TRADE_A", 2, false);
  await stamp("TRADE_B", 96, false);
  await open(page);
  let rs = await rows(page);
  const full = rs.find((r) => !r.folded), fold = rs.find((r) => r.folded);
  report(`${tag}: an unconfirmed Traded row is full, with Update collection and no ✕`, Boolean(full) && full.buttons.includes("trade-row-update") && !full.buttons.some((b) => /clear/i.test(b)),
    `buttons ${JSON.stringify(full?.buttons)}`);
  report(`${tag}: the line asks the reader to update`, Boolean(full) && full.text.includes("Update your collection to match."), "line");
  report(`${tag}: a Traded row three days on folds to one line of about 44px`, Boolean(fold) && fold.height >= 40 && fold.height <= 48, `height ${fold?.height}`);
  report(`${tag}: the folded row shows the cards on desktop only`, Boolean(fold) && fold.cardsShown === !touch, `cards shown ${fold?.cardsShown}`);
  report(`${tag}: a folded unconfirmed row keeps Update collection › in place of ✕`, Boolean(fold) && fold.buttons.includes("trade-row-update") && fold.text.includes("Update collection ›") && !fold.buttons.some((b) => /clear/i.test(b)), `buttons ${JSON.stringify(fold?.buttons)}`);
  await shot(page, `${tag}-before`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);

  // The full row's press opens the confirm; so does the folded row's.
  const fullPress = page.locator(`${ROW}:not([data-folded]) [data-testid="trade-row-update"]`);
  await centre(fullPress);
  await press(page, touch, fullPress);
  const fullOpened = await shown(page, '[data-testid="trade-confirm"]', 30_000);
  if (!fullOpened) await shot(page, `${tag}-full-press-miss`);
  report(`${tag}: the full row's Update collection opens the confirm`, fullOpened, "confirm");
  await page.keyboard.press("Escape");
  await gone(page, '[data-testid="trade-confirm"]');
  const foldPress = page.locator(`${ROW}[data-folded] [data-testid="trade-row-update"]`);
  await centre(foldPress);
  await press(page, touch, foldPress);
  report(`${tag}: the folded row's Update collection › opens the confirm`, await shown(page, '[data-testid="trade-confirm"]', 30_000), "confirm");
  await page.keyboard.press("Escape");
  await gone(page, '[data-testid="trade-confirm"]');

  // C8 and the confirmed fold: both confirmed.
  await stamp("TRADE_A", 2, true);
  await stamp("TRADE_B", 96, true);
  await open(page);
  rs = await rows(page);
  const doneFull = rs.find((r) => !r.folded), doneFold = rs.find((r) => r.folded);
  report(`${tag}: a confirmed row says the collection is updated and carries ✕`, Boolean(doneFull) && doneFull.text.includes("Your collection is updated.") && doneFull.buttons.some((b) => /clear/i.test(b)) && !doneFull.buttons.includes("trade-row-update"),
    `buttons ${JSON.stringify(doneFull?.buttons)}`);
  report(`${tag}: a confirmed folded row carries ✕ and no Update collection`, Boolean(doneFold) && doneFold.buttons.some((b) => /clear/i.test(b)) && !doneFold.buttons.includes("trade-row-update"), `buttons ${JSON.stringify(doneFold?.buttons)}`);
  await shot(page, `${tag}-after`);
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
