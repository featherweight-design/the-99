// Walkthrough 11.12 and 12.7 (handoff #3603): `What uses credits?` opens the one credits modal (`Where credits work`, D9), which holds the `With credits` list, in
// place, instead of leaving for the About entry; the 404's numeral is larger. Facts, each measured on the real page:
//   - on the credit line the phrase is a button (not a link), and pressing it leaves the URL where it was and opens a dialog
//     that holds the `With credits` title, the lock or Try it where lines and, off /credits, `Get more credits`;
//   - the dialog closes on its close button and the page is where it was;
//   - on a missing route the numeral is 64px on the phone and 96px from md.
// A width with no 404 numeral fails; the press checks run only where a spent credit line is drawn, and say so when it is not.
//
// It WRITES only the account's About row, as every probe that clears the gate does. Point it at local-dev, NEVER production.
//
//   PROBE_BASE=http://localhost:3290 pnpm probe:credits-sheet
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PATH_WITH_LINE = process.env.PROBE_CREDITS_PATH ?? "/commanders/choose"; // any route that draws a credit line (/credits 404s while payments are off)
const SHOTS = process.env.PROBE_SHOTS ?? null;
const WIDTHS = [390, 1300];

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


async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 120)); });
    await signIn(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${BASE}${PATH_WITH_LINE}`, { waitUntil: "domcontentloaded" });
      const phrase = page.getByRole("button", { name: "What uses credits?" }).first();
      const found = await phrase.waitFor({ state: "visible", timeout: 20_000 }).then(() => true, () => false);
      // The phrase draws only on a SPENT credit line, which the local reader rarely has: say so rather than fail, and
      // run the press checks whenever the line is there (set PROBE_CREDITS_PATH to a route that draws one).
      if (!found) console.log(`  --   ${width}px · no spent credit line on ${PATH_WITH_LINE}; the press is not measured here (the unit test covers it)`);
      else report(`${width}px · What uses credits? is a button, not a link`, (await page.getByRole("link", { name: "What uses credits?" }).count()) === 0, "no link of that name");
      if (found) {
        await page.waitForLoadState("networkidle"); // the press is drawn before React hydrates; a click before it does nothing
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-${width}-idle.png` });
        const before = page.url();
        await phrase.click();
        const dialog = page.getByRole("dialog");
        const opened = await dialog.waitFor({ state: "visible", timeout: 30_000 }).then(() => true, () => false);
        report(`${width}px · pressing it opens a dialog`, opened, opened ? "dialog visible" : `no visible dialog (${await page.locator("[role=dialog]").count()} in the DOM; ${errors.slice(-2).join(" | ")})`);
        report(`${width}px · the URL did not change`, page.url() === before, page.url() === before ? "same" : `${before} -> ${page.url()}`);
        if (opened) {
          const text = await dialog.innerText();
          report(`${width}px · the dialog holds the With credits list`, /With credits/i.test(text), text.slice(0, 60).replace(/\n/g, " | "));
          report(`${width}px · the modal is titled Where credits work, with a Free, always group`, /Where credits work/i.test(text) && /Free, always/i.test(text), text.slice(0, 40).replace(/\n/g, " | "));
          report(`${width}px · Get more credits is the foot off /credits`, (await dialog.locator("[data-credits-more] a").count()) === (PATH_WITH_LINE.startsWith("/credits") ? 0 : 1), "foot");
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-sheet-${width}.png` });
          await dialog.getByRole("button", { name: /close/i }).first().click();
          const gone = await dialog.waitFor({ state: "hidden", timeout: 5_000 }).then(() => true, () => false);
          report(`${width}px · the close button closes it`, gone, gone ? "closed" : "still open");
        }
      }

      await page.goto(`${BASE}/this-route-does-not-exist`, { waitUntil: "domcontentloaded" });
      const size = await page.evaluate(() => {
        const n = [...document.querySelectorAll("span[aria-hidden='true']")].find((s) => /^404$/.test((s.textContent ?? "").trim()));
        return n ? parseFloat(getComputedStyle(n).fontSize) : null;
      });
      const want = width >= 768 ? 96 : 64;
      report(`${width}px · the 404 numeral is ${want}px`, size === want, size === null ? "numeral not found" : `${size}px`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/not-found-${width}.png` });
    }
  } finally {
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
