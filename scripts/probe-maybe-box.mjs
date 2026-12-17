// probe:maybe-box — the deck's Maybeboard draws, folds and moves cards, in a real browser at 1300, 768 and 390 wide.
//
// WHAT IT PROVES, per width, on a throwaway deck of the signed-in account holding three box rows:
//  - OPEN BY DEFAULT: the box is on Your deck › All, open, with its three rows and none of them in `deck_cards`.
//  - FOLD: pressing the band folds the box (no rows) and writes the one stored preference (`the99:deck-maybe-fold`).
//  - ADD TO DECK (play test 2026-12-04): the action is held 2s on the wire; the card's row is a spent slot at the press,
//    before the server has answered, with no toast and the count already down; it keeps the card's place afterwards.
//  - UNDO: puts the card back on the box and the row returns; an Undo pressed before the action answers waits for its
//    token and reverses the move.
//  - UNDO DOES NOT REFLOW (#3741): while Undo runs (the answer held 2s) and after it, every frame draws the same number of
//    items at the same tops, the card back in the slot's own place with nothing else moving.
//  - REMOVE: the row's ⋮ Remove from Maybeboard deletes the box row, leaves `deck_cards` alone and keeps a removed slot.
//  - REFUSAL: a lost answer takes the slot back, returns the row and says why.
//  - CARD VIEW: with the deck's stored view on Card the box draws tiles, the tile ⋮ Remove draws the spent tile, and nothing is wider
//    than the page.
//
// The fixture is one deck row owned by the account (cascade-deleted in a `finally`), so no real deck is touched.
// Needs a server on local-dev or a scratch branch that has migration 0291. Refuses staging and production by
// `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:maybe-box
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`refusing branch ${branch ?? "(unknown)"}`);
const [{ has }] = await sql`select to_regclass('public.deck_maybe_cards') is not null as has`;
if (!has) throw new Error("this branch lacks migration 0291 (deck_maybe_cards)");

const FOLD_KEY = "the99:deck-maybe-fold";
const VIEW_KEY = "the99:deck-view";
const WIDTHS = [{ width: 1300, height: 900 }, { width: 768, height: 900 }, { width: 390, height: 844 }];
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
  return page.evaluate(() => window.Clerk.user?.id ?? null);
}

let deckId = null;
let cardIds = [];
const boxIds = async () => (await sql`select oracle_id from deck_maybe_cards where deck_id = ${deckId}`).map((r) => r.oracle_id);
const deckHas = async (id) => (await sql`select 1 from deck_cards where deck_id = ${deckId} and oracle_id = ${id}`).length > 0;
async function reseed() {
  await sql`delete from deck_cards where deck_id = ${deckId}`;
  await sql`delete from deck_maybe_cards where deck_id = ${deckId}`;
  for (const id of cardIds) await sql`insert into deck_maybe_cards (deck_id, oracle_id, source) values (${deckId}, ${id}, 'search')`;
}

const BOX = "[data-maybe-box]";
const rowCount = (page) => page.locator(`${BOX} [data-maybe-row]`).count();

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await reseed();
    await page.addInitScript(([f, v]) => { try { if (!sessionStorage.getItem("__seeded")) { localStorage.removeItem(f); localStorage.removeItem(v); sessionStorage.setItem("__seeded", "1"); } } catch { /* blocked */ } }, [FOLD_KEY, VIEW_KEY]);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    await page.locator(BOX).first().waitFor({ timeout: 60_000 }).catch(() => {});
    const band = page.locator(`${BOX} h3 button`).first();
    const open = (await band.count()) > 0 && (await band.getAttribute("aria-expanded")) === "true";
    const inDeck = (await Promise.all(cardIds.map(deckHas))).filter(Boolean).length;
    report(`${tag}: the box is open by default with its three rows, none in the deck`, open && (await rowCount(page)) === 3 && inDeck === 0, `open ${open}, ${await rowCount(page)} rows, ${inDeck} in deck`);

    // PROBE_SHOTS=<dir> also photographs the open box, for the PR's contact sheet.
    if (process.env.PROBE_SHOTS) await page.locator(BOX).first().screenshot({ path: `${process.env.PROBE_SHOTS}/maybe-box-${size.width}.png` });
    await band.click();
    await page.waitForTimeout(300);
    const stored = await page.evaluate((k) => localStorage.getItem(k), FOLD_KEY);
    report(`${tag}: the band folds the box and writes the one preference`, (await band.getAttribute("aria-expanded")) === "false" && (await rowCount(page)) === 0 && stored === "closed", `rows ${await rowCount(page)}, stored ${stored}`);
    await band.click();
    await page.waitForTimeout(300);

    const SLOT = `${BOX} [data-maybe-undo]`;
    const shot = (label) => process.env.PROBE_SHOTS ? page.locator(BOX).first().screenshot({ path: `${process.env.PROBE_SHOTS}/maybe-undo-${label}-${size.width}.png` }) : null;
    // Add to deck and Remove from Maybeboard sit in the row's ⋮ card menu (addendum-move N5): open it, press the row by key.
    const nameOf = async (row) => (await row.locator("[data-card-menu]").getAttribute("aria-label")).replace(/^More for /, "");
    const pick = async (row, key, opts) => {
      await row.locator("[data-card-menu]").click(opts);
      await page.locator(`[data-card-menu-row="${key}"]`).first().click();
    };
    const oracleOf = async (name) => (await sql`select oracle_id from cards where name = ${name} limit 1`)[0].oracle_id;

    // The action is held 2s on the wire, so what the page shows before the answer is the optimistic part.
    let hold = 0;
    let refuse = false;
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"]) {
        if (refuse) return route.abort();
        if (hold) await new Promise((r) => setTimeout(r, hold));
      }
      return route.continue();
    });

    // ADD TO DECK: the slot is drawn at the press, before the server has answered; no toast; the count drops at once.
    hold = 2000;
    const first = page.locator(`${BOX} [data-maybe-row]`).first();
    const name = await nameOf(first);
    const target = await oracleOf(name);
    await pick(first, "add");
    const early = await page.locator(`${SLOT}[data-maybe-undo="added"]`).count();
    const stillBox = (await boxIds()).includes(target);
    const toast = await page.getByRole("status").filter({ hasText: name }).count();
    const countOnBand = await page.locator(`${BOX} h3 button`).first().getAttribute("aria-label");
    report(`${tag}: Add to deck draws the spent slot at the press, before the server answers, with no toast`, early === 1 && stillBox && toast === 0 && /· 2$/.test(countOnBand ?? ""), `slot ${early}, server not yet reached ${stillBox}, toasts ${toast}, band ${countOnBand}`);
    await shot("added");
    await page.waitForTimeout(2800);
    const moved = (await deckHas(target)) && !(await boxIds()).includes(target);
    const kept = await page.locator(`${SLOT}[data-maybe-undo="added"]`).count();
    report(`${tag}: the slot keeps the card's place after the server drops it`, moved && kept === 1, `moved ${moved}, slot ${kept}`);

    // UNDO: puts the card back on the box and the row returns. A frame sampler records the items' tops from the press until
    // the answer and the revalidate have landed: none may differ from the first sample (no frame with the slot gone and
    // the card not yet back, no item moving).
    hold = 2000;
    const ITEMS = `${BOX} [data-maybe-row], ${BOX} [data-maybe-undo]`;
    await page.evaluate((sel) => {
      const top = () => [...document.querySelectorAll(sel)].map((el) => Math.round(el.getBoundingClientRect().top));
      window.__samples = [top()];
      const tick = () => { window.__samples.push(top()); window.__raf = requestAnimationFrame(tick); };
      window.__raf = requestAnimationFrame(tick);
    }, ITEMS);
    await page.locator(SLOT).getByRole("button", { name: /^Undo moving / }).click();
    await page.waitForTimeout(5000);
    const samples = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__samples; });
    const base = JSON.stringify(samples[0]);
    const shifted = samples.filter((x) => JSON.stringify(x) !== base).length;
    report(`${tag}: Undo swaps the slot back to the card in place, nothing moves in any frame`, samples[0].length === 3 && shifted === 0, `${samples.length} frames, ${shifted} differ from the first (${base})`);
    hold = 0;
    await page.waitForTimeout(500);
    const back = !(await deckHas(target)) && (await boxIds()).includes(target);
    report(`${tag}: Undo puts the card back on the box and its row returns`, back && (await page.locator(SLOT).count()) === 0 && (await rowCount(page)) === 3, `back ${back}, slots ${await page.locator(SLOT).count()}, rows ${await rowCount(page)}`);

    // UNDO BEFORE THE ANSWER waits for the move's own token, then reverses it.
    hold = 2000;
    const second = page.locator(`${BOX} [data-maybe-row]`).first();
    const name2 = await nameOf(second);
    const target2 = await oracleOf(name2);
    await pick(second, "remove");
    await page.locator(`${SLOT}[data-maybe-undo="removed"]`).waitFor({ timeout: 5000 });
    await shot("removed");
    await page.locator(SLOT).getByRole("button", { name: /^Undo moving / }).click();
    await page.waitForTimeout(7000);
    const reversed = (await boxIds()).includes(target2) && !(await deckHas(target2));
    report(`${tag}: an Undo pressed before the action answers waits for its token and reverses the move`, reversed && (await page.locator(SLOT).count()) === 0, `box has it ${reversed}, slots ${await page.locator(SLOT).count()}`);

    // REMOVE: ⋮ Remove from Maybeboard deletes the box row and leaves the deck alone; the slot stands in its place.
    hold = 0;
    const x = page.locator(`${BOX} [data-maybe-row]`).first();
    const gone = await oracleOf(await nameOf(x));
    await pick(x, "remove");
    await page.waitForTimeout(1500);
    report(`${tag}: ⋮ Remove from Maybeboard deletes the box row, leaves the deck alone and keeps a removed slot`, !(await boxIds()).includes(gone) && !(await deckHas(gone)) && (await page.locator(`${SLOT}[data-maybe-undo="removed"]`).count()) === 1, `box ${(await boxIds()).length} rows`);

    // REFUSAL: the answer is lost, so the slot is taken back, the row returns and the refusal line is said.
    await reseed();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`${BOX} [data-maybe-row]`).first().waitFor({ timeout: 60_000 });
    refuse = true;
    await pick(page.locator(`${BOX} [data-maybe-row]`).first(), "add");
    const said = await page.getByText("We couldn’t move that card.").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    report(`${tag}: a refused move takes the slot back, returns the row and says why`, said && (await page.locator(SLOT).count()) === 0 && (await rowCount(page)) === 3, `said ${said}, slots ${await page.locator(SLOT).count()}, rows ${await rowCount(page)}`);
    refuse = false;
    await reseed();
    await page.reload({ waitUntil: "domcontentloaded" });

    await page.evaluate((k) => localStorage.setItem(k, "card"), VIEW_KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`${BOX} [data-maybe-tile]`).first().waitFor({ timeout: 60_000 }).catch(() => {});
    const geo = await page.evaluate(() => ({
      tiles: document.querySelectorAll("[data-maybe-box] [data-maybe-tile]").length,
      rows: document.querySelectorAll("[data-maybe-box] [data-maybe-row]").length,
      wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    report(`${tag}: Card view draws tiles, no rows, nothing wider than the page`, geo.tiles > 0 && geo.rows === 0 && !geo.wide, JSON.stringify(geo));
    await pick(page.locator(`${BOX} [data-maybe-tile]`).first(), "remove", { force: true });
    await page.locator(`${BOX} li[data-maybe-undo="removed"]`).waitFor({ timeout: 5000 }).catch(() => {});
    const tileSlot = await page.evaluate(() => ({
      slots: document.querySelectorAll("[data-maybe-box] li[data-maybe-undo]").length,
      wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    report(`${tag}: Card view's ⋮ Remove draws the spent tile in the card's place, nothing wider than the page`, tileSlot.slots === 1 && !tileSlot.wide, JSON.stringify(tileSlot));
    await shot("tile");
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  const setup = await (await browser.newContext()).newPage();
  const userId = await signIn(setup);
  const [lead] = await sql`select oracle_id from cards where type_line like 'Legendary Creature%' and image_uri is not null order by oracle_id limit 1`;
  const picks = await sql`select oracle_id from cards where type_line not like 'Legendary%' and type_line not like '%Land%' and image_uri is not null and mana_cost is not null and commander_legal and color_identity = '{}' order by oracle_id limit 3`;
  cardIds = picks.map((r) => r.oracle_id);
  const [deck] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${"probe · maybe box"}, ${lead.oracle_id}) returning id`;
  deckId = deck.id;
  for (const size of WIDTHS) await leg(browser, size);
} catch (error) {
  console.error(error);
  failures += 1;
} finally {
  if (deckId) {
    try { await sql`delete from decks where id = ${deckId}`; } catch (error) { report("cleanup: deck", false, String(error?.message ?? error)); }
  }
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
