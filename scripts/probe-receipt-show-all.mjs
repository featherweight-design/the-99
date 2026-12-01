// probe:receipt-show-all — the import receipt's Show all, pressed in a real browser at 390x844 and 1300x900
// (collection refresh R1, design/design_handoff_the99_collection_refresh, board P1-Receipt).
//
// What jsdom cannot see, and the unit tests therefore do not prove:
//   - Show all sits in the box's FOOT: inside the same deck box as the "No longer to buy" band, after the row list,
//     in the band under the hairline that also carries the section's note.
//   - Its tap target is at least 44px tall at 390 (the phone min-height), and it is the mono 11px link at 1300.
//   - Pressing it draws every row (4 before, all after) and removes the control, with no sideways scroll.
//
// READ-ONLY: it signs in and loads one receipt; it writes nothing. The receipt is SUMMARY_LONG, a confirmed upload
// whose `cleared` list holds more than four rows (the contact-sheet inventory
// `docs/superpowers/inventories/collection-refresh-receipt.json` says how to make it on a scratch branch).
//
//   PROBE_BASE=http://localhost:3158 SUMMARY_LONG=<upload id> pnpm probe:receipt-show-all
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, SUMMARY_LONG } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "SUMMARY_LONG"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
if (!/^[0-9a-f-]{36}$/.test(SUMMARY_LONG)) throw new Error("SUMMARY_LONG is not an upload id");
const CLERK_KEY = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
if (!CLERK_KEY.startsWith("pk_test_")) throw new Error("refusing: not a Clerk development instance");

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];
// The receipt's MONEY_LIMIT (arrivals-summary.tsx, not importable from a plain-node script); keep the two in step.
const PREVIEW = 4;

let failures = 0;
let passes = 0;
function check(width, label, ok, detail = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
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
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      await page.goto(`${BASE}/collection/replace/summary/${SUMMARY_LONG}`, { waitUntil: "domcontentloaded" });
      await page.locator("main h1").waitFor({ timeout: 30_000 });

      // The deck box is the heading's nearest section; the page wraps the boxes in a section of its own.
      const box = page.getByRole("heading", { name: /^No longer to buy\b/i }).locator("xpath=ancestor::section[1]");
      check(w.name, "the No longer to buy deck box draws", (await box.count()) === 1, `boxes ${await box.count()}`);
      // Direct rows of the box's own list only, so a row that nests a list of its own never inflates the count.
      const rows = box.locator(":scope > ul > li");
      const button = box.getByRole("button", { name: /^Show all/ });
      check(w.name, `the box shows ${PREVIEW} rows before Show all`, (await rows.count()) === PREVIEW, `rows ${await rows.count()}`);
      check(w.name, "Show all is inside the box", (await button.count()) === 1);

      // In the foot: after the row list in document order, and inside the band whose top hairline the note shares.
      const placement = await button.evaluate((el) => {
        const section = el.closest("section");
        const list = section?.querySelector("ul");
        const foot = el.parentElement;
        const afterList = !!list && (list.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        const footTop = foot && foot !== section ? getComputedStyle(foot).borderTopWidth : "";
        const noteInFoot = !!foot && foot !== section && foot.parentElement === section && !!foot.querySelector(":scope > p")?.textContent.trim();
        return { afterList, footTop, noteInFoot, listHoldsIt: !!list?.contains(el) };
      });
      check(w.name, "Show all follows the row list", placement.afterList && !placement.listHoldsIt);
      check(w.name, "Show all sits in the foot band under its hairline", placement.footTop === "1px", `border-top ${placement.footTop}`);
      check(w.name, "the foot carries the section's note with Show all", placement.noteInFoot);

      const rect = await button.boundingBox();
      const font = await button.evaluate((el) => getComputedStyle(el).fontSize);
      if (w.phone) check(w.name, "Show all's tap target is at least 44px tall", (rect?.height ?? 0) >= 44, `height ${rect?.height}`);
      check(w.name, "Show all is the 11px mono link", font === "11px", `font ${font}`);

      const total = Number((await button.textContent())?.match(/\d+/)?.[0] ?? 0);
      if (total <= PREVIEW) throw new Error(`SUMMARY_LONG draws ${total} rows; the fixture needs more than ${PREVIEW} different cleared cards`);
      await button.click();
      await page.waitForTimeout(300);
      check(w.name, "pressing Show all draws every row", (await rows.count()) === total && total > PREVIEW, `rows ${await rows.count()} of ${total}`);
      check(w.name, "Show all is gone once pressed", (await button.count()) === 0);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(w.name, "no sideways scroll", sideways <= 0, `overflow ${sideways}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
