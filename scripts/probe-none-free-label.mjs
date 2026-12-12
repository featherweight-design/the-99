// probe:none-free-label: the quick-add result row's `none free` marker carries no deck name and stays clear of the
// trailing buttons (Hugh, 2026-12-12), in a real browser at 390 and 1300.
//
// WHAT IT PROVES, per width, on a throwaway deck of the signed-in account (cascade-deleted in a `finally`):
//  - a search finds a card the account owns whose copies another deck holds (a result row drawing
//    `[data-availability="hard"]`; the probe tries the cards of the account's other decks until one shows);
//  - the marker reads `none free` and no other deck's name appears in the row's text;
//  - the marker cell's rect does not overlap any trailing button's rect (the Maybeboard cell, Add).
// Fails with the fix reverted (`nameless` removed from the row's AvailabilityMarker): the row reads `none free, in <deck>`.
// Read-only apart from the throwaway deck row. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:none-free-label
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(process.env.PROBE_DATABASE_URL ?? DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`refusing branch ${branch ?? "(unknown)"}`);

const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }];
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

const ROW = '[data-testid="quick-add-dock"] [role="row"]';
let deckId = null;
let userId = null;
let otherDeckNames = [];
let candidates = [];

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    const deckTab = page.locator("#tab-deck:visible").first();
    if ((await deckTab.count()) > 0) { await deckTab.click(); await page.waitForTimeout(800); }
    const bar = page.locator('input[role="combobox"]:visible').first();
    await bar.waitFor({ timeout: 60_000 });
    await bar.focus();
    const owned = page.getByRole("checkbox", { name: /only cards you own/i }).first();
    if ((await owned.count()) > 0 && (await owned.isChecked())) { await owned.evaluate((el) => el.click()); await page.waitForTimeout(400); }

    let found = null;
    for (const name of candidates) {
      await bar.fill(name);
      await page.waitForTimeout(900);
      const hard = page.locator(`${ROW}:has([data-availability="hard"])`).first();
      if ((await hard.count()) > 0) { found = { name }; break; }
    }
    if (!found) {
      report(`${tag}: a search finds an owned card with no free copy`, false, `none of ${candidates.length} cards of the account's other decks drew a hard marker; seed one (docs/agents/fictional-fixture.md, TAKEN_CARD)`);
      return;
    }
    report(`${tag}: a search finds an owned card with no free copy`, true, found.name);

    const row = page.locator(`${ROW}:has([data-availability="hard"])`).first();
    const measured = await row.evaluate((el) => {
      const marks = [...el.querySelectorAll('[data-availability="hard"]')].filter((m) => m.getBoundingClientRect().width > 0);
      const mark = marks[0];
      const cell = mark?.closest("span.flex-none, span.md\\:flex") ?? mark;
      const m = (mark ?? el).getBoundingClientRect();
      const buttons = [...el.querySelectorAll("button, [role='gridcell']")]
        .filter((b) => !b.contains(mark) && b.getBoundingClientRect().width > 0)
        .map((b) => ({ label: b.getAttribute("aria-label") ?? b.textContent?.trim() ?? "", r: b.getBoundingClientRect() }));
      const overlaps = buttons.filter((b) => m.left < b.r.right && m.right > b.r.left && m.top < b.r.bottom && m.bottom > b.r.top).map((b) => b.label);
      // The sentence a screen reader hears (`.sr-only`, and the `hidden` description span) keeps naming the deck on purpose; only what is drawn counts.
      const drawn = el.cloneNode(true);
      drawn.querySelectorAll(".sr-only, [hidden]").forEach((n) => n.remove());
      return { text: (mark?.textContent ?? "").trim(), rowText: drawn.textContent ?? "", overlaps, buttons: buttons.length, markWidth: Math.round(m.width), cellWidth: Math.round(cell?.getBoundingClientRect().width ?? 0) };
    });
    report(`${tag}: the marker reads \`none free\``, /^none free$/.test(measured.text), JSON.stringify(measured.text));
    const named = otherDeckNames.filter((n) => n && measured.rowText.includes(n));
    report(`${tag}: the row names no deck`, named.length === 0 && !/none free, /.test(measured.rowText), named.length ? `names ${named.join(", ")} in ${JSON.stringify(measured.rowText.slice(Math.max(0, measured.rowText.indexOf(named[0]) - 120), measured.rowText.indexOf(named[0]) + 60))}` : "no deck name in the row's text");
    report(`${tag}: the marker overlaps no trailing button`, measured.overlaps.length === 0 && measured.buttons > 0, `${measured.buttons} buttons, overlaps [${measured.overlaps.join(", ")}], marker ${measured.markWidth}px`);
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  userId = await signIn(page);
  await context.close();
  if (!userId) throw new Error("no signed-in user id");
  const [lead] = await sql`select oracle_id from cards where name = 'Atraxa, Praetors'' Voice' limit 1`;
  const [fallback] = lead ? [lead] : await sql`select oracle_id from cards where name = 'Sol Ring' limit 1`;
  const [deck] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${"probe · none free label"}, ${fallback.oracle_id}) returning id`;
  deckId = deck.id;
  const others = await sql`select d.name as deck_name, c.name as card_name from deck_cards dc join decks d on d.id = dc.deck_id join cards c on c.oracle_id = dc.oracle_id where d.user_id = ${userId} and d.id <> ${deckId} order by d.name, c.name limit 400`;
  otherDeckNames = [...new Set((await sql`select name from decks where user_id = ${userId} and id <> ${deckId}`).map((r) => r.name))];
  candidates = [...new Set(others.map((r) => r.card_name))].slice(0, 25);
  for (const size of WIDTHS) await leg(browser, size);
} catch (error) {
  console.error(error);
  failures += 1;
} finally {
  if (deckId) await sql`delete from decks where id = ${deckId}`;
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
