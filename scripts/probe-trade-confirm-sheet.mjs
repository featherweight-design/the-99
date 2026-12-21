// probe:trade-confirm-sheet — the trade confirm (handoff `design_handoff_the99_friend_trades/addendum-trade-confirm`,
// C1 to C6, C10) does what it says, at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click at the control's centre, one width per run (it writes; reseed between):
//  - C1: the Mark traded press that makes the trade Traded opens the confirm sheet at once (phone: the trade sheet's press;
//    desktop: the trade row's press), listing +1 and −1 cards.
//  - C4: Not now writes nothing; Escape writes nothing (no ledger entry, no confirmed mark).
//  - C10: the Traded trade sheet's foot draws an Update collection press; it closes the trade sheet and opens the confirm.
//  - C4/C6: Confirm writes the entry, closes the sheet and draws the receipt toast with Undo.
//  - C6: Undo reverts the entry in place (Undone toast, no action), and the foot offers Update collection again.
//  - confirm previews (addendum-confirm-previews): each line is a 63:88 card tile, 3 columns phone / 4 desktop, "SET · #N", "No set listed" for a name-only holding (seed: Y[2], R[2]), spoken whole, the foot note pinned, the sheet held at 52px under the top (phone) / min(640px, 85dvh) (desktop).
//  - nothing wider than the page with the sheet open.
// On main none of this exists (no confirm sheet, no Update press), so every leg fails there.
//
// FIXTURE: a SCRATCH branch seeded by scripts/seed-trade-sheet-fixture.mts with migration 0290 applied, its printed ids
// exported (RIN_PUBLIC_ID, TRADE_THEM_MARKED, TRADE_TRADED), SHEET_FIXTURE_USER the reader's user id, and a dev server on
// that branch. PROBE_WIDTH is phone or desktop. It refuses any branch but the one named:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_WIDTH=phone PROBE_BASE=http://localhost:3517 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-confirm-sheet.mjs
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
assertScratchBranch(branch, "probe-trade-confirm-sheet");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "TRADE_THEM_MARKED", "TRADE_TRADED", "SHEET_FIXTURE_USER"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const ALL = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
const WIDTHS = ALL.filter((w) => w.label === process.env.PROBE_WIDTH);
if (WIDTHS.length !== 1) throw new Error("set PROBE_WIDTH to phone or desktop");
const SHEET = '[data-testid="trade-sheet"]';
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
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
const gone = (page, selector, timeout = 10_000) => page.locator(selector).first().waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const count = (page, selector) => page.locator(selector).count();

const land = async (page, trade) => {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares?trade=${ID[trade]}`);
  return shown(page, SHEET, 60_000);
};
const tab = async (page) => {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
};
/** What the database holds for the trade: the reader's confirmed mark and the reader's trade ledger entries. */
async function written(trade) {
  const [t] = await q`select (proposer_confirmed_at is not null or recipient_confirmed_at is not null) as confirmed from trades where id = ${ID[trade]}`;
  const [h] = await q`select count(*)::int as n from collection_history where user_id = ${ID.SHEET_FIXTURE_USER} and kind = 'trade' and reverted_by is null`;
  return { confirmed: t?.confirmed === true, entries: h?.n ?? 0 };
}
// PROBE_SHOT_DIR set: photograph the sheet and the receipt (a stand-in for a contact sheet; the probe writes nothing else).
const shot = (page, name) => (process.env.PROBE_SHOT_DIR ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.PROBE_SHOT_DIR}/${name}.png` })) : Promise.resolve());
const lines = (page, sign) => page.locator(`${CONFIRM} [data-testid="trade-confirm-line"][data-sign="${sign}"]`).count();

async function run(page, touch, tag) {
  const base = await written("TRADE_THEM_MARKED");
  // A run starts from a fresh seed: an unconfirmed trade. A leftover from a failed run would fail on the Mark press, not on its cause.
  report(`${tag}: starts from a fresh seed`, !base.confirmed && base.entries >= 0, `confirmed ${base.confirmed}`);

  // C1: the press that completes the trade opens the confirm.
  if (touch) {
    await land(page, "TRADE_THEM_MARKED");
    await press(page, touch, page.locator('[data-testid="trade-mark"]'));
  } else {
    await tab(page);
    await press(page, touch, page.locator('[data-testid="trade-row"][data-row-state="themMarked"] [data-testid="trade-row-mark"]'));
  }
  const opened = await shown(page, CONFIRM, 30_000) && await shown(page, `${CONFIRM} [data-testid="trade-confirm-line"]`, 30_000);
  const adds = opened ? await lines(page, "plus") : 0, removes = opened ? await lines(page, "minus") : 0;
  report(`${tag}: the Mark traded that completes the trade opens the confirm`, opened && adds + removes > 0, `sheet ${opened}, +${adds} −${removes}`);
  // Each line is a 63:88 card tile (confirm previews, L1-L6): the image, the name, "RIX · #130", the sign. A name-only holding
  // draws "No set listed"; a foil or etched holding draws the silent foil mark; a missing image draws the name in a well.
  const L = `${CONFIRM} [data-testid="trade-confirm-line"]`;
  const subs = await page.locator(`${L} span.font-mono > span.truncate`).allTextContents();
  const bare = subs.filter((x) => /·\s*#\s*·/.test(x) || x.trim().startsWith("·") || x.trim() === "");
  const noSet = subs.filter((x) => x.trim() === "No set listed").length;
  const shortOk = subs.filter((x) => /^[A-Z0-9]{2,6} · #\S+$/.test(x.trim())).length;
  report(`${tag}: tiles read "SET · #N", a name-only holding "No set listed", never "· # ·"`, bare.length === 0 && noSet >= 1 && shortOk >= 1, `bare ${bare.length}, no-set ${noSet}, set+number ${shortOk}`);
  const tiles = await page.locator(L).evaluateAll((els) => els.map((e) => {
    const card = e.querySelector("span[aria-hidden] > span");
    const r = card ? card.getBoundingClientRect() : { width: 0, height: 0 };
    return { ratio: r.height ? r.width / r.height : 0, w: r.width, img: !!e.querySelector("img"), well: card ? card.textContent.trim().length > 0 : false, spoken: e.querySelector(".sr-only")?.textContent ?? "", foil: !!e.querySelector("[data-foil-mark], svg") };
  }));
  const ratioOk = tiles.every((x) => Math.abs(x.ratio - 63 / 88) < 0.02 && x.w <= 110);
  report(`${tag}: every tile is a 63:88 card, 109px at most`, tiles.length > 0 && ratioOk, `tiles ${tiles.length}, widths ${tiles.map((x) => Math.round(x.w)).join(",")}`);
  const noArt = tiles.filter((x) => !x.img && !x.well).length;
  report(`${tag}: every tile draws its image or a named well`, noArt === 0, `tiles with neither ${noArt}`);
  const spokenOk = tiles.every((x) => /, (add|remove) one copy$/.test(x.spoken));
  report(`${tag}: each tile is spoken whole ("name, set, finish, add one copy")`, spokenOk, tiles.map((x) => x.spoken).slice(0, 2).join(" | "));
  // A foil or etched tile draws the silent foil glint (and says its finish); a nonfoil tile draws none.
  const foilTiles = tiles.filter((x) => /, (foil|etched foil|etched), /.test(x.spoken));
  const plainFoil = tiles.filter((x) => !/, (foil|etched foil|etched), /.test(x.spoken) && x.foil);
  report(`${tag}: foil and etched tiles draw the glint, nonfoil tiles none`, foilTiles.length >= 1 && foilTiles.every((x) => x.foil) && plainFoil.length === 0, `foil tiles ${foilTiles.length}, glint-less ${foilTiles.filter((x) => !x.foil).length}, stray glints ${plainFoil.length}`);
  const cols = await page.locator(`${CONFIRM} ul`).first().evaluate((u) => getComputedStyle(u).gridTemplateColumns.split(" ").length);
  report(`${tag}: ${touch ? "three" : "four"} columns`, cols === (touch ? 3 : 4), `columns ${cols}`);
  const footText = await page.locator('[data-testid="trade-confirm-not-now"]').evaluate((b) => b.parentElement?.parentElement?.textContent ?? "");
  report(`${tag}: "Only your collection changes." sits in the pinned foot`, footText.includes("Only your collection changes."), `foot text ${footText.slice(0, 60)}`);
  // Pinned head and foot: with the body scrolled to its end the foot's Confirm stays inside the window and the head stays at the top.
  await page.waitForTimeout(900); // the sheet slides in; measure it at rest
  const pin = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="trade-confirm"]')?.closest('[role="dialog"]'); if (!d) return null;
    const body = [...d.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY === "auto");
    const dr = d.getBoundingClientRect();
    return { scrolls: !!body, top: dr.top, bottom: dr.bottom, vh: innerHeight, vw: innerWidth };
  });
  // Many cards: the body scrolls between the pinned head and foot; at the end the foot's Confirm is still inside the window.
  const pinned = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="trade-confirm"]')?.closest('[role="dialog"]'); if (!d) return null;
    const body = [...d.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY === "auto");
    if (!body) return { scrolls: false };
    const head = d.querySelector("h2, [data-testid=\"modal-head\"]")?.getBoundingClientRect().top ?? 0;
    body.scrollTop = body.scrollHeight;
    const go = document.querySelector('[data-testid="trade-confirm-go"]').getBoundingClientRect();
    const head2 = d.querySelector("h2, [data-testid=\"modal-head\"]")?.getBoundingClientRect().top ?? 0;
    body.scrollTop = 0;
    return { scrolls: true, goBottom: go.bottom, vh: innerHeight, headStill: Math.abs(head - head2) < 1 };
  });
  report(`${tag}: many cards scroll between a pinned head and foot`, !!pinned && pinned.scrolls && pinned.goBottom <= pinned.vh && pinned.headStill, JSON.stringify(pinned));
  report(`${tag}: the sheet holds its height (52px under the top phone, min(640px, 85dvh) desktop)`, !!pin && (touch ? Math.abs(pin.top - 52) <= 1 : Math.abs(pin.bottom - pin.top - Math.min(640, pin.vh * 0.85)) <= 1) && pin.bottom <= pin.vh + 1, JSON.stringify(pin));
  await shot(page, `${tag}-confirm-sheet`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page with the confirm open`, wide <= 0, `overflow ${wide}px`);

  // C4: Not now, then Escape, then the ✕ write nothing.
  await press(page, touch, page.locator('[data-testid="trade-confirm-not-now"]'));
  const closedA = await gone(page, CONFIRM);
  report(`${tag}: Not now closes the confirm`, closedA, `closed ${closedA}`);
  const afterNotNow = await written("TRADE_THEM_MARKED");
  report(`${tag}: Not now writes nothing`, !afterNotNow.confirmed && afterNotNow.entries === base.entries, `confirmed ${afterNotNow.confirmed}, entries ${afterNotNow.entries}`);

  // C10: the Traded trade sheet's foot.
  await land(page, "TRADE_THEM_MARKED");
  const foot = page.locator('[data-testid="trade-update"]');
  report(`${tag}: the Traded sheet's foot draws Update collection`, await shown(page, '[data-testid="trade-update"]', 30_000), "press shown");
  await press(page, touch, foot);
  const reopened = await shown(page, CONFIRM, 30_000);
  const sheetClosed = await gone(page, SHEET, 5000);
  report(`${tag}: Update collection closes the trade sheet and opens the confirm`, reopened && sheetClosed, `confirm ${reopened}, trade sheet closed ${sheetClosed}`);
  await page.keyboard.press("Escape");
  const escaped = await gone(page, CONFIRM);
  const afterEsc = await written("TRADE_THEM_MARKED");
  report(`${tag}: Escape closes the confirm and writes nothing`, escaped && !afterEsc.confirmed && afterEsc.entries === base.entries, `closed ${escaped}, confirmed ${afterEsc.confirmed}`);

  // C4/C6: Confirm, the receipt, Undo.
  await land(page, "TRADE_THEM_MARKED");
  await press(page, touch, page.locator('[data-testid="trade-update"]'));
  await shown(page, `${CONFIRM} [data-testid="trade-confirm-line"]`, 30_000);
  await press(page, touch, page.locator('[data-testid="trade-confirm-go"]'));
  const receipt = await shown(page, '[data-testid="trade-confirm-undo"]', 30_000);
  const sheetGone = await gone(page, CONFIRM, 5000);
  await shot(page, `${tag}-receipt`);
  const afterGo = await written("TRADE_THEM_MARKED");
  report(`${tag}: Confirm writes the entry and draws the receipt with Undo`, receipt && sheetGone && afterGo.confirmed && afterGo.entries === base.entries + 1,
    `undo ${receipt}, sheet closed ${sheetGone}, confirmed ${afterGo.confirmed}, entries ${afterGo.entries - base.entries}`);
  await press(page, touch, page.locator('[data-testid="trade-confirm-undo"]'));
  const undone = await gone(page, '[data-testid="trade-confirm-undo"]', 30_000);
  const afterUndo = await written("TRADE_THEM_MARKED");
  report(`${tag}: Undo reverts the entry in place`, undone && !afterUndo.confirmed && afterUndo.entries === base.entries, `undo gone ${undone}, confirmed ${afterUndo.confirmed}, entries ${afterUndo.entries - base.entries}`);
  await land(page, "TRADE_THEM_MARKED");
  report(`${tag}: after Undo the foot offers Update collection again`, await shown(page, '[data-testid="trade-update"]', 30_000), "press shown");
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
