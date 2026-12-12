// probe:tokens-optimistic — a token's Join and `I have one` presses draw their answer BEFORE the server answers
// (Hugh, 2026-12-05), and a refused press rolls back with the shipped refusal toast.
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on a deck whose cards make five fixture tokens, with every
// server-action POST HELD for 2 s (or failed outright):
//  - JOIN: pressing `Add to Shopping` on a token reads `aria-pressed=true` within one frame of the press, with the
//    action still unanswered and the button never disabled or busy; released, it stays joined.
//  - JOIN REFUSED: a failed action rolls the button back to unpressed and the deck toast says so (`role=alert`).
//  - HOLD: pressing `I have one` reads pressed, the Join control gone, and the Undo receipt up within one frame,
//    action unanswered; released, it stays held.
//  - HOLD REFUSED: a failed action rolls the mark back, takes the receipt away and says so.
//  - UNMARK of an upload-held copy (count 1): the row reads `✓ I have one`, pressing it reads unpressed within one
//    frame with the action held, and a refused press rolls it back with the toast (T9, any source unmarks).
//  - MANY: a token held in twos or more draws `✓ I have 3 ›` as a link to `/collection?quick=token`, never an unmark.
//
// The fixture is five tokens, their printings and `card_tokens` links to cards one of the account's decks holds,
// plus a `token_reads` marker if the account has none, and any ownership/join rows the presses wrote; all deleted in
// a `finally`. Needs a server on local-dev or a scratch branch. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:tokens-optimistic
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";
import { nativeDisabled } from "./lib/native-disabled.mjs";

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

const made = { tokens: [], reads: false };
let userId = null;

/** Two of the account's decks sharing at least one card, and three cards (the shared one first) to make tokens. */
async function pickDecks() {
  const rows = await sql`
    select a.deck_id as a, b.deck_id as b, a.oracle_id as shared
    from deck_cards a join deck_cards b on b.oracle_id = a.oracle_id and b.deck_id <> a.deck_id
    join decks da on da.id = a.deck_id and da.user_id = ${userId}
    join decks db on db.id = b.deck_id and db.user_id = ${userId}
    where (select count(*) from deck_cards x where x.deck_id = a.deck_id) >= 3
    order by a.deck_id, b.deck_id limit 1`;
  if (rows.length === 0) throw new Error("no two decks of this account share a card");
  const { a, b, shared } = rows[0];
  const more = await sql`select dc.oracle_id from deck_cards dc where dc.deck_id = ${a} and dc.oracle_id <> ${shared} order by dc.oracle_id limit 2`;
  if (more.length < 2) throw new Error("the first deck needs two more cards");
  const [art] = await sql`select image_uri from cards where image_uri is not null limit 1`;
  return { a, b, makers: [shared, ...more.map((r) => r.oracle_id)], art: art.image_uri };
}

async function seed(makers, art, deckA) {
  const names = ["Probe Goblin", "Probe Soldier", "Probe Treasure", "Probe Clue", "Probe Food"];
  for (let i = 0; i < names.length; i += 1) {
    const id = randomUUID();
    made.tokens.push(id);
    await sql`insert into tokens (oracle_id, name, type_line, colors, power, toughness, layout) values (${id}, ${names[i]}, ${"Token Creature — Probe"}, ${i === 2 ? [] : ["R"]}, ${"1"}, ${"1"}, ${"token"})`;
    await sql`insert into token_printings (scryfall_id, token_oracle_id, set_code, collector_number, image_uri, image_uri_small, finishes) values (${randomUUID()}, ${id}, ${"tprb"}, ${String(i + 1)}, ${art}, ${art}, ${["nonfoil"]})`;
    await sql`insert into card_tokens (card_oracle_id, token_oracle_id) values (${makers[i % 3]}, ${id})`;
  }
  // Clue is held once by an upload and Food three times: the two counts the deck's mark draws apart.
  await holdByUpload(made.tokens[3], 1);
  await holdByUpload(made.tokens[4], 3);
  const [read] = await sql`select 1 from token_reads where user_id = ${userId}`;
  if (!read) {
    await sql`insert into token_reads (user_id) values (${userId})`;
    made.reads = true;
  }
}

/** The account holds `quantity` of a token by an upload, with no hand row (what an unmark leaves is cleared first). */
async function holdByUpload(id, quantity) {
  await sql`delete from token_hand_counts where user_id = ${userId} and token_oracle_id = ${id}`;
  await sql`delete from token_hand_printings where user_id = ${userId} and token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${id})`;
  await sql`delete from token_ownership where user_id = ${userId} and token_oracle_id = ${id}`;
  await sql`insert into token_ownership (user_id, token_oracle_id, quantity, source) values (${userId}, ${id}, ${quantity}, ${"upload"})`;
}

/** A cleanup that fails leaves fixtures behind on a shared database: report it, and keep deleting the rest. */
async function tidy(label, run) {
  try {
    await run();
  } catch (error) {
    report(`cleanup: ${label}`, false, String(error?.message ?? error));
  }
}

async function cleanup() {
  for (const id of made.tokens) {
    await tidy(`joins of ${id}`, () => sql`delete from deck_token_joins where token_oracle_id = ${id}`);
    await tidy(`ownership of ${id}`, () => sql`delete from token_ownership where token_oracle_id = ${id}`);
    await tidy(`hand printings of ${id}`, () => sql`delete from token_hand_printings where token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${id})`);
    await tidy(`hand counts of ${id}`, () => sql`delete from token_hand_counts where token_oracle_id = ${id}`);
    await tidy(`links of ${id}`, () => sql`delete from card_tokens where token_oracle_id = ${id}`);
    await tidy(`printings of ${id}`, () => sql`delete from token_printings where token_oracle_id = ${id}`);
    await tidy(`token ${id}`, () => sql`delete from tokens where oracle_id = ${id}`);
  }
  if (made.reads) await tidy("read marker", () => sql`delete from token_reads where user_id = ${userId}`);
}

const row = (page, name) => page.locator("main li[data-token-state]:not([data-token-tile])").filter({ hasText: name }).first();

/** Hold every server-action POST until `release`, or abort them on `fail`. */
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

/** Two animation frames: "within one frame of the press", read while the held request is still out. */
const frame = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const tile = (page, name) => page.locator("main li[data-token-tile]").filter({ hasText: name }).first();

/** Card view: the tile's Join, held 2 s and refused, answers at the press the same way the row's does. */
async function tileLeg(browser, size, deck) {
  const tag = `@${size.width} tile`;
  const context = await browser.newContext({ viewport: size });
  await context.addInitScript(() => { try { localStorage.setItem("the99:deck-view", "card"); } catch {} });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deck}`, { waitUntil: "domcontentloaded" });
    await tile(page, "Probe Soldier").waitFor({ timeout: 60_000 });
    const jb = tile(page, "Probe Soldier").getByRole("button", { name: /Add the Probe Soldier token|Take the Probe Soldier token off/ });
    const alerts = () => page.locator("[role=alert]").filter({ hasText: /couldn.t save that/i }).count();
    for (const refused of [false, true]) {
      const mode = refused ? "refused" : "held 2 s";
      const gate = await holdActions(page);
      await jb.click();
      await frame(page);
      const j = { pressed: await jb.getAttribute("aria-pressed"), disabled: await nativeDisabled(jb), busy: await jb.getAttribute("aria-busy") };
      report(`${tag} join (${mode}): pressed within a frame, never disabled or busy`, j.pressed === "true" && !j.disabled && j.busy === null, JSON.stringify(j));
      if (refused) {
        await gate.fail();
        await page.waitForTimeout(1500);
        const back = await jb.getAttribute("aria-pressed");
        report(`${tag} join (refused): rolled back, with the refusal toast`, back === "false" && (await alerts()) >= 1, `pressed ${back}, alerts ${await alerts()}`);
      } else {
        await page.waitForTimeout(2000);
        await gate.release();
        await page.waitForTimeout(2500);
        report(`${tag} join (held 2 s): stays joined once answered`, (await jb.getAttribute("aria-pressed")) === "true", `pressed ${await jb.getAttribute("aria-pressed")}`);
        await jb.click();
        await page.waitForTimeout(2500);
      }
    }
  } finally {
    await context.close();
  }
}

async function leg(browser, size, deck) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deck}`, { waitUntil: "domcontentloaded" });
    await row(page, "Probe Soldier").waitFor({ timeout: 60_000 });
    const join = (name) => row(page, name).getByRole("button", { name: new RegExp(`Add the ${name} token|Take the ${name} token off`) });
    const have = (name) => row(page, name).getByRole("button", { name: new RegExp(`Mark the ${name} token|Unmark the ${name} token`) });
    const alerts = () => page.locator("[role=alert]").filter({ hasText: /couldn.t save that/i }).count();

    for (const refused of [false, true]) {
      const mode = refused ? "refused" : "held 2 s";
      // JOIN
      let gate = await holdActions(page);
      const jb = join("Probe Soldier");
      await jb.click();
      await frame(page);
      const j = { pressed: await jb.getAttribute("aria-pressed"), disabled: await nativeDisabled(jb), busy: await jb.getAttribute("aria-busy"), label: await jb.textContent() };
      report(`${tag} join (${mode}): pressed within a frame, never disabled or busy`, j.pressed === "true" && !j.disabled && j.busy === null, JSON.stringify(j));
      if (refused) {
        await gate.fail();
        await page.waitForTimeout(1500);
        const back = await jb.getAttribute("aria-pressed");
        report(`${tag} join (refused): rolled back, with the refusal toast`, back === "false" && (await alerts()) >= 1, `pressed ${back}, alerts ${await alerts()}`);
      } else {
        await page.waitForTimeout(2000);
        await gate.release();
        await page.waitForTimeout(2500);
        report(`${tag} join (held 2 s): stays joined once answered`, (await jb.getAttribute("aria-pressed")) === "true", `pressed ${await jb.getAttribute("aria-pressed")}`);
        // Leave it as found for the next pass.
        await jb.click();
        await page.waitForTimeout(2500);
      }

      // HOLD
      gate = await holdActions(page);
      const hb = have("Probe Treasure");
      await hb.click();
      await frame(page);
      const h = {
        pressed: await hb.getAttribute("aria-pressed"), disabled: await nativeDisabled(hb),
        joinGone: (await join("Probe Treasure").count()) === 0,
        receipt: await page.getByText("Probe Treasure token marked as yours.").count(),
      };
      report(`${tag} hold (${mode}): pressed, Join gone and the receipt up within a frame, never disabled`, h.pressed === "true" && !h.disabled && h.joinGone && h.receipt >= 1, JSON.stringify(h));
      if (refused) {
        await gate.fail();
        await page.waitForTimeout(1500);
        const back = {
          pressed: await hb.getAttribute("aria-pressed"), joinBack: (await join("Probe Treasure").count()) === 1,
          receipt: await page.getByText("Probe Treasure token marked as yours.").count(), alerts: await alerts(),
        };
        report(`${tag} hold (refused): rolled back, receipt gone, refusal toast up`, back.pressed === "false" && back.joinBack && back.receipt === 0 && back.alerts >= 1, JSON.stringify(back));
      } else {
        await gate.release();
        await page.waitForTimeout(2500);
        report(`${tag} hold (held 2 s): stays held once answered`, (await hb.getAttribute("aria-pressed")) === "true", `pressed ${await hb.getAttribute("aria-pressed")}`);
        await hb.click();
        await page.waitForTimeout(2500);
      }

      // UNMARK of a copy an upload holds (count 1): any source unmarks.
      gate = await holdActions(page);
      const ub = have("Probe Clue");
      const before = await ub.getAttribute("aria-pressed");
      await ub.click();
      await frame(page);
      const u = { before, pressed: await ub.getAttribute("aria-pressed"), disabled: await nativeDisabled(ub), busy: await ub.getAttribute("aria-busy") };
      report(`${tag} unmark upload-held (${mode}): unpressed within a frame, never disabled or busy`, u.before === "true" && u.pressed === "false" && !u.disabled && u.busy === null, JSON.stringify(u));
      if (refused) {
        await gate.fail();
        await page.waitForTimeout(1500);
        const back = await ub.getAttribute("aria-pressed");
        report(`${tag} unmark upload-held (refused): rolled back, with the refusal toast`, back === "true" && (await alerts()) >= 1, `pressed ${back}, alerts ${await alerts()}`);
      } else {
        await page.waitForTimeout(2000);
        await gate.release();
        await page.waitForTimeout(2500);
        report(`${tag} unmark upload-held (held 2 s): stays unmarked once answered`, (await ub.getAttribute("aria-pressed")) === "false", `pressed ${await ub.getAttribute("aria-pressed")}`);
        // Put the upload's copy back for the next pass, and load the page again to read it.
        await holdByUpload(made.tokens[3], 1);
        await page.goto(`${BASE}/decks/${deck}`, { waitUntil: "domcontentloaded" });
        await row(page, "Probe Clue").waitFor({ timeout: 60_000 });
        // The page is server-drawn first: a press before it hydrates does nothing, so let it settle.
        await page.waitForLoadState("networkidle");
      }
    }

    // MANY: two or more held is a link to the collection's tokens, never an unmark.
    const many = row(page, "Probe Food");
    const link = many.getByRole("link", { name: /You have 3 Probe Food tokens/ });
    const m = { text: (await link.textContent())?.trim(), href: await link.getAttribute("href"), unmark: await many.getByRole("button", { name: /Unmark the Probe Food token/ }).count() };
    report(`${tag} many: a link to the collection's tokens, no unmark`, m.text === "✓ I have 3 ›" && m.href === "/collection?quick=token" && m.unmark === 0, JSON.stringify(m));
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
  const { a, makers, art } = await pickDecks();
  await seed(makers, art, a);
  for (const size of WIDTHS) { await leg(browser, size, a); await tileLeg(browser, size, a); }
} finally {
  await browser.close();
  await cleanup();
}
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
