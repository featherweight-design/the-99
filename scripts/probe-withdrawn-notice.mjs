// probe:withdrawn-notice: when the other side withdraws a spare request, the reader's Requests box says so once (9.12).
//
// WHAT IT PROVES, at 390 (touch) and 1300, signed in as the audit reader:
//  - a friend's withdrawn ask (the friend asked the reader, then withdrew) draws one line in the Requests box,
//    "<friend> withdrew their request for <card>.", on the first visit after the withdrawal;
//  - the next visit draws none, and the reader's cursor (user_prefs.withdrawn_seen_at) has moved;
//  - a withdrawal the READER made (asker = reader) never draws a line.
// On main the first leg fails: nothing reads a withdrawal.
//
// FIXTURE: it seeds and removes only its own rows (user id `wn-probe-friend`, a friendship with the reader, one withdrawn
// request, the reader's cursor reset). Scratch branch only (assertScratchBranch):
//   WN_PROBE_DATABASE_URL=postgres://... WN_PROBE_BRANCH=br-... WN_PROBE_USER=user_... PROBE_BASE=http://localhost:3291 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-withdrawn-notice.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.WN_PROBE_DATABASE_URL;
const NAMED = process.env.WN_PROBE_BRANCH;
const VIEWER = process.env.WN_PROBE_USER;
if (!TARGET || !NAMED || !VIEWER) throw new Error("set WN_PROBE_DATABASE_URL, WN_PROBE_BRANCH and WN_PROBE_USER (the scratch branch and the reader's user id)");
const sql = neon(TARGET);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-withdrawn-notice");
const FRIEND = "wn-probe-friend";
const NAME = "Wren";

const WIDTHS = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} - ${detail}`);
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
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);


/** The cards on the FRIEND's side of each seeded live trade, with the side's name: the viewer proposed, so the friend is the recipient, else the proposer. */
async function expectedCards() {
  const ids = [ID.TRADE_ACCEPTED, ID.TRADE_YOU_MARKED, ID.TRADE_THEM_MARKED, ID.TRADE_TRADED];
  return sql`select distinct c.name, case when t.proposer_user_id = ${process.env.SHEET_FIXTURE_USER} then 'viewer proposed' else 'friend proposed' end as direction
    from trades t join trade_cards tc on tc.trade_id = t.id and tc.round = t.round
      and tc.side = (case when t.proposer_user_id = ${process.env.SHEET_FIXTURE_USER} then 'recipient' else 'proposer' end)
    join cards c on c.oracle_id = tc.oracle_id
    where t.id = any(${ids}::uuid[])`;
}


async function cleanup() {
  await sql`delete from spare_requests where asker_user_id = ${FRIEND} or holder_user_id = ${FRIEND}`;
  await sql`delete from friend_links where user_id = ${FRIEND} or friend_user_id = ${FRIEND}`;
  await sql`delete from social_profiles where user_id = ${FRIEND}`;
}
async function seed(card, { byReader = false } = {}) {
  await cleanup();
  await sql`insert into social_profiles (user_id, display_name) values (${FRIEND}, ${NAME})`;
  await sql`insert into friend_links (user_id, friend_user_id) values (${VIEWER}, ${FRIEND}), (${FRIEND}, ${VIEWER})`;
  const [asker, holder] = byReader ? [VIEWER, FRIEND] : [FRIEND, VIEWER];
  await sql`insert into spare_requests (asker_user_id, holder_user_id, oracle_id, status, withdrawn_at)
    values (${asker}, ${holder}, ${card.oracle_id}, 'withdrawn', now())`;
  await sql`update user_prefs set withdrawn_seen_at = null where user_id = ${VIEWER}`;
}
const NOTICES = '[data-testid="withdrawn-notices"]';
async function lines(page) {
  await visit(page, `${BASE}/friends`);
  await shown(page, '[data-testid="requests-box"]', 60_000);
  await page.waitForTimeout(1500);
  return page.locator(`${NOTICES} li`).allTextContents();
}

const [card] = await sql`select oracle_id, name from cards order by name limit 1`;
const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.touch, isMobile: w.touch });
    const page = await context.newPage();
    await signIn(page);
    const tag = `[${w.label}]`;
    await seed(card);
    const first = await lines(page);
    report(`${tag}: the first visit after the friend's withdrawal draws one line`, first.length === 1 && first[0].includes(`${NAME} withdrew their request for ${card.name}`), JSON.stringify(first));
    if (process.env.PROBE_SHOTS) await page.locator('[data-testid="requests-box"]').screenshot({ path: `${process.env.PROBE_SHOTS}/withdrawn-notice-${w.label}.png` });
    await page.waitForTimeout(2000);
    const second = await lines(page);
    report(`${tag}: the next visit draws none`, second.length === 0, JSON.stringify(second));
    const [{ seen }] = await sql`select withdrawn_seen_at is not null as seen from user_prefs where user_id = ${VIEWER}`;
    report(`${tag}: the reader's cursor moved`, seen === true, String(seen));
    await seed(card, { byReader: true });
    const own = await lines(page);
    report(`${tag}: the reader's own withdrawal draws none`, own.length === 0, JSON.stringify(own));
    await context.close();
  }
} finally {
  await cleanup();
  await browser.close();
}
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
