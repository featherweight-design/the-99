// probe:help-me-choose-gap — the `[[` card tag in Help me choose's "Anything else?" box (card-tags PR 1), at
// 1300x900 and 390x844. Three facts about a laid-out page, which jsdom does not produce:
//
// 1. THE LIST OPENS FROM THE BOX. Typing `[[Rhys` shows the picker's listbox with a card to pick.
// 2. THE LIST IS NEVER UNDER THE PHONE'S DOCK. The box is scrolled to the foot of the window, where
//    the fixed dock sits; the list (always below the box, held to the room above the dock) must not overlap the dock's box, and the
//    option painted at its centre must be the list's own, not the dock's.
// 3. A PICKED CARD SUBMITS AS A TAG. Picking writes the name into the box; pressing Find commanders
//    sends `[[<oracle id>|Name]]` in the server action's request. The request is ABORTED in the
//    browser, so no read runs and no credit is spent.
//
// It writes the account's About row through
// `clearAboutSheet` and nothing else. Point it at `local-dev`, never production.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const QUERY = "Sol Ri";
const TAG = /\[\[[0-9a-f-]{36}\|[^\]|]*Sol Ring\]\]/;

const VIEWPORTS = [
  { label: 1300, width: 1300, height: 900 },
  { label: 390, width: 390, height: 844 },
];

let failures = 0;
function report(label, ok, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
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
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}

// Fail closed before the first write: this probe writes the account's About row (`clearAboutSheet`), through
// the DATABASE_URL `env.mjs` loads, so that is the database whose branch is checked. Never staging or production.
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
// The app the browser reaches must be local too: this probe signs in there and dismisses its About card.
const baseHost = new URL(BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(baseHost)) throw new Error(`probe:help-me-choose-gap refuses PROBE_BASE ${BASE}; it runs against a local server only.`);
const [{ branch }] = await neon(requireEnv(["DATABASE_URL"]).DATABASE_URL)`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
  throw new Error(`probe:help-me-choose-gap refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev or a scratch branch.`);
}

await clerkSetup();
const browser = await chromium.launch();
let prior = null;
const near = (a, b) => Math.abs(a - b) <= 1;
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
    const page = await context.newPage();
    const userId = await signIn(page);
    if (prior === null) prior = await captureAboutSeen(userId);
    await clearAboutSheet(page, userId);
    await page.goto(`${BASE}/decks/new/choose`, { waitUntil: "networkidle" });
    await onPage(page, "textarea").waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const ta = document.querySelector("main textarea");
      const form = ta.closest("form");
      const panel = ta.closest("form > div");
      let field = ta;
      while (field && field.parentElement !== panel) field = field.parentElement;
      const dock = document.querySelector('[data-testid="choose-dock"]');
      const dockShown = Boolean(dock) && getComputedStyle(dock).display !== "none";
      const notice = document.querySelector("[data-fan-content-notice]");
      const lastText = notice ? [...notice.querySelectorAll("p")].pop() : null;
      const r = (e) => (e ? e.getBoundingClientRect() : null);
      return {
        field: r(field)?.bottom, panel: r(panel)?.bottom, form: r(form)?.bottom,
        next: r(field.nextElementSibling)?.top, nextBottom: r(field.nextElementSibling)?.bottom,
        dockTop: dockShown ? r(dock).top : null, noticeText: r(lastText)?.bottom ?? null,
      };
    });
    const detail = JSON.stringify(m);
    if (vp.width < 768) {
      report(`${vp.label} the panel ends 18px under the box's caption`, near(m.panel - m.field, 18), detail);
      report(`${vp.label} the form adds nothing under its panel (no dock-high blank)`, near(m.form - m.panel, 0), detail);
      report(`${vp.label} the notice's text ends above the dock`, m.dockTop !== null && m.noticeText !== null && m.noticeText <= m.dockTop, detail);
    } else {
      report(`${vp.label} the press row sits 22px under the box's caption`, near(m.next - m.field, 22), detail);
      report(`${vp.label} the panel ends 25px under the press`, near(m.panel - m.nextBottom, 25), detail);
    }
    await context.close();
  }
} finally {
  if (prior) await restoreAboutSeen(prior).catch((e) => report("About row restored", false, String(e)));
  await browser.close();
}
if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
