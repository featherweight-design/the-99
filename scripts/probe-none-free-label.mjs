// probe:none-free-label: a search result row's `none free` marker carries no deck name, and what it DRAWS stays clear of
// the row's trailing buttons (Hugh, 2026-12-12), in a real browser at 1300, 390 and 320, on both hosts of `CardSearchRowBody`:
// the quick-add bar (Maybeboard cell, Add) and the unresolved line's resolution search (Use).
//
// WHAT IT PROVES, per width and per host, on a throwaway deck of the signed-in account (cascade-deleted in a `finally`):
//  - a search finds a card the account owns whose copies another deck holds (a result row drawing
//    `[data-availability="hard"]`). Candidates are the cards of the account's other decks, LONGEST TYPE LINE FIRST, so the
//    row is Hugh's case: on a phone the probe also requires the type line to be truncated (a fixture check, reported);
//  - the marker reads `none free` and no other deck's name appears in the row's text;
//  - the marker's DRAWN extent (its box united with its text's own rects) intersects no trailing element of the row, and
//    the marker is not narrower than its text.
// The second half is the gap #3887's version left open: it measured the marker's box, which the row shrank to 43px while
// the text inside it still needed 66px and ran out of the box under the Maybeboard button. A box check passes on that.
// Fails with the fix reverted (`className="flex-none"` removed from the row's AvailabilityMarker): at 390 the marker's
// text overlaps the Maybeboard cell (quick-add) and the Use button (resolution), and its box is narrower than its text.
// Writes only the throwaway deck and its one unresolved line. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:none-free-label   (PROBE_SHOTS=<dir> to keep screens)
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

// 320 is the narrowest phone the app supports: the marker holds its width, so it must still fit the name cell there.
const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 700 }];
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

const QUICK_ADD_ROW = '[data-testid="quick-add-dock"] [role="row"]';
const RESOLUTION_ROW = '[role="listbox"] [role="option"]';
const UNRESOLVED_RAW = "zz probe none free line";
let deckId = null;
let userId = null;
let otherDeckNames = [];
let candidates = [];

// Types candidate names into `bar` until a row under `rowSelector` draws a hard marker; returns that row or null.
async function findHardRow(page, bar, rowSelector) {
  for (const name of candidates) {
    await bar.fill(name);
    await page.waitForTimeout(900);
    const hard = page.locator(`${rowSelector}:has([data-availability="hard"]:visible)`).first();
    if ((await hard.count()) > 0) return { name, row: hard };
  }
  return null;
}

async function measureRow(tag, row, phone) {
  // PROBE_SHOTS=<dir> keeps a picture of the row's screen per host and width: the PR's phone and desktop sheet.
  if (process.env.PROBE_SHOTS) {
    await row.scrollIntoViewIfNeeded();
    await row.page().screenshot({ path: `${process.env.PROBE_SHOTS}/none-free-${tag.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.png` });
  }
  const measured = await row.evaluate((el) => {
    const mark = [...el.querySelectorAll('[data-availability="hard"]')].find((m) => m.getBoundingClientRect().width > 0);
    if (!mark) return null;
    const box = mark.getBoundingClientRect();
    // What is drawn, not the box: text that overflows its box still paints, and that is what lands under a button.
    const range = document.createRange();
    range.selectNodeContents(mark);
    const ink = [box, ...range.getClientRects()].filter((r) => r.width > 0);
    const drawn = {
      left: Math.min(...ink.map((r) => r.left)), right: Math.max(...ink.map((r) => r.right)),
      top: Math.min(...ink.map((r) => r.top)), bottom: Math.max(...ink.map((r) => r.bottom)),
    };
    // The trailing elements: the row body's own children after the one holding the marker (the name cell on the
    // phone, the ownership cell on desktop). Quick-add: the Maybeboard cell and Add. Resolution: Use.
    const body = mark.closest("div.flex.items-center");
    const cells = [...(body?.children ?? [])];
    const trailing = cells.slice(cells.findIndex((c) => c.contains(mark)) + 1)
      .filter((c) => c.getBoundingClientRect().width > 0)
      .flatMap((c) => (c.querySelector("[role='gridcell'], button") ? [...c.querySelectorAll("[role='gridcell'], button")] : [c]))
      .filter((c) => c.getBoundingClientRect().width > 0)
      .map((c) => ({ label: (c.getAttribute("aria-label") ?? c.textContent ?? "").trim(), r: c.getBoundingClientRect() }));
    const hits = trailing.filter((b) => drawn.left < b.r.right && drawn.right > b.r.left && drawn.top < b.r.bottom && drawn.bottom > b.r.top);
    // Hugh's case needs a long type line: on the phone the marker rides the meta line, whose first span is the type.
    const meta = mark.parentElement;
    const type = meta?.firstElementChild;
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".sr-only, [hidden]").forEach((n) => n.remove());
    return {
      text: (mark.textContent ?? "").trim(),
      rowText: clone.textContent ?? "",
      trailing: trailing.map((b) => b.label),
      hits: hits.map((b) => `${b.label} [${Math.round(b.r.left)}–${Math.round(b.r.right)}]`),
      box: [Math.round(box.left), Math.round(box.right)],
      drawn: [Math.round(drawn.left), Math.round(drawn.right)],
      boxWidth: Math.round(box.width),
      textWidth: mark.scrollWidth,
      typeTruncated: type && type !== mark ? type.scrollWidth > type.clientWidth : null,
    };
  });
  if (!measured) {
    report(`${tag}: the row draws a visible marker`, false, "no visible [data-availability=hard] in the row");
    return;
  }
  report(`${tag}: the marker reads \`none free\``, /^none free$/.test(measured.text), JSON.stringify(measured.text));
  const named = otherDeckNames.filter((n) => n && measured.rowText.includes(n));
  report(`${tag}: the row names no deck`, named.length === 0 && !/none free, /.test(measured.rowText), named.length ? `names ${named.join(", ")}` : "no deck name in the row's text");
  if (phone) report(`${tag}: fixture: the type line is long enough to truncate`, measured.typeTruncated === true, `typeTruncated=${measured.typeTruncated}`);
  report(`${tag}: the marker's box holds its text`, measured.textWidth <= measured.boxWidth + 1, `box ${measured.boxWidth}px, text ${measured.textWidth}px`);
  report(
    `${tag}: what the marker draws overlaps no trailing button`,
    measured.hits.length === 0 && measured.trailing.length > 0,
    `trailing [${measured.trailing.join(" | ")}], marker box ${measured.box.join("–")}, drawn ${measured.drawn.join("–")}, overlaps [${measured.hits.join(", ")}]`,
  );
  return measured;
}

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const phone = size.width < 768;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    const deckTab = page.locator("#tab-deck:visible").first();
    if ((await deckTab.count()) > 0) { await deckTab.click(); await page.waitForTimeout(800); }

    // Host 1: the quick-add bar.
    const bar = page.locator('[data-testid="quick-add-dock"] input[role="combobox"]:visible, input[role="combobox"]:visible').first();
    await bar.waitFor({ timeout: 60_000 });
    await bar.focus();
    const owned = page.getByRole("checkbox", { name: /only cards you own/i }).first();
    if ((await owned.count()) > 0 && (await owned.isChecked())) { await owned.evaluate((el) => el.click()); await page.waitForTimeout(400); }
    const quick = await findHardRow(page, bar, QUICK_ADD_ROW);
    report(`${tag} quick-add: a search finds an owned card with no free copy`, !!quick, quick ? quick.name : `none of ${candidates.length} cards of the account's other decks drew a hard marker; seed one (docs/agents/fictional-fixture.md, TAKEN_CARD)`);
    if (quick) {
      const m = await measureRow(`${tag} quick-add`, quick.row, phone);
      if (m) report(`${tag} quick-add: both trailing buttons are there`, m.trailing.some((l) => /maybeboard/i.test(l)) && m.trailing.some((l) => /^add$/i.test(l)), `[${m.trailing.join(" | ")}]`);
    }
    await bar.fill("");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);

    // Host 2: the unresolved line's resolution search.
    const line = page.locator(`button[aria-expanded][aria-label*="${UNRESOLVED_RAW}"]:visible`).first();
    if ((await line.count()) === 0) {
      report(`${tag} resolution: the unresolved line is on the page`, false, `no button labelled with "${UNRESOLVED_RAW}"`);
      return;
    }
    await line.scrollIntoViewIfNeeded();
    await line.click();
    const search = page.locator(`input[role="combobox"][aria-label*="${UNRESOLVED_RAW}"]`).first();
    await search.waitFor({ timeout: 15_000 });
    const res = await findHardRow(page, search, RESOLUTION_ROW);
    report(`${tag} resolution: a search finds an owned card with no free copy`, !!res, res ? res.name : "no candidate drew a hard marker in the resolution search");
    if (res) await measureRow(`${tag} resolution`, res.row, phone);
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
  await sql`insert into deck_unresolved_rows (deck_id, raw_name, quantity, source_line) values (${deckId}, ${UNRESOLVED_RAW}, 1, 1)`;
  // Longest type line first: Hugh's row is a long type line, a none-free marker and both trailing buttons at 390.
  const others = await sql`select d.name as deck_name, c.name as card_name from deck_cards dc join decks d on d.id = dc.deck_id join cards c on c.oracle_id = dc.oracle_id where d.user_id = ${userId} and d.id <> ${deckId} order by length(c.type_line) desc, c.name limit 400`;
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
