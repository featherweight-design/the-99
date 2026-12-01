// probe:onboarding-news-pick: first-run Home's "Choose your news" row picks the news in place (onboarding Pick, 2026-11-30).
//
// While the reader has never chosen, the row carries What's new's own offer control: Pick opens the kind boxes inside
// the onboarding step, Show these saves, and the page stays on `/`. Once saved, the row is the link to Settings'
// Notifications again. At 390 and 1300 it checks:
//   - the row draws Pick and no link (so a press cannot leave onboarding);
//   - Pick opens the boxes in the row, focus on the first box, the address still `/`, no page-wide sideways scroll;
//   - tick a box, Show these: the save POSTs, no failure alert, the URL still `/`;
//   - after the refresh the row is the Settings link, and the saved kinds are in user_prefs.
//
// It signs in as the dedicated empty `onboard-probe` account (Clerk development instance), which is in first run by
// construction, so it parks nothing. It writes only that account's feed columns (`feed_kinds`, `feed_kinds_declined`,
// `feed_offer_closed_at`), its tour stamp (`tour_seen_at`, set so the tour does not cover the row) and its About row
// (`clearAboutSheet`, so the sheet does not cover it): all captured before the first write, the feed columns cleared to
// "never chose" before each width, and everything put back in `finally`.
// `assertDisposableAccount` refuses any other account, so it may run on local-dev.
//
//   PROBE_BASE=http://localhost:<port> pnpm probe:onboarding-news-pick
//
// Fails with the fix reverted (the row always the Settings link): "the row draws Pick" fails at both widths.
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertDisposableAccount, ONBOARD_PROBE_EMAIL } from "./lib/probe-account.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";

const { DATABASE_URL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);
const EMAIL = ONBOARD_PROBE_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const WIDTHS = [
  { name: "390", width: 390, height: 844 },
  { name: "1300", width: 1300, height: 900 },
];
const sql = neon(DATABASE_URL);

let failures = 0;
function check(ok, name, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const result = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return { error: `sign-in status: ${attempt.status}` };
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return { userId: window.Clerk.user?.id };
    } catch (error) {
      return { error: error?.errors?.[0]?.longMessage ?? String(error) };
    }
  }, EMAIL);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

const neverChose = (userId) =>
  sql`update user_prefs set feed_kinds = '{}'::jsonb, feed_kinds_declined = '{}'::text[], feed_offer_closed_at = null where user_id = ${userId}`;

async function home(page) {
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  // The first-run tour opens over the page once; it is not what this probe measures.
  await page.keyboard.press("Escape").catch(() => {});
  return page.locator("[data-first-run-news]");
}

async function run(size, userId) {
  await neverChose(userId);
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: size.width, height: size.height } })).newPage();
    await signIn(page);
    const row = await home(page);
    const checklist = await page.locator("#first-run-step-3-title").waitFor({ timeout: 30_000 }).then(() => true, () => false);
    check(checklist, `${size.name}: Home draws the first-run checklist`, checklist ? "present" : "absent (the account is not in first run)");
    const drawn = await row.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    check(drawn, `${size.name}: the Choose your news row is drawn`, drawn ? "present" : "absent");
    if (!drawn) return;

    const pick = row.getByRole("button", { name: /^Pick/ });
    const shape = await row.evaluate((r) => ({ tag: r.tagName, links: r.querySelectorAll("a[href]").length + (r.matches("a[href]") ? 1 : 0) }));
    const pickCount = await pick.count();
    check(pickCount === 1 && shape.links === 0, `${size.name}: the row draws Pick and no link`, `${pickCount} Pick, ${shape.links} link(s), <${shape.tag.toLowerCase()}>`);
    if (pickCount !== 1) return;

    await pick.click();
    const opened = await row.locator("input[type=checkbox]").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    check(opened, `${size.name}: Pick opens the boxes inside the row`, opened ? "open" : "no boxes");
    if (!opened) return;
    const state = await page.evaluate(() => {
      const r = document.querySelector("[data-first-run-news]");
      return {
        path: location.pathname,
        focus: r.contains(document.activeElement) && document.activeElement.matches("input[type=checkbox]"),
        sideways: document.documentElement.scrollWidth - innerWidth,
        boxes: r.querySelectorAll("input[type=checkbox]").length,
      };
    });
    check(state.path === "/", `${size.name}: opening stays on Home`, state.path);
    check(state.focus, `${size.name}: focus moves to the first box`, String(state.focus));
    check(state.sideways <= 0, `${size.name}: no sideways scroll with the boxes open`, `${state.sideways}px`);

    // Tick the first unticked box, so the save changes something whatever the defaults are.
    const boxes = row.locator("input[type=checkbox]");
    let ticked = null;
    for (let i = 0; i < state.boxes; i++) {
      if (!(await boxes.nth(i).isChecked())) {
        // The input is drawn under its label, so the press goes to the label, as a finger's would.
        await row.locator("label").nth(i).click();
        ticked = i;
        break;
      }
    }
    const posted = page.waitForResponse((r) => r.request().method() === "POST" && "next-action" in r.request().headers(), { timeout: 30_000 });
    await row.getByRole("button", { name: /^Show these/ }).click();
    await posted;
    const linked = await page
      .waitForFunction(() => document.querySelector("a[data-first-run-news][href]") !== null, null, { timeout: 15_000 })
      .then(() => true, () => false);
    const alerts = await page.getByRole("alert").filter({ hasText: /couldn/i }).count();
    check(alerts === 0, `${size.name}: Show these raises no failure alert`, `${alerts} alert(s)`);
    check(new URL(page.url()).pathname === "/", `${size.name}: saving stays on Home`, new URL(page.url()).pathname);
    check(linked, `${size.name}: once chosen, the row is the Settings link again`, linked ? "link" : "still the picker");
    const [prefs] = await sql`select feed_kinds from user_prefs where user_id = ${userId}`;
    const saved = Object.keys(prefs?.feed_kinds ?? {});
    check(saved.length > 0, `${size.name}: the pick is saved`, `${saved.join(", ") || "nothing"}${ticked === null ? " (no box was unticked)" : ""}`);
  } finally {
    await browser.close();
  }
}

await clerkSetup();
let userId;
{
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    userId = await signIn(page);
  } finally {
    await browser.close();
  }
}
// Before any write: only the dedicated empty probe account.
await assertDisposableAccount(sql, { email: EMAIL, userId, what: "probe:onboarding-news-pick" });
const about = await captureAboutSeen(userId, sql);
const [found] = await sql`select feed_kinds, feed_kinds_declined, feed_offer_closed_at, tour_seen_at from user_prefs where user_id = ${userId}`;
try {
  await clearAboutSheet(null, userId);
  // The first-run tour opens over the page once and covers the row; it is not what this probe measures.
  await sql`update user_prefs set tour_seen_at = now() where user_id = ${userId}`;
  for (const size of WIDTHS) await run(size, userId);
} finally {
  try {
    if (found) {
      await sql`update user_prefs set feed_kinds = ${JSON.stringify(found.feed_kinds)}::jsonb, feed_kinds_declined = ${found.feed_kinds_declined}, feed_offer_closed_at = ${found.feed_offer_closed_at}, tour_seen_at = ${found.tour_seen_at} where user_id = ${userId}`;
    } else {
      await sql`update user_prefs set feed_kinds = '{}'::jsonb, feed_kinds_declined = '{}'::text[], feed_offer_closed_at = null, tour_seen_at = null where user_id = ${userId}`;
    }
    console.log("restored the account's feed choice");
  } catch (error) {
    failures += 1;
    console.log(`FAIL  restore feed columns  (${error?.message ?? error})`);
  }
  // Last: with no row at the start, this deletes the row the run made.
  try {
    await restoreAboutSeen(about, sql);
    console.log("restored the account's About row");
  } catch (error) {
    failures += 1;
    console.log(`FAIL  restore About row  (${error?.message ?? error})`);
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
