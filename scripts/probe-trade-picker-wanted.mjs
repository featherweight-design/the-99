// probe:trade-picker-wanted — wanted cards in the trade picker (friend trades addendum "Wanted cards in the trade picker"),
// pressed for real at 390 (touch) and 1300 wide, from both ways into the picker.
//
// WHAT IT PROVES, each leg a real press:
//  - On the friend's side a wanted spare carries the Spares tab's chip: Wishlist (with the deck dot when a deck also needs it) or A deck.
//  - The line reads "<Name> has N cards you want, listed first." and the key sits under it.
//  - Wanted cards come first (wishlist, then deck), the chip is aria-hidden, and the press's label carries the reason.
//  - The chip is the tile's full width, 6px under the press.
//  - Both entries: Propose a trade on the friend's Spares tab, and Trade from All shopping (the server-read path).
// On main none of this exists, so every leg fails there.
//
// FIXTURE: a scratch branch seeded by scripts/seed-trade-sheet-fixture.mts, where the reader (the Clerk user) also has
//   - a wishlist row for two of Rin's spares (WISH_ONLY, WISH_AND_DECK),
//   - a deck holding WISH_AND_DECK and DECK_ONLY, two of Rin's spares the reader does not own.
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3157 RIN_PUBLIC_ID=... \
//     WISH_ONLY="Nomadic Elf" WISH_AND_DECK=Skred DECK_ONLY="Winota, Joiner of Forces" E2E_AUDIT_USER_EMAIL=...+clerk_test@... \
//     node scripts/probe-trade-picker-wanted.mjs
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
assertScratchBranch(branch, "probe-trade-picker-wanted");
const { RIN_PUBLIC_ID: RIN, WISH_ONLY, WISH_AND_DECK, DECK_ONLY } = requireEnv(["RIN_PUBLIC_ID", "WISH_ONLY", "WISH_AND_DECK", "DECK_ONLY"]);


const WIDTHS = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
const PICKER = '[data-testid="trade-picker"]';
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

async function check(page, touch, tag, entry) {
  const t = `${tag} ${entry}`;
  report(`${t}: the picker is up`, await shown(page, PICKER, 30_000), "picker");
  await press(page, touch, page.locator('[data-testid="trade-pick-them"]'));
  await page.waitForTimeout(300);
  const tiles = page.locator(`${PICKER} [data-testid="trade-pick-tile"]`);
  const names = await tiles.evaluateAll((els) => els.map((e) => e.querySelector('[data-testid="trade-pick-press"], [data-testid="trade-pick-promised"]')?.getAttribute("aria-label") ?? ""));
  const at = (n) => names.findIndex((l) => l.includes(n));
  const order = [at(WISH_ONLY), at(WISH_AND_DECK), at(DECK_ONLY)];
  report(`${t}: wanted cards come first, wishlist then deck`, order.every((i) => i >= 0 && i <= 2) && order[2] === 2, `positions ${order.join(", ")}`);
  const wish = await page.locator(`${PICKER} [data-testid="spare-on-wishlist"]`).count();
  const deck = await page.locator(`${PICKER} [data-testid="spare-deck-need"]`).count();
  report(`${t}: two Wishlist chips and one A deck chip`, wish === 2 && deck === 1, `wishlist ${wish}, deck ${deck}`);
  const dots = await page.locator(`${PICKER} [data-testid="trade-pick-tile"]:has([data-testid="spare-on-wishlist"]) [data-testid="spare-on-wishlist"]`).evaluateAll((els) => els.map((e) => e.querySelectorAll("i").length));
  report(`${t}: the wishlist card a deck also needs keeps both marks (bookmark and deck dot)`, dots.length === 2 && Math.max(...dots) === 1 && Math.min(...dots) === 0, `deck-dot counts ${dots.join(", ")}`);
  const line = await page.locator(PICKER).evaluate((e) => e.textContent ?? "");
  report(`${t}: the line says how many cards you want, listed first`, /has 3 cards you want, listed first\./.test(line), /has \d+ cards? you want, listed first\./.exec(line)?.[0] ?? "no line");
  report(`${t}: the key is drawn under it`, await shown(page, `${PICKER} [data-testid="trade-pick-key"]`, 5000), "key");
  const geo = await page.locator(`${PICKER} [data-testid="trade-pick-tile"]:has([data-testid="spare-deck-need"])`).first().evaluate((tile) => {
    const chip = tile.querySelector('[data-testid="spare-deck-need"]');
    const press = tile.querySelector('[data-testid="trade-pick-press"], [data-testid="trade-pick-promised"]');
    const c = chip.getBoundingClientRect(), p = press.getBoundingClientRect(), w = tile.getBoundingClientRect();
    let hidden = false;
    for (let n = chip; n && n !== tile; n = n.parentElement) if (n.getAttribute("aria-hidden") === "true") hidden = true;
    return { width: Math.round(c.width), tile: Math.round(w.width), gap: Math.round(c.top - p.bottom), hidden, label: press.getAttribute("aria-label") };
  });
  report(`${t}: the chip is the tile's full width, 6px under the press`, Math.abs(geo.width - geo.tile) <= 1 && geo.gap === 6, `chip ${geo.width}px of ${geo.tile}px, ${geo.gap}px under the press`);
  report(`${t}: the chip is aria-hidden and the press names the reason`, geo.hidden && /A deck needs it/.test(geo.label), `hidden ${geo.hidden}, "${geo.label}"`);
  // PROBE_SHOTS=<dir> keeps a picture of each picker for the contact sheet.
  if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/${tag.slice(1)}-${entry.replace(/ /g, "-")}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${t}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);
}

async function run(page, touch, tag) {
  // The friend's Spares tab: Propose a trade.
  await visit(page, `${BASE}/friends/${RIN}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  await check(page, touch, tag, "Spares tab");
  // All shopping: Trade from the spares sheet (the server read).
  await visit(page, `${BASE}/decks/shopping`);
  await shown(page, '[data-testid="spare-glyph"]', 60_000);
  await press(page, touch, page.getByRole("button", { name: new RegExp(`^Friends with a spare of ${escape(DECK_ONLY)}`) }).first());
  await press(page, touch, page.locator('[data-testid="friend-spare-trade"]').first());
  await shown(page, '[data-testid="trade-sheet"]', 30_000);
  await check(page, touch, tag, "All shopping");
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
