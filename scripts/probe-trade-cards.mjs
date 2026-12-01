// probe:trade-cards: every card on the trade sheet opens its details over the sheet, the sheet's pill reading
// `← Back to trade`, and closing the card returns to the trade with its state kept. Pressed for real at 390 (touch) and 1300:
// a thumbnail in each column, a row of the "+N" expanded list (the list stays open after the card closes), and in the
// counter the art of a picker tile (the select press still ticks, and a ticked card stays ticked after the card closes).
// On main none of these cards is a press. Writes nothing.
//
// FIXTURE: a scratch branch made from local-dev, seeded by scripts/seed-trade-many-cards-fixture.mts (see probe-trade-many-cards),
// with TRADES_PROBE_DATABASE_URL, TRADES_PROBE_BRANCH, WEN_PUBLIC_ID and TRADE_THEIRS exported, the dev server on that branch:
//   PROBE_BASE=http://localhost:3398 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app node scripts/probe-trade-cards.mjs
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
assertScratchBranch(branch, "probe-trade-cards");
const ID = Object.fromEntries(["WEN_PUBLIC_ID","TRADE_THEIRS"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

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


const WIDTHS = [{ label: "390", width: 390, height: 844, touch: true }, { label: "1300", width: 1300, height: 900, touch: false }];
const SHEET = '[data-testid="trade-sheet"]';
const CARD = '[aria-labelledby="card-modal-title"]';
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? "  ok  " : " FAIL "} ${what}`); if (!ok) failures += 1; };
const pillOf = (page) => page.locator('[data-testid^="card-modal-back"]:visible').first();
const side = (page, which) => page.locator(`${SHEET} [data-testid="trade-side-${which}"]`);

/** Presses `target`, expects the card details over the sheet with the `← Back to trade` pill, closes by the pill, expects the sheet back. */
async function cardLeg(page, touch, vp, what, target, kept) {
  await press(page, touch, target);
  const opened = await shown(page, CARD, 20_000);
  check(opened, `${vp}: ${what} opens the card details`);
  if (!opened) return;
  check((await page.locator(SHEET).count()) >= 1, `${vp}: ${what}: the trade sheet is still under the card`);
  const text = ((await pillOf(page).innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
  check(/^←\s?Back to trade$/.test(text), `${vp}: ${what}: the pill reads "← Back to trade" (read "${text}")`);
  if (process.env.PROBE_SHOTS) await calm(page).then(() => page.waitForTimeout(500)).then(() => page.screenshot({ path: `${process.env.PROBE_SHOTS}/trade-cards-${vp}-${what.replace(/\W+/g, "-")}.png` }));
  await press(page, touch, pillOf(page));
  check(await gone(page, CARD, 10_000), `${vp}: ${what}: the pill closes the card`);
  check(await shown(page, SHEET, 5000), `${vp}: ${what}: the trade is back`);
  await kept?.();
}

async function run(page, touch, vp) {
  await visit(page, `${BASE}/friends/${ID.WEN_PUBLIC_ID}/spares?trade=${ID.TRADE_THEIRS}`);
  check(await shown(page, SHEET, 60_000), `${vp}: Wen's offer opens`);
  await page.waitForTimeout(800);
  for (const which of ["them", "you"]) {
    await cardLeg(page, touch, vp, `a ${which} thumbnail`, side(page, which).locator('[data-testid="trade-card"] button').first());
  }
  // The "+N" list: a row's thumbnail opens its card, and the list is still open after it closes.
  await press(page, touch, side(page, "you").locator('[data-testid="trade-more"]'));
  check(await shown(page, '[data-testid="trade-list"]', 5000), `${vp}: the list opens`);
  const rows = await page.locator(`${SHEET} [data-testid="trade-list-row"]`).count();
  await cardLeg(page, touch, vp, "a list row", page.locator(`${SHEET} [data-testid="trade-list-row"] button`).nth(1), async () => {
    check((await page.locator('[data-testid="trade-list"]').count()) === 1 && (await page.locator(`${SHEET} [data-testid="trade-list-row"]`).count()) === rows, `${vp}: the list is still open with its ${rows} rows`);
  });
  await press(page, touch, page.locator('[data-testid="trade-list-close"]'));
  // Counter: a picker tile's art opens its card; the tick still ticks and a ticked card stays ticked.
  await press(page, touch, page.locator('[data-testid="trade-counter"]'));
  check(await shown(page, '[data-testid="trade-picker"]'), `${vp}: the counter's picker opens`);
  const tile = page.locator('[data-testid="trade-pick-tile"]').first();
  const tick = tile.locator('[data-testid="trade-pick-press"]');
  const before = await tick.getAttribute("aria-pressed");
  await press(page, touch, tick);
  await page.waitForTimeout(300);
  const after = await tick.getAttribute("aria-pressed");
  check(before !== after, `${vp}: the tick still toggles (${before} to ${after})`);
  await cardLeg(page, touch, vp, "a picker tile's art", tile.locator('button:not([data-testid="trade-pick-press"])').first(), async () => {
    check((await tick.getAttribute("aria-pressed")) === after, `${vp}: the ticked card stays ticked after the card closes`);
  });
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const size of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
    const page = await context.newPage();
    try {
      await signIn(page);
      await run(page, size.touch, size.label);
    } catch (error) {
      check(false, `${size.label}: ${error.message}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall checks passed");
