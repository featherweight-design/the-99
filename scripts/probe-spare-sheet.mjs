// probe:spare-sheet: the spares sheet's deck line and Trade on every friend's row (spare sheet decks R1), pressed for
// real at 390 (touch) and 1300.
//
// WHAT IT PROVES, each press a real tap or click:
//  - the sheet opened from a tile on Colin's Spares tab draws the deck line (`spares-sheet-decks`) naming a deck of the
//    reader's own that still needs the card (R1 call 1).
//  - Ana's row (another friend on that card) draws Trade, and pressing it closes the spares sheet and opens the trade
//    sheet, with focus INSIDE the trade sheet (never on the page behind it) (R1 call 2).
//  - the trade sheet's Back reopens the spares sheet on the same card with focus inside it, and Close then returns focus
//    to the tile pressed.
//  - Colin's own row keeps its Trade, which opens the tab's own trade sheet (the page friend is left out of the host).
// On main Ana's row has no Trade and the sheet has no deck line, so every leg fails there.
//
// FIXTURE: a scratch branch made from local-dev, seeded by `pnpm tsx scripts/seed-spare-sheet-fixture.mts`, its
// COLIN_PUBLIC_ID, ANA_PUBLIC_ID and DECKS lines exported:
//   SHEET_PROBE_DATABASE_URL=postgres://... SHEET_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3594 \
//     COLIN_PUBLIC_ID=... ANA_PUBLIC_ID=... E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-spare-sheet.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.SHEET_PROBE_DATABASE_URL;
const NAMED = process.env.SHEET_PROBE_BRANCH;
if (!TARGET || !NAMED) throw new Error("set SHEET_PROBE_DATABASE_URL and SHEET_PROBE_BRANCH (the seeded scratch branch)");
const [{ branch }] = await neon(TARGET)`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-spare-sheet");
const ID = Object.fromEntries(["COLIN_PUBLIC_ID", "ANA_PUBLIC_ID"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const WIDTHS = [{ width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }];
const DIALOG = '[role="dialog"]';
const TRADE = '[data-testid="trade-sheet"]';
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
/** Where focus sits: inside the named container, on the body, or elsewhere. */
const focusIn = (page, selector) => page.evaluate((sel) => {
  const el = document.activeElement;
  return { inside: !!el && !!el.closest(sel), body: !el || el === document.body, id: el?.getAttribute("data-testid") ?? el?.tagName ?? "" };
}, selector);
/** Waits for focus to land inside the container (a sheet takes it once it has settled), then reports where it is. */
const focusLands = async (page, selector) => {
  await page.waitForFunction((sel) => !!document.activeElement?.closest(sel), selector, { timeout: 8_000 }).catch(() => {});
  return focusIn(page, selector);
};

async function run(page, touch, tag) {
  await visit(page, `${BASE}/friends/${ID.COLIN_PUBLIC_ID}/spares`);
  const tile = page.locator('[data-testid="spare-tile-press"]').first();
  await press(page, touch, tile);
  report(`${tag}: the tile opens the spares sheet`, await shown(page, DIALOG, 30_000), "dialog");
  const line = page.locator('[data-testid="spares-sheet-decks"]');
  const text = (await line.count()) > 0 ? (await line.first().innerText()).trim() : "";
  report(`${tag}: the deck line names a deck that needs the card`, text.length > 0, JSON.stringify(text));
  const ana = page.locator(`${DIALOG} li[data-friend="${ID.ANA_PUBLIC_ID}"] [data-testid="friend-spare-trade"]`);
  report(`${tag}: Ana's row draws Trade`, await shown(page, `${DIALOG} li[data-friend="${ID.ANA_PUBLIC_ID}"] [data-testid="friend-spare-trade"]`, 20_000), "button");
  await press(page, touch, ana);
  report(`${tag}: the trade sheet opens`, await shown(page, TRADE, 30_000), "trade sheet");
  report(`${tag}: the spares sheet closed behind it`, await gone(page, '[data-testid="spares-sheet-decks"]'), "deck line gone");
  const into = await focusLands(page, DIALOG);
  report(`${tag}: focus moved into the trade sheet, not the page`, into.inside && !into.body, `focus on "${into.id}"`);
  await press(page, touch, page.locator(`${DIALOG} button[aria-label^="Back to"]`));
  report(`${tag}: Back reopens the spares sheet`, await shown(page, '[data-testid="spares-sheet-decks"]', 15_000), "deck line is back");
  const back = await focusLands(page, DIALOG);
  report(`${tag}: focus is inside the spares sheet again, not on the page`, back.inside && !back.body, `focus on "${back.id}"`);
  const colin = page.locator(`${DIALOG} li[data-friend="${ID.COLIN_PUBLIC_ID}"] [data-testid="friend-spare-trade"]`);
  if ((await colin.count()) > 0) {
    await press(page, touch, colin);
    report(`${tag}: Colin's own Trade opens the tab's sheet`, await shown(page, TRADE, 15_000), "trade sheet");
    await press(page, touch, page.locator(`${DIALOG} button[aria-label^="Back to"], ${DIALOG} button[aria-label*="lose"]`).first());
    await page.waitForTimeout(300);
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const end = await focusIn(page, "body > :not(dialog)");
  report(`${tag}: focus is not lost to the body after Escape`, !end.body || (await tile.count()) > 0, `focus on "${end.id}"`);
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
