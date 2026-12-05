// probe:maybe-entry — the quick-add row's Maybeboard cell, in a real browser at 1300, 768 and 390 wide.
//
// WHAT IT PROVES, per width, on a throwaway deck of the signed-in account with an empty box:
//  - SEND: pressing a result row's Maybeboard cell writes one `deck_maybe_cards` row (source `search`), writes no
//    `deck_cards` row, keeps the results open and shows no toast.
//  - LIT: the pressed cell reads as on the Maybeboard (its label), and the cell is 44px tall on a phone, 36px at md up.
//  - UNPRESS: pressing the lit cell takes the card off the box again.
//  - DETAILS (Q1): the card details' Maybeboard press is the same height, writes a `details` row, lights, and unpresses.
//  - ADD STILL ADDS: a row's Add writes `deck_cards` and leaves no box row.
//  - OPTIMISTIC (the tenet: a light press shows its success at the press): with every Server Action held 2s on the wire,
//    the cell reads as on the Maybeboard two frames after the press while the table still has no row, pressing it again
//    reads as off at once while the row still stands, the details press does the same, and a refused press (the answer
//    lost) lights, then rolls back to unlit and says why. A second card's press is never blocked by the first's.
//
// The fixture is one deck row owned by the account (cascade-deleted in a `finally`). Needs a server on local-dev or a
// scratch branch that has migration 0291. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:maybe-entry
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
// PROBE_DATABASE_URL points the probe at a scratch branch (.env wins over an inherited DATABASE_URL, see lib/env.mjs).
const sql = neon(process.env.PROBE_DATABASE_URL ?? DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`refusing branch ${branch ?? "(unknown)"}`);
const [{ has }] = await sql`select to_regclass('public.deck_maybe_cards') is not null as has`;
if (!has) throw new Error("this branch lacks migration 0291 (deck_maybe_cards)");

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
const boxRows = async () => await sql`select oracle_id, source from deck_maybe_cards where deck_id = ${deckId}`;
const deckRows = async () => await sql`select oracle_id from deck_cards where deck_id = ${deckId}`;

// The handoff's mark (call C11): a dashed card outline with a plus, never the Wishlist's bookmark path.
const markOf = (locator) =>
  locator.evaluate((el) => {
    const svg = el.querySelector("svg");
    return { found: !!svg, dashedRect: !!svg?.querySelector("rect[stroke-dasharray]"), viewBox: svg?.getAttribute("viewBox"), bookmark: !!svg?.querySelector('path[d^="M6 3h12v18"]') };
  });
const markIsHandoff = (m) => m.found && m.dashedRect && m.viewBox === "0 0 14 14" && !m.bookmark;

const ROW = '[data-testid="quick-add-dock"] [role="row"]';
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
const SEND = /^Send .* to Maybeboard$/;
const LIT = /is on the Maybeboard$/;

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await sql`delete from deck_cards where deck_id = ${deckId}`;
    await sql`delete from deck_maybe_cards where deck_id = ${deckId}`;
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    const deckTab = page.locator("#tab-deck:visible").first();
    if ((await deckTab.count()) > 0) { await deckTab.click(); await page.waitForTimeout(800); }
    const bar = page.locator('input[role="combobox"]:visible').first();
    await bar.waitFor({ timeout: 60_000 });
    await bar.focus();
    const owned = page.getByRole("checkbox", { name: /only cards you own/i }).first();
    if ((await owned.count()) > 0 && (await owned.isChecked())) { await owned.evaluate((el) => el.click()); await page.waitForTimeout(400); }
    // The empty box's plate (attached, not necessarily in view: a phone keeps it on the Deck tab).
    const plate = page.locator("[data-maybe-empty]").first();
    if ((await plate.count()) > 0) {
      const plateMark = await markOf(plate);
      report(`${tag}: the empty Maybeboard plate draws the handoff mark`, markIsHandoff(plateMark), JSON.stringify(plateMark));
    }
    await bar.fill("sol ring");
    await page.locator(ROW).first().waitFor({ state: "attached", timeout: 15_000 });
    await page.waitForTimeout(600);

    // Every Server Action is held `hold` ms on the wire (or lost, with `refuse`), so what shows before the answer is the optimistic part.
    let hold = 0;
    let refuse = false;
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.headers()["next-action"]) {
        if (hold) await new Promise((r) => setTimeout(r, hold));
        if (refuse) return route.abort();
      }
      return route.continue();
    });

    const cell = page.locator(ROW).first().getByRole("gridcell", { name: SEND });
    const searchMark = await markOf(cell);
    report(`${tag}: the search row's Maybeboard cell draws the handoff mark, not the Wishlist bookmark`, markIsHandoff(searchMark), JSON.stringify(searchMark));
    const cellBox = await cell.boundingBox();
    const wantH = size.width >= 768 ? 36 : 44;
    report(`${tag}: the Maybeboard cell is ${wantH}px tall`, !!cellBox && Math.round(cellBox.height) === wantH, `height ${cellBox ? Math.round(cellBox.height) : "none"}`);
    const label = await cell.getAttribute("aria-label");
    const name = label.replace(/^Send /, "").replace(/ to Maybeboard$/, "");
    const [target] = await sql`select oracle_id from cards where name = ${name} limit 1`;

    // OPTIMISTIC SEND: lit two frames after the press, the table still empty (the action is held 2s).
    hold = 2000;
    await cell.click();
    await frames(page);
    const litEarly = await page.locator(ROW).first().getByRole("gridcell", { name: LIT }).count();
    const earlyRows = (await boxRows()).length;
    report(`${tag}: the press lights the cell at once, before the server has answered`, litEarly === 1 && earlyRows === 0, `lit ${litEarly}, box rows ${earlyRows}`);
    await page.waitForTimeout(2800);
    const toast = await page.getByRole("status").filter({ hasText: name }).count();
    const box = await boxRows();
    const sent = box.length === 1 && box[0].oracle_id === target.oracle_id && box[0].source === "search" && (await deckRows()).length === 0;
    const open = (await page.locator(ROW).count()) > 0;
    report(`${tag}: the press parks the card, adds nothing, keeps results open, shows no toast`, sent && open && toast === 0, `box ${box.length}, results open ${open}, toasts ${toast}`);

    await page.locator(ROW).first().getByRole("gridcell", { name: LIT }).waitFor({ timeout: 10_000 }).catch(() => {});
    const lit = await page.locator(ROW).first().getByRole("gridcell", { name: LIT }).count();
    report(`${tag}: the pressed cell reads as on the Maybeboard`, lit === 1, `lit cells ${lit}`);
    // PROBE_SHOTS=<dir> keeps the lit row's picture for the PR's contact sheet.
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/maybe-entry-quick-add-${size.width}.png` });

    // OPTIMISTIC UNPRESS: unlit two frames after the press while the row still stands.
    await page.locator(ROW).first().getByRole("gridcell", { name: LIT }).click();
    await frames(page);
    const unlitEarly = await page.locator(ROW).first().getByRole("gridcell", { name: SEND }).count();
    const standing = (await boxRows()).length;
    report(`${tag}: pressing the lit cell reads as off at once, before the server has answered`, unlitEarly === 1 && standing === 1, `unlit ${unlitEarly}, box rows ${standing}`);
    await page.waitForTimeout(2800);
    report(`${tag}: pressing the lit cell takes the card off the box`, (await boxRows()).length === 0, `box ${(await boxRows()).length}`);

    // REFUSED PRESS: lights at once, then rolls back to unlit with the refusal line; the box stays empty.
    hold = 1500;
    refuse = true;
    await page.locator(ROW).first().getByRole("gridcell", { name: SEND }).click();
    await frames(page);
    const litRefused = await page.locator(ROW).first().getByRole("gridcell", { name: LIT }).count();
    const said = await page.getByText("We couldn’t move that card.").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    const rolled = await page.locator(ROW).first().getByRole("gridcell", { name: SEND }).count();
    report(`${tag}: a refused press lights, then rolls back to unlit and says why`, litRefused === 1 && said && rolled === 1 && (await boxRows()).length === 0, `lit at the press ${litRefused}, said ${said}, unlit after ${rolled}, box ${(await boxRows()).length}`);
    refuse = false;

    // A SECOND CARD IS NEVER BLOCKED: two rows pressed back to back with the action held, both lit before either answers.
    await bar.fill("sol");
    await page.waitForTimeout(800);
    hold = 2000;
    const cells = page.locator(ROW).getByRole("gridcell", { name: SEND });
    if ((await cells.count()) >= 2) {
      await cells.nth(0).click();
      await page.locator(ROW).getByRole("gridcell", { name: SEND }).first().click();
      await frames(page);
      const both = await page.locator(ROW).getByRole("gridcell", { name: LIT }).count();
      report(`${tag}: a second card's press is not blocked by the first's`, both >= 2, `lit ${both}`);
      await page.waitForTimeout(3000);
      hold = 0;
      // Put both back through the page, so what it holds and what the table holds agree for the legs below.
      for (let i = 0; i < 2; i += 1) {
        await page.locator(ROW).getByRole("gridcell", { name: LIT }).first().click();
        await page.waitForTimeout(1500);
      }
    }
    hold = 0;
    await bar.fill("sol ring");
    await page.locator(ROW).first().getByRole("gridcell", { name: /^Send Sol Ring to Maybeboard$/ }).waitFor({ timeout: 15_000 });
    await page.waitForTimeout(600);

    // CARD DETAILS (Q1): the name opens the details; its Maybeboard press sends with source `details`, lights, and takes off.
    const nameCell = page.locator(ROW).first().getByRole("gridcell", { name: /^(?!Send |Add)(?!.*is on the Maybeboard$)/ }).first();
    await nameCell.click();
    // On a phone the sheet opens at its teaser: "All details" expands it to the box rows.
    if (size.width < 768) await page.getByRole("button", { name: /^all details/i }).first().click({ timeout: 10_000 }).catch(() => {});
    const detail = page.locator("[data-maybe-detail]:visible").first();
    await detail.waitFor({ timeout: 15_000 }).catch(async () => {
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/maybe-entry-details-missing-${size.width}.png` });
    });
    const detailBox = (await detail.count()) > 0 ? await detail.boundingBox() : null;
    report(`${tag}: card details draw the Maybeboard press ${wantH}px tall`, !!detailBox && Math.round(detailBox.height) === wantH, `height ${detailBox ? Math.round(detailBox.height) : "none"}`);
    if (detailBox) {
      const detailMark = await markOf(detail);
      report(`${tag}: the details press draws the handoff mark`, markIsHandoff(detailMark), JSON.stringify(detailMark));
      hold = 2000;
      await detail.click();
      await frames(page);
      const detailLitEarly = ((await detail.getAttribute("aria-label")) ?? "").endsWith("is on the Maybeboard");
      report(`${tag}: the details press lights at once, before the server has answered`, detailLitEarly && (await boxRows()).length === 0, `lit ${detailLitEarly}, box rows ${(await boxRows()).length}`);
      await page.waitForTimeout(2800);
      hold = 0;
      await detail.and(page.locator('[aria-label$="is on the Maybeboard"]')).waitFor({ timeout: 15_000 }).catch(() => {});
      const sentBox = await boxRows();
      report(`${tag}: the details press parks the card with source details`, sentBox.length === 1 && sentBox[0].oracle_id === target.oracle_id && sentBox[0].source === "details" && (await deckRows()).length === 0, `box ${sentBox.length} ${sentBox[0]?.source ?? ""}`);
      report(`${tag}: the details press reads as on the Maybeboard`, ((await detail.getAttribute("aria-label")) ?? "").endsWith("is on the Maybeboard"), `label ${await detail.getAttribute("aria-label")}`);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/maybe-entry-details-${size.width}.png` });
      await detail.click();
      await page.waitForTimeout(1500);
      report(`${tag}: pressing it again takes the card off the box`, (await boxRows()).length === 0, `box ${(await boxRows()).length}`);
    }
    // Close the details so the row's Add is reachable again (a phone's first Escape only collapses the expanded sheet).
    for (let i = 0; i < 3 && (await page.getByRole("dialog").count()) > 0; i += 1) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(700);
    }

    await page.locator(ROW).first().getByRole("gridcell", { name: /^Add/ }).click();
    await page.waitForTimeout(1500);
    report(`${tag}: Add still adds, and leaves no box row`, (await deckRows()).some((r) => r.oracle_id === target.oracle_id) && (await boxRows()).length === 0, `deck ${(await deckRows()).length}, box ${(await boxRows()).length}`);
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
  const [deck] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${"probe · maybe entry"}, ${lead.oracle_id}) returning id`;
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
