// probe:review-r2 — the import review's R2 redesign, pressed in a real browser at 390x844 and 1300x900 (collection
// refresh, design/design_handoff_the99_collection_refresh, board P1-Review).
//
// What jsdom cannot see, and the unit tests therefore do not prove:
//   - A Replace's review leads with ONE summary (the "before → after" figure, then four cells in one row) and draws no
//     second set of figures: the four tiles, the matched banner and the mini stats are gone.
//   - PHONE: the review's header is the flow's one bar (56px, title 19px) and the body's gutter is 16px. DESKTOP: no
//     bar; the page title is 28px.
//   - The issue entry ("View N issues") sits in the foot of the last issue box, and the "Some rows were left out"
//     panel is gone. Issue rows keep their 3px warning rule.
//   - An Add's review keeps its shipped summary (no R2 summary), and its lists run the body's full width.
//   - No sideways scroll on either review.
//
// It signs in, loads /collection/replace, pastes a list with one unknown name and presses Preview: that parses the
// paste into an upload the flow leaves unconfirmed, so it refuses any database but a scratch branch
// (`assertScratchBranch`). It never confirms. The account needs a collection, so a Replace has its comparison.
//
//   PROBE_BASE=http://localhost:3158 pnpm probe:review-r2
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
  assertScratchBranch(branch, "probe:review-r2");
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

const PASTE = "1 Sol Ring\n1 Zzqx Notacard Vorn";

/** Opens the review for one mode (`replace` or `add`) from a fresh paste. */
async function openReview(page, mode) {
  await page.goto(`${BASE}/collection/replace`, { waitUntil: "domcontentloaded" });
  await page.locator("main h1:visible").first().waitFor({ timeout: 60_000 });
  // A press before hydration does nothing: press until the paste box opens.
  const textarea = page.locator("main textarea");
  for (let i = 0; i < 10 && !(await textarea.isVisible()); i++) {
    await page.getByRole("button", { name: "Paste a list instead" }).click();
    await textarea.waitFor({ timeout: 3_000 }).catch(() => {});
  }
  await textarea.fill(PASTE);
  await page.getByRole("button", { name: /^Preview/ }).click();
  await page.locator(`main [data-choice=${mode}]`).waitFor({ timeout: 60_000 });
  await page.locator(`main [data-choice=${mode}]`).click();
  await page.getByRole("button", { name: new RegExp(`^Review the ${mode}`) }).click();
  await page.getByRole("button", { name: /^View 1 issue$/ }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(500);
}

/** What the review draws, measured in one pass. */
const readReview = () => {
  const main = document.querySelector("main");
  const visible = (el) => el.getClientRects().length > 0;
  const summary = main.querySelector('section[aria-label="Review before you replace"]');
  const cells = summary ? [...summary.querySelectorAll(":scope > ul > li")] : [];
  const exact = (text) => [...main.querySelectorAll("*")].filter((el) => visible(el) && el.children.length === 0 && el.textContent.trim() === text);
  const h1 = [...main.querySelectorAll("h1")].find(visible);
  // The phone's header bar; on desktop the h1 holds the title.
  const head = ["Review before you replace", "Review before you add"].flatMap(exact).find((el) => el.tagName !== "H1");
  const bar = head?.parentElement;
  const view = [...main.querySelectorAll("button")].find((b) => visible(b) && /^View 1 issue$/.test(b.textContent.trim()));
  const issueBox = view?.closest("section");
  const issueRow = issueBox?.querySelector("li");
  // A deck box is a section whose band (a div) holds its h2; the summary and the step frame are not boxes.
  const boxes = [...main.querySelectorAll("section")].filter((s) => visible(s) && s.querySelector(":scope > div > h2"));
  const added = boxes.find((s) => /What gets added/i.test(s.querySelector(":scope > div > h2")?.textContent ?? ""));
  const body = added?.parentElement?.getBoundingClientRect();
  const firstBox = boxes[0]?.getBoundingClientRect();
  return {
    summary: !!summary && visible(summary),
    summaryFigure: summary?.querySelector("p")?.textContent ?? "",
    cells: cells.length,
    cellTops: [...new Set(cells.map((c) => Math.round(c.getBoundingClientRect().top)))].length,
    goingDown: exact("going down").length,
    leftOut: exact("Some rows were left out.").length,
    h1: h1 ? getComputedStyle(h1).fontSize : null,
    headSize: head ? getComputedStyle(head).fontSize : null,
    barHeight: bar ? bar.getBoundingClientRect().height : 0,
    gutter: firstBox ? Math.round(firstBox.left - main.getBoundingClientRect().left) : null,
    viewInIssueBox: !!issueBox && issueBox.lastElementChild?.contains(view),
    issueBoxIsLast: !!issueBox && boxes[boxes.length - 1] === issueBox,
    issueRule: issueRow ? getComputedStyle(issueRow).borderLeftWidth : null,
    addedWidth: added ? Math.round(added.getBoundingClientRect().width) : null,
    bodyWidth: body ? Math.round(body.width) : null,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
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

      await openReview(page, "replace");
      const r = await page.evaluate(readReview);
      check(w.name, "a Replace leads with the one summary", r.summary && /→/.test(r.summaryFigure), r.summaryFigure);
      check(w.name, "the summary's four cells sit in one row", r.cells === 4 && r.cellTops === 1, `${r.cells} cells, ${r.cellTops} rows`);
      check(w.name, "no second set of figures (the four tiles are gone)", r.goingDown === 1, `"going down" drawn ${r.goingDown}x`);
      check(w.name, 'the "Some rows were left out" panel is gone', r.leftOut === 0, `${r.leftOut}`);
      check(w.name, "View 1 issue sits in the issue box's foot", r.viewInIssueBox);
      check(w.name, "the issue box is the review's last box", r.issueBoxIsLast);
      check(w.name, "an issue row keeps its 3px rule", r.issueRule === "3px", r.issueRule);
      if (w.phone) {
        check(w.name, "the review's bar is 56px tall", Math.round(r.barHeight) === 56, `${r.barHeight}px`);
        check(w.name, "the bar's title is 19px", r.headSize === "19px", r.headSize);
        check(w.name, "the body's gutter is 16px", r.gutter === 16, `${r.gutter}px`);
      } else {
        check(w.name, "the page title is 28px", r.h1 === "28px", r.h1);
      }
      check(w.name, "no sideways scroll on the Replace review", r.sideways <= 0, `overflow ${r.sideways}px`);

      await openReview(page, "add");
      const a = await page.evaluate(readReview);
      check(w.name, "an Add keeps its shipped summary (no R2 summary)", !a.summary);
      check(w.name, "an Add's list runs the body's full width", a.addedWidth !== null && a.addedWidth === a.bodyWidth, `${a.addedWidth} of ${a.bodyWidth}px`);
      check(w.name, "View 1 issue sits in the Add's issue box foot", a.viewInIssueBox);
      check(w.name, "no sideways scroll on the Add review", a.sideways <= 0, `overflow ${a.sideways}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
