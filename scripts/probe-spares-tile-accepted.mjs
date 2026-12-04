// probe:spares-tile-accepted: the friend Spares tab's tile draws ✓ Accepted for a card that sits in an accepted trade
// with THAT friend, whichever side proposed the trade (walkthrough, trade accepted-state reopen). A tile carried only the
// friend's accepted ASK before; a card agreed inside a trade drew the plain count.
//
// WHAT IT PROVES, at 390 (touch) and 1300, on Rin's Spares tab:
//  - every card the reader's accepted, traded and marked trades with Rin carry on Rin's side (both proposer directions
//    where the fixture has them) draws a tile chip with data-ask="accepted" and its press's name ends in Accepted;
//  - a Rin spare the READER said Yes to as a holder-initiated offer (OFFER_CARD, the wanter's side) draws the same chip: the
//    asks the tab reads were asker-initiated only, so an accepted offer drew the plain count (Hugh, 2026-12-04, #3627);
//  - a Rin spare in no trade and no offer draws the count chip, not an ask chip.
// On main the first leg fails: the tile reads only the asks, never the trades.
//
// FIXTURE: a scratch branch seeded by scripts/seed-trade-sheet-fixture.mts, with RIN_PUBLIC_ID and the TRADE_ACCEPTED,
// TRADE_YOU_MARKED, TRADE_THEM_MARKED and TRADE_TRADED ids exported, and SHEET_FIXTURE_USER the reader's user id:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3291 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-spares-tile-accepted.mjs
// OFFER_CARD names a Rin spare in no trade, with a spare_requests row (initiated_by 'holder', status 'yes', asker the reader,
// holder Rin, answered_at set) inserted on the scratch branch. Without it the offer leg is skipped.
// It only reads, so it reruns on the same seed.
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
const sql = neon(TARGET);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-spares-tile-accepted");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "TRADE_ACCEPTED", "TRADE_YOU_MARKED", "TRADE_THEM_MARKED", "TRADE_TRADED"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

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

const TILE = '[data-testid="spare-tile"]';
const named = (name) => `[data-testid="spare-tile-press"][aria-label*=${JSON.stringify(name)}]`;

async function tab(page, expected, tag) {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
  await page.waitForTimeout(2500);
  const total = await page.locator(TILE).count();
  const directions = [...new Set(expected.map((e) => e.direction))].join(" + ");
  report(`${tag}: the tab lists tiles and the fixture carries cards (${directions})`, total > 0 && expected.length > 0, `${total} tiles, ${expected.length} trade cards`);
  for (const { name, direction } of expected) {
    const li = page.locator(TILE).filter({ has: page.locator(named(name)) }).first();
    if ((await li.count()) === 0) {
      report(`${tag}: ${name} (${direction}) is on the tab`, false, "not listed");
      continue;
    }
    const chip = li.locator('[data-testid="spare-ask"]');
    const kind = (await chip.count()) ? await chip.first().getAttribute("data-ask") : "none";
    const label = (await li.locator('[data-testid="spare-tile-press"]').getAttribute("aria-label")) ?? "";
    report(`${tag}: ${name} (${direction}) draws ✓ Accepted`, kind === "accepted" && /, Accepted$/.test(label), `chip ${kind}, label "${label}"`);
  }
  if (process.env.PROBE_SHOTS) {
    await page.locator('[data-testid="spare-ask"]').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.PROBE_SHOTS}/spares-tab-${tag.slice(1)}.png` });
  }
  const plain = page.locator(TILE).filter({ hasNot: page.locator('[data-testid="spare-ask"]') });
  report(`${tag}: a spare in no trade keeps the count chip`, (await plain.locator('[data-testid="spare-count"]').count()) > 0, `${await plain.count()} plain tiles`);
}

const expected = await expectedCards();
if (process.env.OFFER_CARD) expected.push({ name: process.env.OFFER_CARD, direction: "offer the reader accepted" });
const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const size of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
    const page = await context.newPage();
    const tag = `@${size.width}`;
    try {
      await signIn(page);
      await tab(page, expected, tag);
    } catch (error) {
      console.error(`${tag}:`, error.message);
      failures += 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
