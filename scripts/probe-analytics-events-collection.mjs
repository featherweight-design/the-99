// probe:analytics-events-collection — the collection-side behavior events (`engagement-events.ts`), sent from the real
// controls, in a real browser at 1300 and 390 wide. Sibling of probe:analytics-events (checkout, shopping, install).
//
// WHAT IT PROVES, per width: each event is sent once when its control is used, and a repeat past the per-session ceiling
// (`ENGAGEMENT_SEND_CEILING`) sends nothing more. PostHog is dormant off the production hostname, so the page is loaded
// with `window.__engagementProbe = []` (the seam in `captureEngagement`), which receives the sends under the same ceiling.
//
//  - collection_filter_used: the first search or filter on /collection sends the control once; a second control sends none.
//  - card_scan_started:      the Scan press in the Add cards sheet (only when the scan switch draws it for this reader).
//  - card_manual_added:      a card searched by name and put on the add list sends once; a second add sends no more.
//  - csv_preview_shown / csv_abandoned: a pasted list previews, and Cancel on the review abandons it; once each.
//  card_scan_added needs a real camera read of a card, so it is unit-tested only (add-cards-sheet-scan.test.tsx).
//
// The CSV leg writes a preview row for the probe account and never confirms, so nothing is imported. Nothing else writes
// (the Add cards sheet is closed without Save). Refuses a base that is not localhost.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:analytics-events-collection
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error(`refusing base ${BASE}: localhost only`);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }];
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
function skip(label, why) {
  console.log(` skip  ${label} — ${why}`);
}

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
}

/** The probe seam's sends so far, by name. */
const sends = async (page, name) => await page.evaluate((n) => (window.__engagementProbe ?? []).filter((e) => e.name === n), name);

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__engagementProbe = [];
  });
  try {
    await signIn(page);

    // collection_filter_used
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    const box = page.getByRole("searchbox", { name: "Search your cards" }).or(page.getByRole("textbox", { name: "Search your cards" })).filter({ visible: true }).first();
    await box.waitFor({ timeout: 60_000 });
    await box.fill("bolt");
    await page.waitForTimeout(1200);
    const first = await sends(page, "collection_filter_used");
    report(`${tag}: the first search sends collection_filter_used once, control only`, first.length === 1 && JSON.stringify(first[0].props) === '{"control":"search"}', JSON.stringify(first));
    await box.fill("bolts");
    await page.waitForTimeout(1200);
    report(`${tag}: a second search sends no more`, (await sends(page, "collection_filter_used")).length === 1, `${(await sends(page, "collection_filter_used")).length} sends`);

    // Add cards sheet: scan press and manual add
    await page.getByRole("button", { name: "Add cards", exact: true }).filter({ visible: true }).first().click({ timeout: 60_000 });
    const dialog = page.getByRole("dialog", { name: /Add cards/ });
    await dialog.waitFor({ timeout: 30_000 });
    const scanPress = dialog.getByRole("button", { name: "Scan", exact: true });
    if ((await scanPress.count()) === 0) skip(`${tag}: card_scan_started`, "no Scan press for this reader (scan switch off)");
    else {
      await scanPress.click();
      await page.waitForTimeout(600);
      report(`${tag}: the Scan press sends card_scan_started once`, (await sends(page, "card_scan_started")).length === 1, `${(await sends(page, "card_scan_started")).length} sends`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    const field = dialog.getByRole("combobox", { name: "Search any card by name" });
    if ((await field.count()) === 0) skip(`${tag}: card_manual_added`, "the search field is not drawn (scanner still up)");
    else {
      for (const q of ["sol ring", "command tower"]) {
        await field.fill(q);
        await dialog.getByRole("option").first().waitFor({ timeout: 30_000 });
        await field.press("Enter");
        await page.waitForTimeout(1500);
        // A printing step may hold the field; pick the first printing so the next add can start.
        const radio = dialog.getByRole("radio").first();
        if (await radio.count()) await radio.click().catch(() => {});
        await page.waitForTimeout(300);
      }
      const manual = await sends(page, "card_manual_added");
      report(`${tag}: a searched add sends card_manual_added once, the second sends no more`, manual.length === 1 && JSON.stringify(manual[0].props) === "{}", `${manual.length} sends`);
    }
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });

    // csv_preview_shown / csv_abandoned
    await page.goto(`${BASE}/collection/replace`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Paste a list instead/ }).filter({ visible: true }).first().click({ timeout: 60_000 });
    await page.getByRole("textbox", { name: "Paste your card list" }).fill("1 Sol Ring");
    await page.getByRole("button", { name: /^Preview/ }).click();
    await page.getByRole("button", { name: "Cancel" }).filter({ visible: true }).first().waitFor({ timeout: 60_000 });
    const shown = await sends(page, "csv_preview_shown");
    report(`${tag}: a drawn preview sends csv_preview_shown once`, shown.length === 1, `${shown.length} sends`);
    await page.getByRole("button", { name: "Cancel" }).filter({ visible: true }).first().click();
    await page.waitForTimeout(500);
    const gone = await sends(page, "csv_abandoned");
    report(`${tag}: Cancel on the review sends csv_abandoned once`, gone.length === 1, `${gone.length} sends`);
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  for (const size of WIDTHS) await leg(browser, size);
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nall legs passed" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
