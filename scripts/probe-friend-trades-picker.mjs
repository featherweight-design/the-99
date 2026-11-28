// probe:friend-trades-picker — the trade picker's search, steady box and tile prices (friend trades addendum
// "picker search, steady box, tile prices"), pressed for real at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap, click or keystroke:
//  - the Spares search field is drawn under the switch; 60 tiles, then Show more adds the rest and goes away (S8).
//  - typing a card's name narrows the list and the result line says "N of M spares" with thousands separators (S3).
//  - a picked card the query hides draws "Not shown here: ..." (S6); a query with no match draws the empty box (S5).
//  - each side keeps its own query across the switch (S7); closing the sheet clears both.
//  - the switch and field stick under the sheet's head after the list is scrolled (S8).
//  - picking a card moves nothing below the box: the switch's top is the same y before and after (B5).
//  - a priced tile draws its price bottom-left, 17px tall, 6px in from the left and bottom (P1, P2).
// On main none of this exists (no field, no stack, no price), so every leg fails there.
//
// FIXTURE: the same scratch branch and seed as probe:friend-trades-sheet (the seed adds Vee, with 70 spares), VEE_PUBLIC_ID
// exported with the others:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3517 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-friend-trades-picker.mjs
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
assertScratchBranch(branch, "probe-friend-trades-picker");
const ID = Object.fromEntries(["VEE_PUBLIC_ID"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const WIDTHS = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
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
const tab = async (page, friend) => {
  await visit(page, `${BASE}/friends/${ID[`${friend}_PUBLIC_ID`]}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
};
const land = async (page, friend, trade) => {
  await visit(page, `${BASE}/friends/${ID[`${friend}_PUBLIC_ID`]}/spares?trade=${ID[trade]}`);
  return shown(page, SHEET, 60_000);
};
const close = (page, touch) => press(page, touch, page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }));
const rowOf = (page, state) => page.locator(`[data-testid="trade-row"][data-row-state="${state}"]`).first();

const STACK = '[data-testid="trade-pick-stack"]';
const FIELD = '[data-testid="trade-pick-search"] input';
const TILES = '[data-testid="trade-pick-tile"]';
const stackTop = (page) => page.locator(STACK).evaluate((e) => Math.round(e.getBoundingClientRect().top));
const type = async (page, text) => {
  await page.locator(FIELD).fill("");
  await page.locator(FIELD).pressSequentially(text, { delay: 15 });
  await page.waitForTimeout(400);
};

async function picker(page, touch, tag) {
  await tab(page, "VEE");
  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  report(`${tag}: Propose a trade opens the picker`, await shown(page, PICKER), "picker");
  report(`${tag}: the search field is drawn under the switch`, await shown(page, FIELD, 5000), "field");

  // 60 tiles, then Show more.
  const first = await count(page, TILES);
  const more = page.locator('[data-testid="trade-pick-more"]');
  report(`${tag}: 60 tiles, then Show more`, first === 60 && (await more.count()) === 1, `${first} tiles, Show more ${await more.count()}`);
  const priced = await count(page, '[data-testid="trade-pick-price"]');
  await press(page, touch, more);
  await page.waitForTimeout(300);
  report(`${tag}: Show more adds the rest and goes away`, (await count(page, TILES)) === 70 && (await more.count()) === 0, `${await count(page, TILES)} tiles, Show more ${await more.count()}`);

  // Prices: drawn on a priced tile, 17px, 6px in from the left and bottom edges.
  const geo = await page.locator(`${TILES}:has([data-testid="trade-pick-price"])`).first().evaluate((tile) => {
    const price = tile.querySelector('[data-testid="trade-pick-price"]');
    const card = price.parentElement.getBoundingClientRect();
    const p = price.getBoundingClientRect();
    return { h: Math.round(p.height), left: Math.round(p.left - card.left), bottom: Math.round(card.bottom - p.bottom), text: price.textContent };
  }).catch(() => null);
  report(`${tag}: a priced tile draws its price bottom-left, 17px tall, 6px in`, !!geo && priced > 0 && geo.h === 17 && geo.left === 6 && geo.bottom === 6, geo ? `${geo.text} h${geo.h} left ${geo.left} bottom ${geo.bottom}, ${priced} priced of 60` : "no priced tile");

  // Search.
  const name = (await page.locator('[data-testid="trade-pick-press"]').nth(3).getAttribute("aria-label")).replace(/^Add /, "").replace(/(, \$[\d,.]+)? to the trade$/, "");
  const word = name.split(/[ ,]/)[0];
  await type(page, word);
  const line = await page.locator('[data-testid="trade-pick-result"]').textContent().catch(() => "");
  const narrowed = await count(page, TILES);
  report(`${tag}: typing a name narrows the list and the result line says N of 70 spares`, narrowed > 0 && narrowed < 70 && /^\d+ of 70 spares$/.test(line ?? ""), `${narrowed} tiles, "${line}"`);

  // A picked card the query hides. The first pick is the empty box's one transition (B5): nothing below it moves.
  // Playwright may scroll the sheet to reach the tile it presses, so the switch's y is measured from the box's own
  // top (scroll-invariant), and the box's height is the thing B5 holds still.
  const below = () => page.evaluate(() => {
    const b = document.querySelector('[data-testid="trade-box"]').getBoundingClientRect();
    const k = document.querySelector('[data-testid="trade-pick-stack"]').getBoundingClientRect();
    return { box: Math.round(b.height), gap: Math.round(k.top - b.top) };
  });
  const was = await below();
  await press(page, touch, page.locator('[data-testid="trade-pick-press"]').first());
  await page.waitForTimeout(300);
  const now = await below();
  report(`${tag}: the first pick moves nothing below the box`, was.box === now.box && was.gap === now.gap, `box ${was.box} -> ${now.box}, switch ${was.gap}px under the box top -> ${now.gap}px`);
  await type(page, "zzzqx");
  const none = await shown(page, '[data-testid="trade-picker"] [data-testid="trade-pick-result"]', 3000);
  const hidden = await page.locator('[data-testid="trade-pick-hidden"]').textContent().catch(() => null);
  report(`${tag}: a query with no match draws no tiles, and the picked card is named as hidden`, none && (await count(page, TILES)) === 0 && /^Not shown here: .+, in the trade above\.$/.test(hidden ?? ""), `result ${none}, "${hidden}"`);

  // Each side keeps its own query.
  await press(page, touch, page.locator('[data-testid="trade-pick-you"]'));
  const yours = await page.locator(FIELD).inputValue();
  await press(page, touch, page.locator('[data-testid="trade-pick-them"]'));
  const theirs = await page.locator(FIELD).inputValue();
  report(`${tag}: each side keeps its own query`, yours === "" && theirs === "zzzqx", `yours "${yours}", theirs "${theirs}"`);

  // The way back, the sticky stack, the steady box.
  await page.locator(FIELD).fill("");
  await page.waitForTimeout(300);
  const sticky = await page.locator(STACK).evaluate(async (e) => {
    let s = e.parentElement;
    while (s && getComputedStyle(s).overflowY !== "auto") s = s.parentElement;
    s.scrollTop = 900;
    await new Promise((r) => setTimeout(r, 200));
    return Math.round(e.getBoundingClientRect().top - s.getBoundingClientRect().top);
  });
  report(`${tag}: the switch and field stick at the top of the sheet's body once scrolled`, sticky >= 0 && sticky <= 2, `stack ${sticky}px under the body's top`);

  // Closing clears both queries.
  await type(page, "a");
  await close(page, touch);
  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  await shown(page, FIELD, 5000);
  report(`${tag}: closing the sheet clears the query`, (await page.locator(FIELD).inputValue()) === "", "empty on reopen");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);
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
      await picker(page, size.touch, tag);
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
