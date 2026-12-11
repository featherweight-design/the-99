// probe:token-add-save: Add cards Save with a token waits on the server and says so at the press (task 8.12, PR 7a-2;
// design P4 "Save in Add cards stays Waits", G6; press-registry row "Add cards Save (cards and tokens)").
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on /collection with one fixture token the account does not hold,
// with every server-action POST HELD for 2 s:
//  - PICK: typing the token's name lists it with a Token tag, and picking it opens a line with no printing step.
//  - WAITS: pressing Save draws it waiting (`aria-busy` + `aria-disabled`, label unchanged) within two frames, the sheet stays open (no receipt yet), and a second press
//    sends no second action.
//  - ANSWERED: released, the receipt reads `1 token added` and History holds one entry whose token_rows name the token.
//  - REFUSED: an aborted action keeps the list, shows the failure line inside the sheet and offers Try again.
//  - FOIL (token foil, the #3883 regression): the token line's Foil chip is pressable and lights; saved, the hand count
//    holds one unnamed foil copy (foil_quantity 1, no printing named), and after a reload the Collection's token tile
//    draws the foil glint (one copy, all foil: F2's glint alone) and no film (no printing carries it). With the fix reverted the chip is unavailable and this fails.
//
// Fixture: one token and one printing for the signed-in account, plus any history/hand rows the presses wrote; all
// deleted in a `finally`. Needs a server on a branch that is not production or staging (it writes only its own rows). Refuses both by branch id.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:token-add-save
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
const NAME = "Probe Add Treasure";

async function seed() {
  const id = randomUUID();
  made.token = id;
  const [art] = await sql`select image_uri from cards where image_uri is not null limit 1`;
  await sql`insert into tokens (oracle_id, name, type_line, colors, power, toughness, layout) values (${id}, ${NAME}, ${"Token Artifact — Treasure"}, ${[]}, ${null}, ${null}, ${"token"})`;
  await sql`insert into token_printings (scryfall_id, token_oracle_id, set_code, collector_number, image_uri, image_uri_small, finishes) values (${randomUUID()}, ${id}, ${"tprb"}, ${"1"}, ${art.image_uri}, ${art.image_uri}, ${["nonfoil"]})`;
}

async function cleanup() {
  if (!made.token) return;
  const id = made.token;
  for (const [label, run] of [
    ["history", () => sql`delete from collection_history where user_id = ${userId} and token_rows::text like ${"%" + id + "%"}`],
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

async function openAdd(page) {
  await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Add cards/ }).locator("visible=true").first().click();
  const dialog = page.getByRole("dialog", { name: "Add cards" });
  await dialog.waitFor({ timeout: 30_000 });
  return dialog;
}

async function pickToken(dialog) {
  const field = dialog.getByRole("combobox");
  await field.fill(NAME);
  const option = dialog.getByRole("option", { name: new RegExp(NAME) });
  await option.waitFor({ timeout: 30_000 });
  const tagged = await option.getByText("Token", { exact: true }).count();
  await field.press("Enter");
  await dialog.getByText(/1 line/).waitFor({ timeout: 10_000 });
  return tagged;
}

/** Foil on the token line, Save, then the write and the Collection tile after a reload. */
async function foilLeg(page, dialog, tag) {
  const chip = dialog.locator('[data-finish-chip="foil"] button').first();
  const enabled = await chip.isEnabled().catch(() => false);
  if (enabled) await chip.click();
  await frame(page);
  const lit = (await chip.getAttribute("aria-pressed").catch(() => null)) === "true";
  report(`${tag} token Foil: the chip is pressable and lights`, enabled && lit, `enabled ${enabled}, pressed ${lit}`);
  if (!lit) return;
  await dialog.getByRole("button", { name: /^Save/ }).click();
  await dialog.getByText("1 token added", { exact: true }).waitFor({ timeout: 15_000 });
  const [w] = await sql`select quantity, foil_quantity from token_hand_counts where user_id = ${userId} and token_oracle_id = ${made.token}`;
  const [{ named }] = await sql`select count(*)::int as named from token_hand_printings where user_id = ${userId} and token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${made.token})`;
  report(`${tag} token Foil: saved as one unnamed foil copy of one`, w?.quantity === 1 && w?.foil_quantity === 1 && named === 0, `count ${w?.quantity}, foil ${w?.foil_quantity}, named ${named}`);
  await page.goto(`${BASE}/collection?quick=token&view=grid`, { waitUntil: "domcontentloaded" });
  const tile = page.locator("main button").filter({ hasText: NAME }).locator("visible=true").first();
  await tile.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1000);
  // One copy, all foil: the F2 mark is the glint alone (a part-foil stack adds its count); no printing, so no film.
  const t = { glint: await tile.locator('[data-testid="foil-mark"][data-finish="foil"]').count(), film: await tile.locator("[data-foil]").count() };
  report(`${tag} token Foil: after a reload the tile draws the foil glint and no film`, t.glint === 1 && t.film === 0, JSON.stringify(t));
  await sql`delete from collection_history where user_id = ${userId} and token_rows::text like ${"%" + made.token + "%"}`;
  await sql`delete from token_hand_counts where user_id = ${userId} and token_oracle_id = ${made.token}`;
  await sql`delete from token_ownership where user_id = ${userId} and token_oracle_id = ${made.token}`;
}

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    for (const mode of ["held 2 s", "refused", "foil"]) {
      let dialog = await openAdd(page);
      const tagged = await pickToken(dialog);
      const choosing = await dialog.getByText(/Choose a printing/i).count();
      report(`${tag} token pick (${mode}): tagged result, no printing step`, tagged >= 1 && choosing === 0, `tag ${tagged}, choose ${choosing}`);
      if (mode === "foil") {
        await foilLeg(page, dialog, tag);
        continue;
      }
      const posts = [];
      page.on("request", (r) => { if (r.method() === "POST" && r.headers()["next-action"]) posts.push(r.url()); });
      const gate = await holdActions(page);
      // Hold the button itself: its label stays the same while it waits, but its state is what the probe reads.
      const save = await dialog.getByRole("button", { name: /^Save/ }).elementHandle();
      await save.click();
      await frame(page);
      const label = (await save.textContent())?.trim();
      const busy = (await save.getAttribute("aria-busy")) === "true" && (await save.getAttribute("aria-disabled")) === "true" && !(await save.evaluate((e) => e.disabled)); // native `disabled` only: Playwright's isDisabled() counts aria-disabled too
      const open = (await page.getByRole("dialog", { name: "Add cards" }).count()) === 1;
      const receipt = await dialog.getByText(/token added/).count();
      report(`${tag} token Save (${mode}): waiting (aria-busy, label kept) within two frames, sheet open, no receipt`, /^Save/.test(label ?? "") && busy && open && receipt === 0, `label ${label}, busy ${busy}, open ${open}, receipt ${receipt}`);
      await save.click({ force: true }).catch(() => {});
      await page.waitForTimeout(500);
      report(`${tag} token Save (${mode}): a second press sends nothing`, posts.length === 1, `posts ${posts.length}`);
      if (mode === "refused") {
        await gate.fail();
        await dialog.getByRole("button", { name: "Try again" }).waitFor({ timeout: 10_000 });
        const kept = await dialog.getByText(/1 line/).count();
        report(`${tag} token Save (refused): list kept, Try again offered inside the sheet`, kept >= 1, `kept ${kept}`);
      } else {
        await page.waitForTimeout(2000);
        await gate.release();
        await dialog.getByText("1 token added", { exact: true }).waitFor({ timeout: 15_000 });
        const [{ n }] = await sql`select count(*)::int as n from collection_history where user_id = ${userId} and token_rows::text like ${"%" + made.token + "%"}`;
        report(`${tag} token Save (${mode}): receipt reads 1 token added, one History entry`, n === 1, `history ${n}`);
        await sql`delete from collection_history where user_id = ${userId} and token_rows::text like ${"%" + made.token + "%"}`;
        await sql`delete from token_hand_counts where user_id = ${userId} and token_oracle_id = ${made.token}`;
        await sql`delete from token_ownership where user_id = ${userId} and token_oracle_id = ${made.token}`;
      }
      page.removeAllListeners("request");
    }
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
