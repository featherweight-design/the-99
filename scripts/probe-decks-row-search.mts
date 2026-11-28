// pnpm probe:decks-row-search (run: tsx scripts/probe-decks-row-search.mts): the Decks search is on the persistent row at
// phone width (filter chassis STATES §6: search (flex) · sort · Filters), in a real browser against a real database.
// At 390 and 1300, signed in as the audit account:
//   1. /decks draws a search field on the row, outside any dialog;
//   2. typing a term narrows the deck list as it is typed, writes `q` into the address, and opens no dialog;
//   3. at 390, the Filters sheet carries no search field (the row owns it).
// Fails on main, where the phone row is a 44px button that opens the sheet with its search focused.
// Read-only: it types into a field and opens a sheet, nothing else. The audit account needs two or more decks, one of
// whose names holds PROBE_TERM (default `Tune`) and one that does not.
//   PROBE_BASE=http://localhost:3210 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-decks-row-search.mts
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const TERM = process.env.PROBE_TERM ?? "Tune";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as any).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = (window as any).Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await (window as any).Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const decks = (page: Page) => onPage(page, "[data-deck-art]:visible").count();

async function main() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const [label, width, height] of [["390", 390, 844], ["1300", 1300, 900]] as const) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      await signIn(page);
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      await onPage(page, "[data-deck-art]").first().waitFor({ timeout: 30_000 });
      const field = onPage(page, "input[type=search]:visible").first();
      const onRow = await field.count() > 0 && await field.evaluate((el: Element) => el.closest("[role=dialog]") === null);
      check(`${label}: a search field on the row, outside any dialog`, onRow);
      if (!onRow) { await context.close(); continue; }

      const before = await decks(page);
      await field.click();
      await field.pressSequentially(TERM, { delay: 40 });
      await page.waitForFunction((t) => new URL(location.href).searchParams.get("q") === t, TERM, { timeout: 5_000 });
      await page.waitForTimeout(600);
      const after = await decks(page);
      check(`${label}: typing narrows the list as typed`, after > 0 && after < before, `${before} -> ${after}`);
      check(`${label}: the address carries q=${TERM}`, new URL(page.url()).searchParams.get("q") === TERM, page.url());
      check(`${label}: no dialog opened`, await page.locator("[role=dialog]:visible").count() === 0);

      if (label === "390") {
        await field.fill("");
        // The cleared term reaches the address before the sheet opens, so the sheet never opens over a pending write.
        await page.waitForFunction(() => !new URL(location.href).searchParams.has("q"), null, { timeout: 5_000 });
        await page.getByRole("button", { name: /^Filter/ }).first().click();
        const dialog = page.locator("[role=dialog]:visible").first();
        await dialog.waitFor({ timeout: 5_000 });
        check("390: the Filters sheet carries no search field", await dialog.locator("input[type=search]").count() === 0);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  if (failed) {
    console.log(`${failed} check(s) failed`);
    process.exit(1);
  }
  console.log("all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
