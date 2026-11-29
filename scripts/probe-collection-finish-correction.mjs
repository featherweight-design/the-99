// Correcting a card's finish in Edit copies edits it IN PLACE (Hugh, 2026-11-29): the holding keeps its added date, the History
// list reads one "Finish changed" line instead of a removal plus an add, and Undo puts the first finish back with its date.
//
// The probe seeds one owned card (nonfoil, 2 copies, an old added date) for the audit account, then walks the real controls at 390
// and 1300: search the card, open its details, Edit copies, press Foil, Save. It reads the database back (one foil row carrying the
// OLD added date, the nonfoil row gone, one ledger entry), draws /collection/history and expects the Finish changed tag, then presses
// Undo on the toast and Revert, and expects the nonfoil row back with its date. Before the fix the foil row takes the save's own date
// and the list reads "Edited in details", so the date and tag checks FAIL on main.
//
// WRITES the account's collection and history rows for one card, so it runs only on a scratch branch off local-dev, named twice:
// DATABASE_URL points at it and `--branch=<its neon.branch_id>` repeats it (assertScratchBranch refuses production, staging and
// local-dev). Its own rows are removed in `finally`.
//   PROBE_BASE=http://localhost:3721 node scripts/probe-collection-finish-correction.mjs --branch=br-...
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
// `.env` wins over the shell for E2E_AUDIT_USER_EMAIL (lib/env.mjs), so a +clerk_test address (code 424242) comes in as PROBE_USER_EMAIL.
const EMAIL = process.env.PROBE_USER_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const sql = neon(DATABASE_URL);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const BRANCH_ARG = process.argv.find((a) => a.startsWith("--branch="))?.slice("--branch=".length) ?? null;
const OLD_DATE = "2026-01-15T00:00:00.000Z";
const SIZES = { phone: { width: 390, height: 844, touch: true }, desktop: { width: 1300, height: 900, touch: false } };

let failed = 0;
const check = (width, label, ok, saw) => {
  if (!ok) failed++;
  console.log(`${ok ? "  ok  " : " FAIL "} [${width}] ${label}: ${saw}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const s = window.Clerk.client.signIn;
      let a = await s.create({ identifier: email });
      const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
      await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
      a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (a.status !== "complete") return `sign-in status: ${a.status}`;
      await window.Clerk.setActive({ session: a.createdSessionId });
      return null;
    } catch (e) { return e?.errors?.[0]?.longMessage ?? String(e); }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  return page.evaluate(() => window.Clerk.user.id);
}

/** A card the account does not own, printed in both nonfoil and foil under one printing, with a plain name the search finds first. */
async function pickCard(userId) {
  const [row] = await sql`
    select c.oracle_id, c.name, p.scryfall_id, p.set_code, p.collector_number
    from printings p join cards c on c.oracle_id = p.oracle_id
    where 'nonfoil' = any(p.finishes) and 'foil' = any(p.finishes) and c.name ~ '^[A-Z][a-z]+ [A-Z][a-z]+$'
      and not exists (select 1 from collection_items ci where ci.user_id = ${userId} and ci.oracle_id = c.oracle_id)
      and (select count(*) from cards c2 where c2.name = c.name) = 1
    order by c.name limit 1`;
  if (!row) throw new Error("no card to seed with");
  return row;
}

async function wipe(userId, oracleId) {
  await sql`update collection_history set reverted_by = null, reverts_id = null where user_id = ${userId} and rows::text like ${`%${oracleId}%`}`;
  await sql`delete from collection_history where user_id = ${userId} and rows::text like ${`%${oracleId}%`}`;
  await sql`delete from collection_items where user_id = ${userId} and oracle_id = ${oracleId}`;
}

const holdings = (userId, oracleId) =>
  sql`select finish, quantity, added_at from collection_items where user_id = ${userId} and oracle_id = ${oracleId} order by finish`;
const iso = (d) => (d ? new Date(d).toISOString() : null);

async function run(browser, name, { width, height, touch }) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: "block" });
  const page = await ctx.newPage();
  let userId = null;
  let card = null;
  try {
    userId = await signIn(page);
    card = await pickCard(userId);
    await sql`insert into collection_items (user_id, oracle_id, scryfall_id, set_code, collector_number, finish, quantity, condition, added_at, added_exact)
      values (${userId}, ${card.oracle_id}, ${card.scryfall_id}, ${card.set_code}, ${card.collector_number}, 'nonfoil', 2, 'NM', ${OLD_DATE}, true)`;
    // The column's own reading of the seeded date (the driver may shift it by the session zone): every later date is compared to this.
    const seeded = iso((await holdings(userId, card.oracle_id))[0]?.added_at);

    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    const sheet = page.getByRole("dialog", { name: "Search all cards" });
    for (let i = 0; i < 8 && !(await sheet.isVisible()); i++) {
      await page.getByRole("button", { name: "Search all cards", exact: true }).locator("visible=true").first().click();
      await sheet.waitFor({ timeout: 3_000 }).catch(() => {});
    }
    await sheet.getByRole("combobox").fill(card.name);
    const option = sheet.getByRole("option").first();
    await option.waitFor({ timeout: 30_000 });
    await option.click();
    const details = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: new RegExp(card.name, "i") }) });
    await details.first().waitFor({ timeout: 30_000 });
    const more = details.first().getByRole("button", { name: /All details/ }).locator("visible=true").first();
    if (await more.count()) await more.click();
    await details.getByRole("button", { name: /Edit copies/ }).locator("visible=true").first().click();
    const edit = page.getByRole("dialog", { name: "Edit copies" });
    await edit.waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => !document.body.textContent?.includes("Reading your copies"), null, { timeout: 30_000 });
    await edit.getByRole("button", { name: "Foil", exact: true }).first().click();
    await edit.getByRole("button", { name: "Save", exact: true }).click();

    const undo = page.getByRole("button", { name: "Undo", exact: true }).locator("visible=true").first();
    await undo.waitFor({ timeout: 60_000 });

    const after = await holdings(userId, card.oracle_id);
    check(name, "one foil holding stands, the nonfoil holding is gone", after.length === 1 && after[0].finish === "foil" && after[0].quantity === 2, JSON.stringify(after.map((r) => [r.finish, r.quantity])));
    check(name, "the foil holding keeps the added date", after[0] && iso(after[0].added_at) === seeded, `${after[0] ? iso(after[0].added_at) : "no row"} (seeded ${seeded})`);
    const [entry] = await sql`select kind, raised, lowered, jsonb_array_length(rows) as n from collection_history where user_id = ${userId} and rows::text like ${`%${card.oracle_id}%`} order by seq desc limit 1`;
    check(name, "one edit entry holds both rows and counts no copy up or down", entry?.kind === "edit" && entry.n === 2 && entry.raised === 0 && entry.lowered === 0, JSON.stringify(entry));

    // The History view, in a second tab so the toast's Undo stays live on the first.
    const history = await ctx.newPage();
    await history.goto(`${BASE}/collection/history`, { waitUntil: "domcontentloaded" });
    await history.getByText("Finish changed", { exact: true }).first().waitFor({ timeout: 30_000 }).then(
      () => check(name, "History reads the Finish changed tag", true, "drawn"),
      () => check(name, "History reads the Finish changed tag", false, "not drawn"),
    );
    // The count line states what moved ("N copies, nonfoil to foil"), never a zero net count.
    const entryText = await history.getByText("Finish changed", { exact: true }).first().evaluate((el) => (el.closest("li, article") ?? el.parentElement?.parentElement)?.textContent ?? "");
    const stated = /\d+ copies?, nonfoil to foil/.test(entryText) && !/\b0 copies/.test(entryText);
    check(name, "the correction's count line states what moved and never reads 0 copies", stated, entryText.slice(0, 120));
    if (process.env.PROBE_SHOTS) await history.screenshot({ path: `${process.env.PROBE_SHOTS}/history-${name}-${width}.png`, fullPage: true });
    await history.close();

    // Undo from the toast: the Revert dialog, then the nonfoil holding must come back with its date.
    const press = (label) =>
      page.evaluate((l) => {
        const el = [...document.querySelectorAll("button")].find((e) => e.textContent?.trim() === l && !e.disabled);
        el?.click();
        return Boolean(el);
      }, label);
    await press("Undo");
    const dialog = page.getByRole("dialog", { name: /^Revert/ });
    await dialog.waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => e.textContent?.trim() === "Revert" && !e.disabled), null, { timeout: 90_000 });
    await press("Revert");
    await dialog.waitFor({ state: "detached", timeout: 30_000 });
    // The dialog closes as the write lands: read until the holding flips back (up to 15s) rather than once.
    let back = await holdings(userId, card.oracle_id);
    for (let i = 0; i < 15 && !(back.length === 1 && back[0].finish === "nonfoil"); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      back = await holdings(userId, card.oracle_id);
    }
    check(name, "Undo brings the nonfoil holding back with its date", back.length === 1 && back[0].finish === "nonfoil" && iso(back[0].added_at) === seeded, JSON.stringify(back.map((r) => [r.finish, r.quantity, iso(r.added_at)])));
  } catch (error) {
    check(name, "walk completed", false, String(error?.message ?? error).split("\n").slice(0, 8).join(" / "));
  } finally {
    if (userId && card) await wipe(userId, card.oracle_id).catch((e) => console.log(`  cleanup failed: ${e?.message ?? e}`));
    await ctx.close();
  }
}

const [{ branch } = {}] = await sql`select current_setting('neon.branch_id', true) as branch`;
assertScratchBranch(branch, "probe:collection-finish-correction");
if (BRANCH_ARG !== branch) throw new Error(`pass --branch=<the scratch branch id>; this connection is ${branch}, --branch is ${BRANCH_ARG ?? "absent"}`);
await clerkSetup();
const browser = await chromium.launch();
for (const [name, size] of Object.entries(SIZES)) await run(browser, name, size);
await browser.close();
console.log(failed ? `${failed} FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
