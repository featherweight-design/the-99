// A token's neighbor peek in the details carousel draws the deck's pick for that token, and a pick made in the sheet
// reaches the peeks and the row behind it without a reload (#3439).
//
// The claim, as the player sees it: on a deck page, open one token's details. The peek of the next (or previous) token
// shows the printing the deck uses for it, the same art its row and its own details show, never the printing it would
// fall back to unpicked. Then pick another printing for the open token: its row repaints, and opening the neighbor's
// details shows the open token's peek at the new pick. Measured at 1300x900 (the desktop neighbor plates) and 390x844
// (the phone peeks), by the Scryfall id in the art the peek paints.
//
// It needs a deck making two tokens, each with two held printings with art, the second token picked at its lesser
// printing. No shared fixture has that: seed it on a SCRATCH branch (never local-dev, staging or production) and hand it
// over as PROBE_TOKEN_PEEK_FIXTURE, a JSON file
// `{ deckId, tokens: [{ id, name, def: { set, cn, id }, alt: { set, cn, id } }, ...] }`, where `def` is the printing
// drawn unpicked and `tokens[1]` is already picked at `alt`. It WRITES the deck's pick for `tokens[0]` and puts the
// default back through the same picker in a `finally`, asserting the cleanup landed.
//
//   PROBE_BASE=http://localhost:3439 PROBE_TOKEN_PEEK_FIXTURE=<file> node scripts/probe-token-peek-draws-pick.mjs
import { readFileSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertNotSharedBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!process.env.PROBE_TOKEN_PEEK_FIXTURE) throw new Error("Set PROBE_TOKEN_PEEK_FIXTURE (see the header).");
const FX = JSON.parse(readFileSync(process.env.PROBE_TOKEN_PEEK_FIXTURE, "utf8"));
const [A, B] = FX.tokens;
// It WRITES through the dev server, so it fails closed on where: a server on this machine only, reading a database
// that is neither staging nor production (by `neon.branch_id` of the DATABASE_URL the server reads too).
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`probe:token-peek-pick refuses ${BASE}: it writes, so a local dev server only.`);
const [where] = await neon(requireEnv(["DATABASE_URL"]).DATABASE_URL)`select current_setting('neon.branch_id', true) as branch`;
assertNotSharedBranch(where?.branch, "probe:token-peek-pick");
const WIDTHS = [{ width: 1300, height: 900, mobile: false }, { width: 390, height: 844, mobile: true }];

let failures = 0;
const report = (label, ok, saw = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${saw ? ` (${saw})` : ""}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const err = await page.evaluate(async ([email, password]) => {
    try {
      const si = window.Clerk.client.signIn;
      let a = email.includes("+clerk_test") ? await si.create({ identifier: email }) : await si.create({ identifier: email, password });
      if (a.status === "needs_first_factor" || a.status === "needs_client_trust") {
        const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
        await si.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
        a = await si.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (a.status !== "complete") return a.status;
      await window.Clerk.setActive({ session: a.createdSessionId });
      return null;
    } catch (e) { return e?.errors?.[0]?.longMessage ?? String(e); }
  }, [EMAIL, PASSWORD]);
  if (err) throw new Error(`sign-in failed: ${err}`);
}

const tokenRow = (page, t) => page.locator("main li[data-token-state]").filter({ hasText: t.name }).first();

async function loadDeck(page) {
  await page.goto(`${BASE}/decks/${FX.deckId}`, { waitUntil: "load" });
  await tokenRow(page, A).waitFor({ timeout: 60_000 });
}

/** Every art URL an element and its descendants paint: `<img>` sources and CSS backgrounds. */
const paints = (el) => [el, ...el.querySelectorAll("*")].flatMap((e) => {
  const out = [];
  if (e instanceof HTMLImageElement) out.push(e.currentSrc || e.src);
  const bg = getComputedStyle(e).backgroundImage;
  if (bg && bg !== "none") out.push(bg);
  return out;
}).join(" ");

/** Which of token `t`'s two printings painted art is: "alt", "def", or what it painted instead. */
const which = (art, t) => (art.includes(t.alt.id) ? "alt" : art.includes(t.def.id) ? "def" : `neither: ${art.slice(0, 120) || "no art"}`);

/** The row's painted art, as `which` names it. */
const rowArt = async (page, t) => which(await tokenRow(page, t).evaluate(paints), t);

/** The neighbor peek (desktop plate or phone peek) that leads to token `t`, as `which` names its art, once the
 *  carousel has read the neighbor (the read is what used to swap the pick for the default). */
async function peekArt(page, t) {
  const peek = page.locator(`button:is([aria-label="Next card: ${t.name}"], [aria-label="Previous card: ${t.name}"]):visible`).first();
  await peek.waitFor({ state: "attached", timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2_000);
  return which(await peek.evaluate(paints), t);
}

/** Opens token `t`'s details from its row, at the sheet's first state (the phone's peek height, where the peeks show). */
async function openDetails(page, t) {
  await tokenRow(page, t).getByRole("button", { name: t.name, exact: true }).first().click();
  const dialog = page.getByRole("dialog").last();
  await dialog.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1_200);
  return dialog;
}

/** Closes every open sheet. */
async function closeAll(page) {
  for (let i = 0; i < 4 && (await page.getByRole("dialog").count()) > 0; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
  }
}

const shows = async (dialog, p) => (await dialog.getByText(new RegExp(`\\b${p.set}\\b[^\\n]{0,6}\\b${p.cn}\\b`)).count()) > 0;

/** Picks printing `p` in the open sheet's picker (the phone's under "Show all details") and waits for the write. */
async function pick(page, dialog, p) {
  const more = dialog.getByRole("button", { name: "Show all details" });
  if (await more.isVisible()) { await more.click(); await page.waitForTimeout(800); }
  await dialog.getByRole("button", { name: /printings? (you own|owned)/i }).first().click();
  await page.waitForTimeout(800);
  const radio = page.getByRole("radio", { name: new RegExp(`${p.set}.*${p.cn}`, "i") }).first();
  await radio.waitFor({ timeout: 10_000 });
  await radio.click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1_500);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const tag = `${w.width}`;
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, isMobile: w.mobile, hasTouch: w.mobile, serviceWorkers: "block" });
    const page = await context.newPage();
    let picked = false;
    try {
      await signIn(page);
      await loadDeck(page);
      report(`${tag}: ${B.name}'s row paints its deck pick`, (await rowArt(page, B)) === "alt", await rowArt(page, B));
      await openDetails(page, A);
      const bPeek = await peekArt(page, B);
      report(`${tag}: from ${A.name}'s details, ${B.name}'s peek draws its deck pick`, bPeek === "alt", `${bPeek}, want alt ${B.alt.set} ${B.alt.cn}`);

      picked = true;
      await pick(page, page.getByRole("dialog").last(), A.alt);
      await closeAll(page);
      let aRow = await rowArt(page, A);
      for (let i = 0; i < 20 && aRow !== "alt"; i++) { await page.waitForTimeout(500); aRow = await rowArt(page, A); }
      report(`${tag}: the pick in the sheet repaints ${A.name}'s row behind it`, aRow === "alt", aRow);

      await openDetails(page, B);
      const aPeek = await peekArt(page, A);
      report(`${tag}: from ${B.name}'s details, ${A.name}'s peek draws the new pick`, aPeek === "alt", `${aPeek}, want alt ${A.alt.set} ${A.alt.cn}`);
      await closeAll(page);
    } finally {
      if (picked) {
        try {
          await closeAll(page);
          await loadDeck(page);
          await pick(page, await openDetails(page, A), A.def);
          await closeAll(page);
          await loadDeck(page);
          report(`${tag}: cleanup put ${A.name}'s default printing back`, await shows(await openDetails(page, A), A.def));
        } catch (e) { report(`${tag}: cleanup put the default printing back`, false, String(e).slice(0, 160)); }
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "all checks passed" : `${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
