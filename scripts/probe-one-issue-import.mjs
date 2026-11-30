// probe:one-issue-import — an import with ONE issue, at 390 and 1300 (owner request, 2026-11-30).
//
//   - the issues sheet ("View 1 issue") is held at least 488px tall on a phone (the drawn short-list
//     frame, first-run onboarding STATES C1 frame 3a), and never past 86% of the viewport; on desktop
//     it stays the 640px modal;
//   - after the confirm, the receipt does not repeat the issue the review already showed: no
//     "didn't match" / "wouldn't parse" line and no "Look at the file again" button.
//
// FIXTURE. Signs in as its OWN dev-instance user (PROBE_EMAIL, default issues-polish-probe+clerk_test@the99.app,
// the user probe:import-issues already uses) and uploads, on /collection/replace, a CSV of 40 real catalog names
// (normal layout, so every one matches by name) plus ONE unknown name. It
// writes only rows keyed to that user's id (csv_uploads, collection_items), removed in a `finally`, and refuses
// production and staging by neon.branch_id. Point it at local-dev.
//
//   PROBE_BASE=http://localhost:3361 pnpm probe:one-issue-import
//   PROBE_SHOTS=<dir> also photographs each state.
//
// Mutations that fail it: drop `SHEET_FLOOR` from `useHeldSheetHeight`'s Math.max (issue-inspector.tsx) and the
// phone sheet measures ~336px at 390x844; restore the receipt's issues line (arrivals-summary.tsx) and the receipt check fails.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";

const { DATABASE_URL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);
const EMAIL = process.env.PROBE_EMAIL ?? "issues-polish-probe+clerk_test@the99.app";
// cleanup() deletes this user's whole collection: only a probe-owned address may be pointed at.
if (!EMAIL.startsWith("issues-polish-probe")) {
  console.error("PROBE_EMAIL must start with issues-polish-probe: this probe clears that user's collection.");
  process.exit(2);
}
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const sql = neon(DATABASE_URL);
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
const FLOOR = 488;
const CAP = 0.86;

const VIEWPORTS = [
  { label: "phone 390x844", width: 390, height: 844, tag: "390", phone: true },
  { label: "desktop 1300x900", width: 1300, height: 900, tag: "1300", phone: false },
];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " PASS " : " FAIL "} ${name}${detail ? `  (${detail})` : ""}`);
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

function csvFixture(names) {
  const quote = (s) => `"${s.replaceAll('"', '""')}"`;
  const lines = ["Name,Quantity", ...names.map((n) => `${quote(n)},1`), `${quote("Probe Nonexistent Card")},1`];
  const file = join(mkdtempSync(join(tmpdir(), "probe-one-issue-import-")), "collection.csv");
  writeFileSync(file, lines.join("\n"));
  return file;
}

async function cleanup(userId) {
  if (!userId) return;
  await sql`delete from collection_items where user_id = ${userId}`;
  await sql`delete from csv_uploads where user_id = ${userId}`;
}

async function walk(browser, vp, csvPath) {
  console.log(`\n── ${vp.label}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.phone });
  let userId;
  try {
    const page = await context.newPage();
    userId = await signIn(page);
    await cleanup(userId);
    await clearAboutSheet(page, userId);
    // The issues sheet lives on the import review (/collection/replace); Home's first-run review lists its
    // skipped rows inline and has no sheet. An empty collection skips the add-or-replace choice.
    await page.goto(`${BASE}/collection/replace`, { waitUntil: "networkidle" });
    await onPage(page, "input[aria-label='Upload collection CSV']").setInputFiles(csvPath);
    const view = onPageRole(page, "button", /^View 1 issue$/);
    await view.waitFor({ timeout: 60_000 }).catch(async (error) => {
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `one-issue-${vp.tag}-no-entry.png`) });
      throw error;
    });
    await view.click();
    const dialog = onPageRole(page, "dialog", "Import issues");
    await dialog.waitFor();
    // The held height is set in a layout effect; let the sheet's rise settle.
    await page.waitForTimeout(800);
    const height = await dialog.evaluate((el) => el.getBoundingClientRect().height);
    if (vp.phone) {
      report(height >= FLOOR - 0.5, `the one-issue sheet is at least ${FLOOR}px tall`, `${height.toFixed(1)}px`);
      report(height <= vp.height * CAP + 0.5, "and no taller than 86dvh", `${height.toFixed(1)}px of ${vp.height}`);
    } else {
      report(Math.abs(height - 640) <= 0.5, "the desktop modal stays 640px", `${height.toFixed(1)}px`);
    }
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `one-issue-${vp.tag}-sheet.png`) });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });

    await onPageRole(page, "button", /^Continue to (import|replace)/).click();
    await page.waitForURL(/\/collection\/replace\/summary\//, { timeout: 90_000 });
    await onPage(page, "h1").waitFor();
    await page.waitForTimeout(800);
    // The receipt-level line ("1 name didn't match.", with its period) is what must go. A Still to buy
    // row's own reason ("name didn't match", no period) is a deck's demand and stays by design; this
    // fixture has no deck, so no such row is drawn either way.
    const text = await page.locator("main").innerText();
    report(!/didn.t match\./.test(text) && !/wouldn.t parse/.test(text), "the receipt does not repeat the issue count", /didn.t match\./.test(text) ? "issues line drawn" : "");
    report((await page.getByRole("button", { name: /file again/i }).count()) === 0, "the receipt has no route back to the issues", "");
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `one-issue-${vp.tag}-receipt.png`) });
  } finally {
    await cleanup(userId);
    await context.close();
  }
}

async function main() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
    throw new Error(`probe:one-issue-import refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev.`);
  }
  const names = (await sql`select name from cards where layout = 'normal' and name not like '%//%' order by name limit 40`).map((r) => r.name);
  const csvPath = csvFixture(names);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) await walk(browser, vp, csvPath);
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
