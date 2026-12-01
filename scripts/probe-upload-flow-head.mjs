// probe:upload-flow-head — the upload flow's header and the choice cards' callouts, pressed in a real browser at
// 390x844 and 1300x900 (collection refresh R1, design/design_handoff_the99_collection_refresh, board P1-Upload).
//
// What jsdom cannot see, and the unit tests therefore do not prove:
//   - PHONE: the Upload step's header is the flow's one bar: 56px tall, the ‹ in a 44px slot at its start, the title at
//     19px. DESKTOP: no bar; the page title at 28px.
//   - The choice step's title at the swept scale: 22px on the phone, 28px on desktop.
//   - PHONE: a card's callouts (the overwrite warning, the note, the unavailable reason) run the card's full inner width,
//     out under the radio column; DESKTOP: they start at the card's inner edge as before.
//   - No sideways scroll at either step.
//
// It signs in, loads /collection/replace, pastes one line and presses Preview: that parses the paste into an upload the
// flow leaves unconfirmed, so it refuses any database but a scratch branch (`assertScratchBranch`). It never confirms.
//
//   PROBE_BASE=http://localhost:3158 pnpm probe:upload-flow-head
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const CLERK_KEY = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
if (!CLERK_KEY.startsWith("pk_test_")) throw new Error("refusing: not a Clerk development instance");

// Preview writes an unconfirmed upload: refuse any database but a scratch branch. The dev server must read the same one.
{
  const [{ branch }] = await neon(DATABASE_URL)`select current_setting('neon.branch_id', true) as branch`;
  assertScratchBranch(branch, "probe:upload-flow-head");
}

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];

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

/** The visible h1 in main: its font size, and (on the phone) the bar it sits in and the ‹ slot before it. */
const readHead = () => {
  const h1 = [...document.querySelectorAll("main h1")].find((h) => h.getClientRects().length > 0);
  if (!h1) return null;
  const bar = h1.parentElement;
  const back = bar?.querySelector(':scope > a[href="/collection"]');
  const b = back?.getBoundingClientRect();
  return {
    size: getComputedStyle(h1).fontSize,
    barHeight: bar?.getBoundingClientRect().height ?? 0,
    back: b ? { w: b.width, h: b.height, left: b.left } : null,
  };
};

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      await page.goto(`${BASE}/collection/replace`, { waitUntil: "domcontentloaded" });
      await page.locator("main h1:visible").first().waitFor({ timeout: 60_000 });

      const up = await page.evaluate(readHead);
      if (w.phone) {
        check(w.name, "the Upload bar is 56px tall", Math.round(up?.barHeight ?? 0) === 56, `${up?.barHeight}px`);
        check(w.name, "the ‹ is a 44px slot at the bar's start", up?.back?.w === 44 && up?.back?.h === 44 && up.back.left <= 6, JSON.stringify(up?.back));
        check(w.name, "the bar's title is 19px", up?.size === "19px", up?.size);
      } else {
        check(w.name, "the Upload page title is 28px", up?.size === "28px", up?.size);
      }
      let sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(w.name, "no sideways scroll on Upload", sideways <= 0, `overflow ${sideways}px`);

      // A press before hydration does nothing: press until the paste box opens.
      const textarea = page.locator("main textarea");
      for (let i = 0; i < 10 && !(await textarea.isVisible()); i++) {
        await page.getByRole("button", { name: "Paste a list instead" }).click();
        await textarea.waitFor({ timeout: 3_000 }).catch(() => {});
      }
      await textarea.fill("1 Sol Ring");
      await page.getByRole("button", { name: /^Preview/ }).click();
      await page.locator("main [role=radiogroup]").waitFor({ timeout: 60_000 });

      const choice = await page.evaluate(readHead);
      check(w.name, `the choice title is ${w.phone ? 22 : 28}px`, choice?.size === (w.phone ? "22px" : "28px"), choice?.size);

      // Every boxed callout inside a choice card starts at the card's inner left edge (its border plus its padding).
      const callouts = await page.evaluate(() =>
        [...document.querySelectorAll("main [role=radio]")].flatMap((card) => {
          const cs = getComputedStyle(card);
          const inner = card.getBoundingClientRect().left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
          return [...card.querySelectorAll("div, span")]
            .filter((d) => parseFloat(getComputedStyle(d).borderTopLeftRadius) === 10 && d.getClientRects().length > 0)
            .map((d) => Math.round(d.getBoundingClientRect().left - inner));
        }),
      );
      check(w.name, "the cards carry a callout", callouts.length > 0, `callouts ${callouts.length}`);
      check(w.name, "each callout starts at its card's inner edge", callouts.every((dx) => Math.abs(dx) <= 1), `offsets ${callouts.join(",")}`);

      sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(w.name, "no sideways scroll on the choice", sideways <= 0, `overflow ${sideways}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
