// Gate for "Track a game" (life tracker entry addendum, C5) at both breakpoints, against a real database.
//
//   1. The Games tab draws Track a game beside the log button: in the empty state stacked on the phone and side by
//      side from md; in the summary box's action cell side by side at half each on the phone and stacked at full
//      cell width on desktop.
//   2. Opening the log form hides it.
//   3. PRESSING it opens /play?deck=<id> and Who's playing seats the viewer on THAT deck, not the start deck
//      (the other deck is created later, so it is the most recently edited and is what an unmarked /play starts on).
//   4. A ?deck= that is not the viewer's own, or not an id at all, falls back to that start deck.
//
// THE FIXTURE IS THIS SCRIPT'S OWN: two decks under the account it signs in as, one game on the target deck for the
// populated state, all deleted in a `finally`. It writes only that account's own rows; run it on `local-dev` or a
// scratch Neon branch, NEVER production or staging.
//
//   node scripts/probe-track-game.mjs      (PROBE_BASE selects the server; defaults to http://localhost:3000)
// Not part of `pnpm test`: it needs a browser, a signed-in session and a database.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { requireEnv } from "./lib/env.mjs";

neonConfig.webSocketConstructor = ws;

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const TRACK = "Track a game";
const TARGET = "Probe · track target";
const OTHER = "Probe · track other";
const STRANGER = "00000000-0000-4000-8000-000000000000";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, wide: true },
  { name: "phone", width: 390, height: 844, wide: false },
];

const failures = [];
const check = (label, ok, detail) => {
  if (!ok) failures.push(`${label} — ${detail}`);
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : ` — ${detail}`}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor?.emailAddressId,
          });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}


/** The deck name the viewer's seat shows on the decks step, after seating one guest. */
async function seatDeck(page, url) {
  await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
  const field = page.getByTestId("who-guest-name");
  if ((await field.count()) === 0) await page.getByTestId("who-guest-open").click();
  await field.fill("Ada");
  await field.press("Enter");
  await page.getByTestId("who-next").click();
  const decks = page.getByTestId("who-decks");
  await decks.waitFor({ timeout: 30_000 });
  return decks.innerText();
}

await clerkSetup();
const pool = new Pool({ connectionString: DATABASE_URL });
const browser = await chromium.launch();
const made = { decks: [], game: null, other: null };

try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const userId = await signIn(page);

    if (made.decks.length === 0) {
      const commander = await pool.query(`select oracle_id from cards where type_line ilike '%Legendary Creature%' limit 1`);
      if (commander.rowCount === 0) throw new Error("No legendary creature in `cards`: seed first.");
      for (const name of [TARGET, OTHER]) {
        const { rows } = await pool.query(`insert into decks (user_id, name, commander_oracle_id) values ($1, $2, $3) returning id`, [userId, name, commander.rows[0].oracle_id]);
        made.decks.push(rows[0].id);
      }
    }
    const [targetId, otherId] = made.decks;
    if (!made.other) {
      // A game played later than any on the target: the other deck is what an unmarked /play starts on.
      const { rows } = await pool.query(`insert into deck_games (deck_id, user_id, result, pod_size, played_at) values ($1, $2, 'win', 4, now() + interval '1 day') returning id`, [otherId, userId]);
      made.other = rows[0].id;
    }
    const link = page.locator("main").getByRole("link", { name: TRACK });
    const openGames = async () => {
      await page.goto(`${BASE}/decks/${targetId}`, { waitUntil: "networkidle" });
      await page.getByRole("tab", { name: /^Games/ }).click({ timeout: 60_000 });
    };

    // Empty state.
    await openGames();
    await link.waitFor({ timeout: 30_000 });
    const logBtn = page.getByRole("button", { name: "Log your first game" });
    const [l, b] = [await link.boundingBox(), await logBtn.boundingBox()];
    const sameRow = Math.abs(l.y - b.y) <= 1;
    check(`${vp.name} · empty: ${vp.wide ? "side by side" : "stacked"}`, vp.wide ? sameRow && l.x > b.x : !sameRow && l.y > b.y, `link ${l.x},${l.y} button ${b.x},${b.y}`);
    check(`${vp.name} · empty: same height as the log button`, Math.abs(l.height - b.height) <= 1, `${l.height} vs ${b.height}`);
    check(`${vp.name} · empty: href is /play?deck=<id>`, (await link.getAttribute("href")) === `/play?deck=${targetId}`, String(await link.getAttribute("href")));
    await logBtn.click();
    await page.getByRole("heading", { name: "Log a game" }).waitFor({ timeout: 30_000 });
    check(`${vp.name} · empty: hidden while the log form is open`, (await link.count()) === 0, "the link is still drawn");

    // Populated state: one game on the target deck.
    if (!made.game) {
      const { rows } = await pool.query(`insert into deck_games (deck_id, user_id, result, pod_size, played_at) values ($1, $2, 'win', 4, now()) returning id`, [targetId, userId]);
      made.game = rows[0].id;
    }
    await openGames();
    await link.waitFor({ timeout: 30_000 });
    const logCell = page.locator("main").getByRole("button", { name: "Log a game" });
    const [l2, b2] = [await link.boundingBox(), await logCell.boundingBox()];
    const row2 = Math.abs(l2.y - b2.y) <= 1;
    check(`${vp.name} · summary: ${vp.wide ? "stacked, same width" : "side by side, half each"}`, vp.wide ? !row2 && l2.y > b2.y && Math.abs(l2.width - b2.width) <= 1 : row2 && l2.x > b2.x && Math.abs(l2.width - b2.width) <= 2, `link ${l2.x},${l2.y},${l2.width} button ${b2.x},${b2.y},${b2.width}`);
    check(`${vp.name} · summary: 44px tall`, l2.height >= 43.5 && b2.height >= 43.5 || vp.wide, `${l2.height}, ${b2.height}`);

    // Press it: /play opens with the target deck in the viewer's seat.
    await link.click();
    await page.waitForURL(`**/play?deck=${targetId}`, { timeout: 30_000 });
    const field = page.getByTestId("who-guest-name");
    if ((await field.count()) === 0) await page.getByTestId("who-guest-open").click();
    await field.fill("Ada");
    await field.press("Enter");
    await page.getByTestId("who-next").click();
    const text = await page.getByTestId("who-decks").innerText();
    check(`${vp.name} · pressing Track a game seats the target deck`, text.includes(TARGET) && !text.includes(OTHER), text.replace(/\s+/g, " ").slice(0, 120));

    // Fallbacks: another reader's id, and not an id, both start on the most recently edited deck.
    for (const bad of [`/play?deck=${STRANGER}`, "/play?deck=not-a-deck", "/play"]) {
      const t = await seatDeck(page, bad);
      check(`${vp.name} · ${bad.replace(STRANGER, "<stranger>")} starts on the default deck`, t.includes(OTHER) && !t.includes(TARGET), t.replace(/\s+/g, " ").slice(0, 120));
    }
    // The empty state is the next viewport's starting point.
    await pool.query(`delete from deck_games where id = $1`, [made.game]);
    made.game = null;
    await context.close();
  }
} finally {
  await pool.query(`delete from deck_games where id = any($1)`, [[made.game, made.other].filter(Boolean)]);
  if (made.decks.length) await pool.query(`delete from decks where id = any($1)`, [made.decks]);
  await browser.close();
  await pool.end();
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("\nAll checks passed.");
