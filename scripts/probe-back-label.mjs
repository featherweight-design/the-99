// probe:back-label — a card opened over a sheet draws its way back as "← Back to findings" (a short kind, not the sheet's name), at 390x844 and 1300x900.
// The pill used to draw the sheet's name ("← Game changers in this deck"); the name now lives only in the aria-label
// ("Back to ..."). It opens the FINDINGS_DECK fixture's Analysis tab, presses Show the game changers, then opens a card
// from the receipt that appears, and reads the pill the stacked card draws (phone: card-modal-back-mobile, desktop:
// card-modal-back). It writes nothing; local dev server only, signed in as a +clerk_test account.
//
//   PROBE_BASE=http://localhost:3399 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app node scripts/probe-back-label.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const FINDINGS_DECK = process.env.FINDINGS_DECK ?? "";
const WIDTHS = [
  { label: 390, phone: true, viewport: { width: 390, height: 844 } },
  { label: 1300, phone: false, viewport: { width: 1300, height: 900 } },
];

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` \u2014 ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const { label, phone, viewport } of WIDTHS) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await signIn(page);
      // The deck is FINDINGS_DECK when set, else the first of the account's decks whose stored reading shows the
      // game changers button (a press on Analysis; the probe never runs an analysis and writes nothing).
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);
      const hrefs = FINDINGS_DECK
        ? [`/decks/${FINDINGS_DECK}`]
        : await page.evaluate(() => [...new Set([...document.querySelectorAll("a[href^='/decks/']")].map((a) => a.getAttribute("href")).filter((h) => h && h.split("/").length === 3 && !["new", "import"].includes(h.split("/")[2])))]);
      const press = page.getByRole("button", { name: /Show the \d+ game changers in this deck/ });
      let found = false;
      for (const href of hrefs) {
        await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
        const tab = page.getByRole("tab", { name: "Analysis" });
        if (!(await tab.first().waitFor({ timeout: 20_000 }).then(() => true).catch(() => false))) continue;
        await tab.first().click();
        if (await press.first().waitFor({ timeout: 8_000 }).then(() => true).catch(() => false)) { found = true; break; }
      }
      if (!found) throw new Error("No deck on this account shows a game changers button; set FINDINGS_DECK.");
      await press.first().click();
      const receipt = page.getByTestId("receipt-modal");
      await receipt.waitFor({ timeout: 30_000 });
      await receipt.locator("button[aria-label^='View details for']").first().click();
      await page.locator("[aria-labelledby='card-modal-title']").waitFor({ timeout: 30_000 });
      const id = phone ? "card-modal-back-mobile" : "card-modal-back";
      const pill = page.getByTestId(id);
      await pill.waitFor({ state: "visible", timeout: 15_000 });
      const text = ((await pill.textContent()) ?? "").replace(/\s+/g, " ").trim();
      const aria = (await pill.getAttribute("aria-label")) ?? "";
      report(`${label}px \u00b7 the stacked card's pill reads "\u2190 Back to findings"`, text === "\u2190 Back to findings" || text === "\u2190Back to findings", `text "${text}"`);
      report(`${label}px \u00b7 its aria-label still names the sheet`, /^Back to \S/.test(aria), `aria "${aria}"`);
      if (process.env.PROBE_SHOTS) await page.waitForTimeout(1500);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/back-label-${label}.png` });
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `${failures} FAILED` : "all ok");
  process.exit(failures ? 1 : 0);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
