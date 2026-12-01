// probe:trade-many-cards — many cards on one side of the trade box (friend trades addendum "many cards on one
// side"), pressed for real at 320 and 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click:
//  - a side holding 15 cards draws whole cards (every card the same width, 64px under 768 where two fit, narrower
//    only where two cannot) and ends its row in a "+N" tile: no card is squeezed and the row never scrolls sideways (C0, C1).
//  - the tile opens ONE list under the two cells, holding every card of its side; pressing the other side's tile
//    swaps the list rather than adding one; "Show fewer" closes it (C2).
//  - a read state (an offer, a traded trade) draws no ×; the composing box (Counter) draws one per row, and pressing
//    it takes that card out of the side: the row goes, the side's total drops by one (C5).
//  - nothing is wider than the page with the list open.
// On main none of this exists (no tile, no list, no ×; cards shrink in a flex row), so every leg fails there.
//
// FIXTURE: a scratch branch made from local-dev, seeded by `pnpm tsx scripts/seed-trade-many-cards-fixture.mts`
// (Wen's open offer holds 15 and 9 cards; Xia's traded trade 12 and 6), its WEN_PUBLIC_ID, XIA_PUBLIC_ID,
// TRADE_THEIRS and TRADE_TRADED lines exported:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3593 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-many-cards.mjs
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
const [{ branch }] = await neon(TARGET)`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-trade-many-cards");
const ID = Object.fromEntries(["WEN_PUBLIC_ID","XIA_PUBLIC_ID","TRADE_THEIRS","TRADE_TRADED"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const WIDTHS = [{ width: 320, height: 640, touch: true }, { width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }];
const SHEET = '[data-testid="trade-sheet"]';
const PICKER = '[data-testid="trade-picker"]';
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
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
const gone = (page, selector, timeout = 10_000) => page.locator(selector).first().waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const count = (page, selector) => page.locator(selector).count();

const open = async (page, friend, trade) => {
  await visit(page, `${BASE}/friends/${ID[`${friend}_PUBLIC_ID`]}/spares?trade=${ID[trade]}`);
  return shown(page, SHEET, 60_000);
};
const side = (page, which) => page.locator(`${SHEET} [data-testid="trade-side-${which}"]`);
const widths = (page, which) => side(page, which).locator('[data-testid="trade-card"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
const rowFits = (page, which) => side(page, which).locator('[data-testid="trade-card-row"]').evaluate((e) => e.scrollWidth - e.clientWidth);
const pageWide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const tileN = async (page, which) => {
  const text = await side(page, which).locator('[data-testid="trade-more"]').first().innerText();
  return Number(text.replace(/\D+/g, ""));
};

async function boxLegs(page, touch, tag, kind) {
  for (const [which, total] of kind.sides) {
    const w = await widths(page, which);
    const want = touch ? (page.viewportSize().width < 340 ? 50 : 64) : 78;
    const even = w.length > 0 && w.every((x) => x === w[0]);
    report(`${tag} ${kind.name}/${which}: whole cards, none squeezed`, even && w[0] >= want && w[0] <= (touch ? 64 : 78), `${w.length} cards at ${w.join(",")}px (want >= ${want})`);
    const shown_ = w.length, n = await tileN(page, which);
    report(`${tag} ${kind.name}/${which}: a +N tile finishes the row`, n > 0 && shown_ + n === total, `${shown_} drawn + ${n} = ${total}`);
    report(`${tag} ${kind.name}/${which}: the row does not scroll sideways`, (await rowFits(page, which)) <= 0, `overflow ${await rowFits(page, which)}px`);
  }
  const [first, second] = kind.sides;
  await press(page, touch, side(page, first[0]).locator('[data-testid="trade-more"]'));
  const opened = await shown(page, '[data-testid="trade-list"]', 5000);
  const rows = await count(page, `${SHEET} [data-testid="trade-list-row"]`);
  report(`${tag} ${kind.name}: the tile opens one list holding every card`, opened && rows === first[1], `${rows} of ${first[1]} rows`);
  report(`${tag} ${kind.name}: the tile reads expanded`, (await side(page, first[0]).locator('[data-testid="trade-more"]').getAttribute("aria-expanded")) === "true", "aria-expanded");
  const removes = await count(page, `${SHEET} [data-testid="trade-remove"]`);
  report(`${tag} ${kind.name}: × ${kind.composing ? "on every row" : "nowhere"}`, removes === (kind.composing ? rows : 0), `${removes} of ${rows} rows`);
  report(`${tag} ${kind.name}: nothing wider than the page`, (await pageWide(page)) <= 0, `overflow ${await pageWide(page)}px`);
  await press(page, touch, side(page, second[0]).locator('[data-testid="trade-more"]'));
  await page.waitForTimeout(200);
  const lists = await count(page, '[data-testid="trade-list"]');
  const rows2 = await count(page, `${SHEET} [data-testid="trade-list-row"]`);
  report(`${tag} ${kind.name}: the other tile swaps the list, never adds one`, lists === 1 && rows2 === second[1], `${lists} list, ${rows2} rows`);
  if (kind.composing) {
    // A card the counter takes out of the offer stays in the list as Taken out (its row loses its ×); the side's price total drops.
    const totalOf = async () => Number((await side(page, second[0]).locator('[data-testid="trade-total"]').innerText()).replace(/\D+/g, ""));
    const name = (await page.locator(`${SHEET} [data-testid="trade-list-row"]`).first().innerText()).split("\n")[0];
    const before = { total: await totalOf(), crosses: await count(page, `${SHEET} [data-testid="trade-remove"]`) };
    await press(page, touch, page.locator(`${SHEET} [data-testid="trade-remove"]`).first());
    await page.waitForTimeout(300);
    const after = { total: await totalOf(), crosses: await count(page, `${SHEET} [data-testid="trade-remove"]`) };
    const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? "");
    report(`${tag} ${kind.name}: focus moves to the next × after a take-out`, focused === "trade-remove", `focus on "${focused}"`);
    report(`${tag} ${kind.name}: × takes the card out of its side`, after.total < before.total && after.crosses === before.crosses - 1, `total ${before.total} to ${after.total}, × ${before.crosses} to ${after.crosses}, took "${name}"`);
  }
  await press(page, touch, page.locator('[data-testid="trade-list-close"]'));
  report(`${tag} ${kind.name}: Show fewer closes the list`, await gone(page, '[data-testid="trade-list"]', 3000), "closed");
}

async function run(page, touch, tag) {
  report(`${tag}: Wen's offer opens`, await open(page, "WEN", "TRADE_THEIRS"), "sheet");
  await boxLegs(page, touch, tag, { name: "offer", composing: false, sides: [["them", 15], ["you", 9]] });
  await press(page, touch, page.locator('[data-testid="trade-counter"]'));
  await shown(page, PICKER);
  await boxLegs(page, touch, tag, { name: "counter", composing: true, sides: [["them", 15], ["you", 9]] });
  report(`${tag}: Xia's traded trade opens`, await open(page, "XIA", "TRADE_TRADED"), "sheet");
  await boxLegs(page, touch, tag, { name: "traded", composing: false, sides: [["them", 12], ["you", 6]] });
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const size of WIDTHS) {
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
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
