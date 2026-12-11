// probe:token-edit-optimistic: a token's Edit copies Save and the Tokens chip answer at the press (task 8.12, PR 6;
// design P1, P2, P3; press-registry rows "Edit copies Save (token)" and "Tokens chip (Cards)").
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on /collection with one fixture token the account holds 3 of
// (a hand count), with every server-action POST HELD for 2 s (or failed outright):
//  - CHIP: pressing Tokens lights it (`aria-pressed=true`), mirrors `?quick=token` and shows the token row within two frames.
//  - SAVE (raise to 4): the sheet closes within two frames, action unanswered; the Undo toast `Saved. <name> ×4.` draws once answered.
//  - SAVE REFUSED: the sheet still closes within two frames, and the shipped "We couldn't confirm that saved" toast says so once.
//  - FOIL SPLIT (token foil, PR B): raise to 4, give one copy the foil finish (the count dropdown, choose 1), Save; the sheet closes
//    within two frames, the split is written once answered (one foil copy of four, in the hand layer), and the Collection row
//    draws the part-foil tally ("1") beside the name after the re-read.
//  - REMOVE (to 0): the sheet closes within two frames, action unanswered; the removal toast draws once answered.
//
// Fixture: one token, one printing and a hand count of 3 for the signed-in account; deleted in a `finally`. Needs a
// server on local-dev or a scratch branch. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:token-edit-optimistic
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(DATABASE_URL);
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
  await clerkSetup();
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
  const id = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!id) throw new Error("Clerk sign-in finished with no user id");
  return id;
}

const made = { token: null };
let userId = null;
const NAME = "Probe Edit Treasure";

async function seed() {
  const id = randomUUID();
  made.token = id;
  const [art] = await sql`select image_uri from cards where image_uri is not null limit 1`;
  await sql`insert into tokens (oracle_id, name, type_line, colors, power, toughness, layout) values (${id}, ${NAME}, ${"Token Artifact — Treasure"}, ${[]}, ${null}, ${null}, ${"token"})`;
  await sql`insert into token_printings (scryfall_id, token_oracle_id, set_code, collector_number, image_uri, image_uri_small, finishes) values (${randomUUID()}, ${id}, ${"tprb"}, ${"1"}, ${art.image_uri}, ${art.image_uri}, ${["nonfoil", "foil"]})`;
  await sql`insert into token_hand_counts (user_id, token_oracle_id, quantity) values (${userId}, ${id}, ${3})`;
}

async function cleanup() {
  if (!made.token) return;
  const id = made.token;
  for (const [label, run] of [
    ["hand printings", () => sql`delete from token_hand_printings where token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${id})`],
    ["hand counts", () => sql`delete from token_hand_counts where token_oracle_id = ${id}`],
    ["ownership", () => sql`delete from token_ownership where token_oracle_id = ${id}`],
    ["printings", () => sql`delete from token_printings where token_oracle_id = ${id}`],
    ["token", () => sql`delete from tokens where oracle_id = ${id}`],
  ]) {
    try { await run(); } catch (error) { report(`cleanup: ${label}`, false, String(error?.message ?? error)); }
  }
}

async function holdActions(page) {
  const held = [];
  let mode = "hold";
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"] || mode === "pass") return route.fallback();
    held.push(route);
  });
  return {
    async release() { mode = "pass"; for (const r of held.splice(0)) await r.fallback(); await page.unroute("**/*"); },
    async fail() { mode = "pass"; for (const r of held.splice(0)) await r.abort("failed"); await page.unroute("**/*"); },
  };
}
const frame = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

/** From /collection with the Tokens chip on: open the token's details, then its Edit copies sheet. */
async function openSheet(page) {
  // A reload can land on the details it left open (the URL keeps it): then the tile is behind it, and the details are where we are.
  const open = page.getByRole("button", { name: /Edit copies|^All details/ }).locator("visible=true").first();
  if (!(await open.waitFor({ timeout: 1500 }).then(() => true, () => false))) {
    await page.getByRole("button", { name: new RegExp(NAME) }).locator("visible=true").first().click();
  }
  // On a phone the details sheet opens at its peek; "All details" lifts it to where Edit copies is.
  const all = page.getByRole("button", { name: /^All details/ }).locator("visible=true").first();
  if (await all.waitFor({ timeout: 4000 }).then(() => true, () => false)) await all.click();
  await page.getByRole("button", { name: /Edit copies/ }).locator("visible=true").first().click();
  const edit = page.getByRole("dialog", { name: "Edit copies" });
  await edit.waitFor({ timeout: 30_000 });
  await edit.getByRole("button", { name: /^Save$|^Remove from collection$/ }).first().waitFor({ timeout: 30_000 });
  return edit;
}

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    const chip = page.getByRole("button", { name: /^Tokens/ }).locator("visible=true").first();
    await chip.waitFor({ timeout: 60_000 });
    let gate = await holdActions(page);
    await chip.click();
    await frame(page);
    const c = { pressed: await chip.getAttribute("aria-pressed"), url: new URL(page.url()).searchParams.get("quick"), row: await page.getByText(NAME).count() };
    report(`${tag} Tokens chip: lit, mirrored and the token listed within two frames`, c.pressed === "true" && c.url === "token" && c.row >= 1, JSON.stringify(c));
    await gate.release();

    for (const mode of ["raise held 2 s", "raise refused", "foil split held 2 s", "remove held 2 s"]) {
      const edit = await openSheet(page);
      const refused = mode.includes("refused");
      const remove = mode.startsWith("remove");
      const foil = mode.startsWith("foil");
      const field = edit.locator('button[aria-label="More"]:not([disabled])').first();
      if (remove) {
        await edit.getByRole("button", { name: "Remove from collection" }).click();
      } else if (foil) {
        await field.click();
        const line = edit.getByRole("listitem").filter({ has: page.getByRole("button", { name: "More", exact: true }) }).first();
        const trigger = line.locator('[aria-label="Foil: How many are foil?"]');
        await trigger.scrollIntoViewIfNeeded();
        await trigger.click();
        await page.getByRole("option", { name: "1 foil", exact: true }).click();
      } else {
        await field.click();
      }
      gate = await holdActions(page);
      await edit.getByRole("button", { name: /^(Save|Remove \d+ cop(y|ies))$/ }).first().click();
      await frame(page);
      const closed = (await page.getByRole("dialog", { name: "Edit copies" }).count()) === 0;
      report(`${tag} token Save (${mode}): sheet closed within two frames, action unanswered`, closed, `closed ${closed}`);
      if (refused) {
        await gate.fail();
        await page.waitForTimeout(1500);
        const said = (await page.getByText(/couldn.t confirm that saved/i).count()) >= 1;
        report(`${tag} token Save (refused): the refusal toast says so`, said, `toast ${said}`);
      } else {
        await page.waitForTimeout(2000);
        await gate.release();
        await page.waitForTimeout(2500);
        const toast = remove ? /removed/i : /Saved\./;
        const up = (await page.getByText(toast).count()) >= 1;
        report(`${tag} token Save (${mode}): the receipt toast draws once answered`, up, `toast ${up}`);
        if (foil) {
          const [w] = await sql`select coalesce((select sum(quantity) from token_hand_printings where finish = 'foil' and token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${made.token})), 0)::int
            + coalesce((select foil_quantity from token_hand_counts where user_id = ${userId} and token_oracle_id = ${made.token}), 0)::int as foil`;
          report(`${tag} token Save (foil split): one foil copy of four is written`, w.foil === 1, `foil ${w.foil}`);
          await page.reload({ waitUntil: "domcontentloaded" });
          const row = page.getByText(NAME).first();
          await row.waitFor({ timeout: 60_000 });
          const tally = await page.locator('[data-testid="foil-tally"]').filter({ visible: true }).count();
          report(`${tag} token Save (foil split): the row draws the part-foil tally`, tally >= 1, `tallies ${tally}`);
          // Details (R1b, Q2): the fixture's foil copy names no printing, so details draw the row's tally beside the owned
          // count (the unnamed foil counted) and no film over the art (no printing carries it).
          // The reload may reopen details from the address bar (the card is mirrored there): click the tile only when it is not.
          const details = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: NAME }) }).first();
          const reopened = await details.waitFor({ timeout: 5_000 }).then(() => true, () => false);
          if (!reopened) await page.getByRole("button", { name: NAME }).locator("visible=true").first().click();
          await details.waitFor({ timeout: 30_000 });
          // The phone opens on the peek, which holds no receipt: All details shows it.
          const all = details.getByRole("button", { name: /^All details/ }).locator("visible=true");
          if (await all.count()) await all.first().click();
          await page.waitForTimeout(1500);
          const film = await details.locator("[data-foil]").count();
          const held = await details.locator('[data-testid="foil-tally"]').filter({ visible: true }).count();
          report(`${tag} token Save (foil split): details draw the tally and no film (foil on no printing)`, film === 0 && held >= 1, `film ${film}, tally ${held}`);
          await page.keyboard.press("Escape");
        }
      }
      // Put the count back to 3 for the next pass.
      await sql`delete from token_hand_printings where token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${made.token})`;
      await sql`update token_hand_counts set quantity = 3, foil_quantity = 0 where user_id = ${userId} and token_oracle_id = ${made.token}`;
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByText(NAME).first().waitFor({ timeout: 60_000 });
    }
    // Part foil on a named printing (part-foil ruling R6): the Collection tile draws the film over the drawn printing,
    // as card details does, beside the ✦1 tally. The fixture's printing holds 2 nonfoil and 1 foil of the 3.
    const [tp] = await sql`select scryfall_id from token_printings where token_oracle_id = ${made.token}`;
    await sql`insert into token_hand_printings (user_id, token_printing_id, finish, quantity) values (${userId}, ${tp.scryfall_id}, 'nonfoil', 2), (${userId}, ${tp.scryfall_id}, 'foil', 1)`;
    // The grid at both widths (the phone opens on rows, which draw no film of their own).
    await page.goto(`${BASE}/collection?quick=token&view=grid`, { waitUntil: "domcontentloaded" });
    const tile = page.locator("main button").filter({ hasText: NAME }).filter({ has: page.locator("[data-foil], [data-testid='foil-tally']") }).locator("visible=true").first();
    await tile.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1000);
    const t = { film: await tile.locator("[data-foil]").count(), tally: await tile.locator('[data-testid="foil-tally"]').count() };
    report(`${tag} part-foil printing: the Collection token tile draws the film and the tally`, t.film >= 1 && t.tally >= 1, JSON.stringify(t));
    await sql`delete from token_hand_printings where token_printing_id = ${tp.scryfall_id}`;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch();
try {
  const ctx0 = await browser.newContext();
  const page0 = await ctx0.newPage();
  userId = await signIn(page0);
  await ctx0.close();
  await seed();
  for (const size of WIDTHS) await leg(browser, size);
} finally {
  await browser.close();
  await cleanup();
}
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
