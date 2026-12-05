// The Price limit draws at once (Hugh, 2026-12-05): saving a limit left the old figure and the old `N over` count on
// screen until the server answered and the page re-rendered, then both jumped. The probe holds the save's POST for
// 2.5s, presses Save on the real control, and reads the To buy box 400ms later, at 390 and 1300:
//   - the box already shows the new figure;
//   - the box text already differs from before the press (the over-count moved with the figure);
//   - once the server has answered the box reads the same: no second jump.
// It writes the deck's shopping limit and restores what it found. Point it at local-dev, NEVER production.
//
//   PROBE_BASE=http://localhost:3391 PROBE_DECK_NAME="HD - Gishath" node scripts/probe-limit-draws-at-once.mjs
import { mkdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const DECK_NAME = process.env.PROBE_DECK_NAME ?? "HD - Gishath";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const sql = neon(DATABASE_URL);
const WIDTHS = [390, 1300];
const HOLD_MS = 2500;
// [dollars saved, dollars stored before the press]: a low limit leaves many cards over, a high one leaves none.
const CASES = [
  [1, 5000],
  [5000, 1],
];

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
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
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await clearAboutSheet(page, userId);
  return userId;
}

const strip = () => document.querySelector("[data-price-strip]")?.innerText.replace(/\s+/g, " ") ?? "";

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  let deckId = null;
  let original = null;
  try {
    const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 900 } });
    const userId = await signIn(page);
    const [deck] = await sql`select id, shopping_limit_cents as cents from decks where user_id = ${userId} and name = ${DECK_NAME} limit 1`;
    if (!deck) throw new Error(`The signed-in account (${userId}) holds no deck named ${DECK_NAME}.`);
    deckId = deck.id;
    original = deck.cents ?? null;
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    // Hold the Server Action's POST so the page cannot be refreshed by the server inside the read window.
    await page.route(`**/decks/${deck.id}*`, async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, HOLD_MS));
      await route.continue();
    });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const [dollars, storedDollars] of CASES) {
        const tag = `${width}px · save $${dollars}`;
        await sql`update decks set shopping_limit_cents = ${storedDollars * 100} where id = ${deck.id}`;
        await page.goto(`${BASE}/decks/${deck.id}`, { waitUntil: "networkidle" });
        const pill = onPageRole(page, "tab", /^Shopping \d+$/).filter({ visible: true }).first();
        if ((await pill.count()) === 0) {
          report(`${tag} · the Shopping list`, false, "no Shopping pill: measured nothing");
          continue;
        }
        await pill.click();
        await page.waitForTimeout(800);
        const press = page.getByRole("button", { name: /^Change the price limit, now / }).filter({ visible: true }).first();
        if ((await press.count()) === 0) {
          report(`${tag} · the Price limit press`, false, "not drawn: measured nothing");
          continue;
        }
        const before = await page.evaluate(strip);
        await press.click();
        await page.getByRole("textbox", { name: /price limit|limit/i }).filter({ visible: true }).first().fill(String(dollars));
        await page.getByRole("button", { name: /^Save$/ }).filter({ visible: true }).first().click();
        await page.waitForTimeout(400);
        const early = await page.evaluate(strip);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/limit-at-once-${width}-${dollars}-early.png` });
        const figure = new RegExp(`price limit \\$${dollars.toLocaleString("en-US")}(?![\\d,.])`, "i");
        report(`${tag} · the new figure is drawn before the server answers`, figure.test(early), early.slice(0, 150));
        report(`${tag} · the box moved with it (figure and over-count)`, early !== before, early !== before ? "changed" : "unchanged from before the press");
        await page.waitForTimeout(HOLD_MS + 1500);
        const late = await page.evaluate(strip);
        report(`${tag} · no second jump once the server answers`, late === early, late === early ? "same" : `early "${early.slice(0, 80)}" late "${late.slice(0, 80)}"`);
      }
    }
  } finally {
    if (deckId) await sql`update decks set shopping_limit_cents = ${original} where id = ${deckId}`;
    await browser.close();
  }
  if (failures) {
    console.error(`\n${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log("\nall checks passed");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
