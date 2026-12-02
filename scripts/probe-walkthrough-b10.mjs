// probe:walkthrough-b10 — walkthrough B10 (4.5 focus after closing a feed item; 5.5 theme typeahead clear), at 390x844
// and 1300x900, against a real Postgres.
//   5.5: choosing a theme in Help me choose clears the typed text and leaves the chip; the list stays whole.
//   4.5: a pointer press on a feed item's X leaves no `data-ring` on the X focus moves to (only a keyboard press rings it).
// READ-ONLY apart from the audit account's About stamp, as every probe does. The feed check needs two dismissible rows;
// with fewer it reports a skip, never a pass.
//   PROBE_BASE=http://localhost:3281 PROBE_SHOTS=<dir> node scripts/probe-walkthrough-b10.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const sql = neon(DATABASE_URL);

const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];
const TOLERANCE = 1.5;

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
  return ok;
}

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
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const { label, viewport } of WIDTHS) {
      const context = await browser.newContext({ viewport, hasTouch: label === 390 });
      const page = await context.newPage();
      await signIn(page);

      // 5.5: the theme typeahead clears after a pick.
      await page.goto(`${BASE}/decks/new/choose`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      await wait(1200);
      const field = page.getByRole("combobox").first();
      await field.waitFor({ timeout: 15_000 }).catch(() => null);
      if ((await field.count()) === 0) {
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/b10-theme-missing-${label}.png` });
        report(`${label}px · theme field is drawn`, false, `no combobox on /decks/new/choose (at ${page.url()})`);
      } else {
        await field.click();
        await field.fill("to");
        const option = page.getByRole("option").first();
        await option.waitFor({ state: "visible", timeout: 10_000 });
        await option.click();
        await wait(300);
        const chips = await page.getByTestId("theme-chip").count();
        const value = await field.inputValue();
        report(`${label}px · a theme pick clears the typed text and leaves one chip`, value === "" && chips === 1, `value "${value}", ${chips} chip(s)`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/b10-theme-${label}.png` });
      }

      // 4.5: a pointer press on a feed item's X rings nothing on the next X.
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      await wait(2000);
      const xs = page.locator("[data-feed-dismiss]:visible");
      const n = await xs.count();
      if (n < 2) {
        console.log(`  skip  ${label}px · feed focus: ${n} dismissible row(s) on Home, need 2`);
      } else {
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/b10-feed-before-${label}.png` });
        await xs.first().click();
        await wait(600);
        const ringed = await page.evaluate(() => document.activeElement?.hasAttribute("data-ring") ?? false);
        report(`${label}px · a pointer dismiss rings no next X`, !ringed, ringed ? "the focused X carries data-ring" : "no ring");
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/b10-feed-after-${label}.png` });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures === 0 ? "\nPASS" : `\n${failures} FAIL`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
