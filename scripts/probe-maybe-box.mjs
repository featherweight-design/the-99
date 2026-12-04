// probe:maybe-box — the deck's Maybeboard draws, folds and moves cards, in a real browser at 1300, 768 and 390 wide.
//
// WHAT IT PROVES, per width, on a throwaway deck of the signed-in account holding three box rows:
//  - OPEN BY DEFAULT: the box is on Your deck › All, open, with its three rows and none of them in `deck_cards`.
//  - FOLD: pressing the band folds the box (no rows) and writes the one stored preference (`the99:deck-maybe-fold`).
//  - ADD TO DECK: pressing a row's Add moves the card into `deck_cards` and off the box, and the deck receipt shows.
//  - UNDO: pressing the receipt's Undo puts the card back on the box (and out of `deck_cards`).
//  - REMOVE: the row's ✕ deletes the box row and leaves `deck_cards` alone.
//  - CARD VIEW: with the deck's stored view on Card the box draws tiles, and nothing is wider than the page.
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

    const first = page.locator(`${BOX} [data-maybe-row]`).first();
    const add = first.getByRole("button", { name: /^Add .* to the deck$/ });
    const addLabel = await add.getAttribute("aria-label");
    const name = addLabel.replace(/^Add /, "").replace(/ to the deck$/, "");
    const [target] = await sql`select oracle_id from cards where name = ${name} limit 1`;
    await add.click();
    const receipt = await page.getByRole("status").filter({ hasText: name }).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
    await page.waitForTimeout(500);
    const moved = (await deckHas(target.oracle_id)) && !(await boxIds()).includes(target.oracle_id);
    report(`${tag}: Add to deck moves the card into the deck and off the box, with a receipt`, moved && receipt, `moved ${moved}, receipt ${receipt}`);

    await page.getByRole("button", { name: "Undo" }).first().click();
    await page.waitForTimeout(1200);
    const back = !(await deckHas(target.oracle_id)) && (await boxIds()).includes(target.oracle_id);
    report(`${tag}: Undo puts the card back on the box`, back, `back ${back}`);

    const x = page.locator(`${BOX} [data-maybe-row]`).first().getByRole("button", { name: /^Remove .* from the Maybeboard$/ });
    const gone = (await x.getAttribute("aria-label")).replace(/^Remove /, "").replace(/ from the Maybeboard$/, "");
    const [goneCard] = await sql`select oracle_id from cards where name = ${gone} limit 1`;
    await x.click();
    await page.waitForTimeout(1200);
    report(`${tag}: the ✕ deletes the box row and leaves the deck alone`, !(await boxIds()).includes(goneCard.oracle_id) && !(await deckHas(goneCard.oracle_id)), `box ${(await boxIds()).length} rows`);

    await page.evaluate((k) => localStorage.setItem(k, "card"), VIEW_KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(`${BOX} [data-maybe-tile]`).first().waitFor({ timeout: 60_000 }).catch(() => {});
    const geo = await page.evaluate(() => ({
      tiles: document.querySelectorAll("[data-maybe-box] [data-maybe-tile]").length,
      rows: document.querySelectorAll("[data-maybe-box] [data-maybe-row]").length,
      wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    report(`${tag}: Card view draws tiles, no rows, nothing wider than the page`, geo.tiles > 0 && geo.rows === 0 && !geo.wide, JSON.stringify(geo));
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
