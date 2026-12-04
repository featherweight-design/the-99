// probe:trade-history — Request history's Trades tab (handoff `design_handoff_the99_friend_trades/addendum-trade-confirm`, C11)
// on /friends/requests, at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click at the control's centre, one width per run:
//  - the tab lists a trade the reader cleared (✕) and a Traded trade older than the fold, both gone from the Friends pages;
//  - no row folds and none carries ✕ (the record never dismisses);
//  - a Traded row the reader has not confirmed keeps Update collection, and its press opens the confirm;
//  - 31 trades make a first page of 30 and "Show older trades" appends the last one (a real press).
// On main the tab reads only uncleared trades, folds nothing it should not and has no paging, so the cleared-row and paging legs fail.
//
// FIXTURE: a SCRATCH branch seeded by scripts/seed-trade-sheet-fixture.mts with migration 0290 applied, two of Rin's seeded trades
// (TRADE_A the seed's TRADE_TRADED, TRADE_B its TRADE_YOU_MARKED), RIN_PUBLIC_ID and a dev server on that branch. It copies TRADE_A
// thirty times for the paging leg and deletes the copies in a finally. It refuses any branch but the one named:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_WIDTH=phone PROBE_BASE=http://localhost:3611 \
//     RIN_PUBLIC_ID=... TRADE_A=... TRADE_B=... E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-history.mjs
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
assertScratchBranch(branch, "probe-trade-history");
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


const ROW = '[data-testid="trade-row"]';
const stamp = (trade, ageHours, confirmed, cleared) => q`update trades set status = 'traded', proposer_marked_at = now() - make_interval(hours => ${ageHours}),
  recipient_marked_at = now() - make_interval(hours => ${ageHours}), proposer_confirmed_at = ${confirmed ? new Date().toISOString() : null}::timestamptz,
  proposer_cleared_at = ${cleared ? new Date().toISOString() : null}::timestamptz, recipient_cleared_at = null where id = ${ID[trade]}`;
const shot = (page, name) => (process.env.PROBE_SHOT_DIR ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.PROBE_SHOT_DIR}/${name}.png` })) : Promise.resolve());
const trades = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((li) => ({
  folded: li.hasAttribute("data-folded"), state: li.getAttribute("data-row-state"),
  buttons: [...li.querySelectorAll("button")].map((b) => b.dataset.testid ?? b.getAttribute("aria-label") ?? ""),
})), ROW);

/** Presses the Trades tab, again if the page had not hydrated yet and swallowed the first press. */
async function openTrades(page, touch) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await press(page, touch, page.getByRole("tab", { name: /^Trades/ }));
    if (await shown(page, '[data-testid="rh-trades"]', 5_000)) return;
  }
}

async function run(page, touch, tag) {
  // B: traded 96h ago, confirmed and cleared (hidden on Friends). A: traded 2h ago, unconfirmed.
  await stamp("TRADE_A", 2, false, false);
  await stamp("TRADE_B", 96, true, true);
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="trades-head"]', 60_000);
  const friendsRows = await count(page, `${ROW}[data-row-state="traded"]`);
  await visit(page, `${BASE}/friends/requests`);
  await openTrades(page, touch);
  const rs = await trades(page);
  report(`${tag}: the tab lists the cleared, older trade the Friends page hides`, rs.filter((r) => r.state === "traded").length >= friendsRows + 1, `Traded rows: history ${rs.filter((r) => r.state === "traded").length}, Friends page ${friendsRows}`);
  report(`${tag}: no row folds`, rs.length > 0 && rs.every((r) => !r.folded), `folded ${rs.filter((r) => r.folded).length}`);
  report(`${tag}: no row carries ✕`, rs.every((r) => !r.buttons.some((b) => /clear/i.test(b))), `buttons ${JSON.stringify(rs.map((r) => r.buttons))}`);
  report(`${tag}: an unconfirmed Traded row keeps Update collection`, rs.some((r) => r.state === "traded" && r.buttons.includes("trade-row-update")), "update press");
  await shot(page, `${tag}-trades`);
  const update = page.locator(`${ROW} [data-testid="trade-row-update"]`).first();
  await centre(update);
  await press(page, touch, update);
  report(`${tag}: Update collection opens the confirm`, await shown(page, CONFIRM, 30_000), "confirm");
  await page.keyboard.press("Escape");
  await gone(page, CONFIRM);

  // Paging: 31 trades in all.
  const base = rs.length;
  const copies = Math.max(0, 31 - base);
  const cols = (await q`select column_name from information_schema.columns where table_name = 'trades' and table_schema = 'public' and column_name <> 'id' order by ordinal_position`).map((c) => c.column_name);
  const rcols = (await q`select column_name from information_schema.columns where table_name = 'trade_rounds' and table_schema = 'public' and column_name <> 'trade_id' order by ordinal_position`).map((c) => c.column_name);
  for (let i = 0; i < copies; i += 1) {
    const [{ id }] = await q`select gen_random_uuid()::text as id`;
    created.push(id);
    await q.query(`insert into trades (id, ${cols.map((c) => `"${c}"`).join(", ")}) select $1::uuid, ${cols.map((c) => `"${c}"`).join(", ")} from trades where id = $2`, [id, ID.TRADE_A]);
    await q.query(`update trades set created_at = now() - make_interval(days => $2) where id = $1`, [id, i + 1]);
    await q.query(`insert into trade_rounds (trade_id, ${rcols.map((c) => `"${c}"`).join(", ")}) select $1::uuid, ${rcols.map((c) => `"${c}"`).join(", ")} from trade_rounds where trade_id = $2`, [id, ID.TRADE_A]);
  }
  await visit(page, `${BASE}/friends/requests`);
  await openTrades(page, touch);
  const first = await count(page, ROW);
  const older = page.getByTestId("rh-older-trades");
  report(`${tag}: 31 trades draw a first page of 30 and Show older trades`, first === 30 && (await shown(page, '[data-testid="rh-older-trades"]')), `rows ${first}`);
  await centre(older);
  await press(page, touch, older);
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="trade-row"]').length > n, first, { timeout: 20_000 }).catch(() => {});
  const after = await count(page, ROW);
  report(`${tag}: pressing it appends the last trade and the button goes`, after === 31 && (await count(page, '[data-testid="rh-older-trades"]')) === 0, `rows ${after}`);
  await shot(page, `${tag}-older`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);
}

const created = [];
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
    for (const id of created) {
      await q`delete from trade_rounds where trade_id = ${id}`;
      await q`delete from trades where id = ${id}`;
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
