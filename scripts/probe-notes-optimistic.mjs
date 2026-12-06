// probe:notes-optimistic: Mark done, Reopen and Delete on a deck note are Instant presses (Hugh, 2026-12-05: the app must always
// respond to a press). The move is drawn at the press, the request runs behind it, and a refusal takes it back and says why.
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on a deck of the probe's own, with every Server Action POST HELD 2 s:
//  - MARK DONE: within one animation frame of the press the box reads checked, no `[data-busy-edge]` or aria-busy draws on the
//    row and the box stays enabled; a second press on the box during the beat sends nothing (one held POST). Refused (the POST
//    aborted, so the action throws): the box is unchecked, the row is back in the open list and ONE `role=alert` line sits
//    under the row (inside its `li`) with the refusal copy; no toast.
//  - REOPEN: within one frame the row has left Done (the box reads unchecked, in the open list); a second press on the remounted row sends nothing. Refused with Done open: the
//    row is back under Done with the line under it. Refused after the reader closed Done: no row line, the deck toast names the
//    refusal and the note's words.
//  - DELETE (after its confirm pane): within one frame the row is gone, nothing busy draws, one request is out. Refused: the row is back in place with the line under it.
//
// WRITES: its own deck (three catalog cards) and its notes, all deleted in a `finally`, plus the account's About-seen columns
// (captured and restored). Refuses staging, production, local-dev and an unknown branch by `neon.branch_id` (`assertScratchBranch`).
// Run it against a scratch branch, never a shared database.
//
//   PROBE_BASE=http://localhost:<port> pnpm probe:notes-optimistic      PROBE_SHOTS=<dir> photographs each press.
//
// MUTATION: drop the `setAnticipated(...)` call at the top of `press` in deck-notes-panel.tsx (the move waits on the reply):
// every lit-state check fails.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { captureAboutSeen, markEveryEntrySeen, restoreAboutSeen } from "./lib/about-clear.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
const sql = neon(DATABASE_URL);
const REFUSED_DONE = "We couldn’t mark that note done. Try again.";
const REFUSED_REOPEN = "We couldn’t put that note back. Try again.";
const REFUSED_DELETE = "We couldn’t delete that note. Try again.";

let failures = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
};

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
  return page.evaluate(() => window.Clerk.user.id);
}

/** Hold every Server Action POST until `release`, or abort them (a thrown action) on `fail`. Counts what it held. */
async function holdActions(page) {
  const held = [];
  let mode = "hold";
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"] || mode === "pass") return route.fallback();
    held.push(route);
  });
  return {
    count: () => held.length,
    /** The press has reached the network and is held (a release or abort before that would let it through). */
    async sent() { for (let i = 0; i < 100 && held.length === 0; i += 1) await page.waitForTimeout(50); },
    async release() { mode = "pass"; for (const r of held.splice(0)) await r.fallback(); await page.unroute("**/*"); },
    async fail() { mode = "pass"; for (const r of held.splice(0)) await r.abort("failed"); await page.unroute("**/*"); },
  };
}

/** One animation frame: the press has drawn by the time a person could see the next frame; read while the request is held. */
const frame = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

let deckId = null;
let verified = false;
let aboutCapture = null;
let userId = null;

/** Replace the deck's notes, reload, and open Notes (and Done when `openDone`). Notes are created newest-first in the order given. */
async function fresh(page, segment, { open = [], done = [], openDone = false }) {
  await sql`delete from deck_notes where deck_id = ${deckId}::uuid`;
  let age = 0;
  for (const body of open) await sql`insert into deck_notes (deck_id, user_id, body, created_at) values (${deckId}::uuid, ${userId}, ${body}, now() - ${age++} * interval '1 minute')`;
  for (const body of done) await sql`insert into deck_notes (deck_id, user_id, body, created_at, done_at) values (${deckId}::uuid, ${userId}, ${body}, now() - ${age++} * interval '1 minute', now())`;
  await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
  await segment.waitFor({ timeout: 30_000 });
  await segment.click();
  const panel = onPage(page, 'section[aria-label="Notes"]');
  await panel.getByRole("listitem").first().waitFor();
  if (openDone) await panel.getByRole("button", { name: /^Done \(/ }).click();
  return panel;
}

/** What a pressed row reads: no busy edge, no aria-busy, the box enabled. */
const quiet = (row) => row.evaluate((li) => ({
  edge: li.querySelector("[data-busy-edge]") !== null,
  busy: li.querySelector("[aria-busy=true]") !== null,
  disabled: li.querySelector("[role=checkbox]")?.disabled ?? false,
}));

async function leg(browser, size) {
  const tag = String(size.width);
  const phone = size.width < 600;
  const context = await browser.newContext({ viewport: size, hasTouch: phone });
  const page = await context.newPage();
  const shot = (name) => (process.env.PROBE_SHOTS ? page.screenshot({ path: `${process.env.PROBE_SHOTS}/notes-optimistic-${tag}-${name}.png` }) : null);
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    const segment = onPage(page, "button").filter({ hasText: /^Notes/ }).first();
    await segment.waitFor({ timeout: 30_000 });
    const rowOf = (panel, text) => panel.getByRole("listitem").filter({ hasText: text });
    const lineIn = (row) => row.locator("[role=alert]").allTextContents();
    // Alerts outside any row with words in them: the deck toast (the route announcer is an empty alert).
    const toasts = () => page.evaluate(() => [...document.querySelectorAll("[role=alert]")].filter((a) => !a.closest("li") && (a.textContent ?? "").trim()).map((a) => a.textContent));

    // MARK DONE: lit at the press, quiet, a second press sends nothing, refused rolls back with the line under the row.
    let panel = await fresh(page, segment, { open: ["probe zeta", "probe eta"] });
    let gate = await holdActions(page);
    let row = rowOf(panel, "probe zeta");
    let box = row.getByRole("checkbox");
    await box.click();
    await frame(page);
    check(`${tag} done: the box reads checked within one frame of the press`, (await box.getAttribute("aria-checked")) === "true");
    let q = await quiet(row);
    check(`${tag} done: no busy edge, no aria-busy, box enabled`, !q.edge && !q.busy && !q.disabled, JSON.stringify(q));
    await shot("done-held");
    await gate.sent();
    await box.click({ force: true });
    await page.waitForTimeout(300);
    check(`${tag} done: a second press during the beat sends nothing`, gate.count() === 1, `held POSTs ${gate.count()}`);
    await page.waitForTimeout(1500);
    await gate.fail();
    await page.waitForTimeout(1200);
    row = rowOf(panel, "probe zeta");
    check(`${tag} done refused: the row is back, unchecked, in the open list`, (await row.getByRole("checkbox").getAttribute("aria-checked")) === "false" && (await panel.getByRole("button", { name: /^Done \(/ }).count()) === 0);
    let lines = await lineIn(row);
    check(`${tag} done refused: one line under the row with the refusal copy`, lines.length === 1 && lines[0].trim() === REFUSED_DONE, JSON.stringify(lines));
    check(`${tag} done refused: no toast`, (await toasts()).length === 0);
    await shot("done-refused");

    // REOPEN with Done open: leaves Done at the press; refused, it is back under Done with the line.
    panel = await fresh(page, segment, { open: ["probe theta"], done: ["probe iota", "probe kappa"], openDone: true });
    gate = await holdActions(page);
    row = rowOf(panel, "probe iota");
    await row.getByRole("checkbox").click();
    await frame(page);
    check(`${tag} reopen: the row reads unchecked within one frame and Done counts one less`,
      (await rowOf(panel, "probe iota").getByRole("checkbox").getAttribute("aria-checked")) === "false" && (await panel.getByRole("button", { name: /^Done \(1\)/ }).count()) === 1);
    q = await quiet(rowOf(panel, "probe iota"));
    check(`${tag} reopen: no busy edge, no aria-busy`, !q.edge && !q.busy, JSON.stringify(q));
    await shot("reopen-held");
    await gate.sent();
    await rowOf(panel, "probe iota").getByRole("checkbox").click({ force: true });
    await page.waitForTimeout(300);
    check(`${tag} reopen: a second press on the remounted row sends nothing`, gate.count() === 1, `held POSTs ${gate.count()}`);
    await page.waitForTimeout(1800);
    await gate.fail();
    await page.waitForTimeout(1200);
    row = rowOf(panel, "probe iota");
    check(`${tag} reopen refused: the row is back under Done, checked`, (await row.getByRole("checkbox").getAttribute("aria-checked")) === "true" && (await panel.getByRole("button", { name: /^Done \(2\)/ }).count()) === 1);
    lines = await lineIn(row);
    check(`${tag} reopen refused: one line under the row with the refusal copy`, lines.length === 1 && lines[0].trim() === REFUSED_REOPEN, JSON.stringify(lines));
    await shot("reopen-refused");

    // REOPEN, then the reader closes Done: the refused row is hidden, so the deck toast names it (no row line).
    panel = await fresh(page, segment, { open: ["probe theta"], done: ["probe lambda", "probe mu"], openDone: true });
    gate = await holdActions(page);
    await rowOf(panel, "probe lambda").getByRole("checkbox").click();
    await frame(page);
    await panel.getByRole("button", { name: /^Done \(/ }).click();
    await gate.sent();
    await gate.fail();
    await page.waitForTimeout(1500);
    const toast = await toasts();
    check(`${tag} reopen refused, Done closed: the toast names the refusal and the note`,
      toast.length === 1 && toast[0].includes(REFUSED_REOPEN) && toast[0].includes("probe lambda"), JSON.stringify(toast));
    check(`${tag} reopen refused, Done closed: no row line`, (await panel.locator("li [role=alert]").count()) === 0);
    await shot("reopen-toast");

    // DELETE after the confirm: the row is gone within one frame; a second press sends nothing; refused, it is back with the line.
    panel = await fresh(page, segment, { open: ["probe nu", "probe xi"] });
    gate = await holdActions(page);
    row = rowOf(panel, "probe nu");
    if (phone) {
      await row.getByRole("button", { name: "More for this note" }).click();
      await panel.getByRole("button", { name: "Delete", exact: true }).click();
    } else {
      await row.getByRole("button", { name: "Delete this note" }).click();
    }
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await frame(page);
    check(`${tag} delete: the row is gone within one frame of the confirm`, (await rowOf(panel, "probe nu").count()) === 0);
    check(`${tag} delete: no busy edge, no aria-busy`, (await page.locator("[data-busy-edge], [aria-busy=true]").count()) === 0);
    await shot("delete-held");
    await gate.sent();
    await page.waitForTimeout(300);
    check(`${tag} delete: one request is out`, gate.count() === 1, `held POSTs ${gate.count()}`);
    await page.waitForTimeout(1500);
    await gate.fail();
    await page.waitForTimeout(1200);
    row = rowOf(panel, "probe nu");
    check(`${tag} delete refused: the row is back in place`, (await row.count()) === 1);
    lines = await lineIn(row);
    check(`${tag} delete refused: one line under the row with the refusal copy`, lines.length === 1 && lines[0].trim() === REFUSED_DELETE, JSON.stringify(lines));
    await shot("delete-refused");
  } finally {
    await context.close();
  }
}

async function main() {
  const branch = (await sql`select current_setting('neon.branch_id', true) as id`)[0].id;
  if (process.env.VERCEL_ENV === "production") throw new Error("refusing to write notes on a production build");
  assertScratchBranch(branch, "probe:notes-optimistic");
  verified = true;
  console.log(`branch ${branch}`);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const probe = await browser.newContext();
    const page = await probe.newPage();
    userId = await signIn(page);
    aboutCapture = await captureAboutSeen(userId);
    await markEveryEntrySeen(userId);
    await probe.close();
    const [lead] = await sql`select oracle_id from cards where type_line ~ 'Legendary Creature' and commander_legal order by oracle_id limit 1`;
    const pool = await sql`select oracle_id from cards where commander_legal and layout = 'normal' and type_line !~ '(Land|Token|Basic)' and oracle_id <> ${lead.oracle_id}::uuid order by oracle_id limit 3`;
    if (pool.length < 3) throw new Error("catalog is too small, seed it first");
    const [made] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${`probe notes optimistic ${Date.now()}`}, ${lead.oracle_id}::uuid) returning id`;
    deckId = made.id;
    for (const c of pool) await sql`insert into deck_cards (deck_id, oracle_id, quantity) values (${deckId}::uuid, ${c.oracle_id}::uuid, 1)`;
    await leg(browser, { width: 1300, height: 900 });
    await leg(browser, { width: 390, height: 844 });
  } finally {
    await browser.close();
  }
}

main()
  .catch((error) => {
    failures += 1;
    console.error(error);
  })
  .finally(async () => {
    try {
      if (verified && deckId) await sql`delete from decks where id = ${deckId}::uuid`;
      if (aboutCapture) await restoreAboutSeen(aboutCapture);
    } catch (error) {
      failures += 1;
      console.error("cleanup failed", error);
    }
    console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
