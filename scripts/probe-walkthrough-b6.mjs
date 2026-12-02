// probe:walkthrough-b6 — walkthrough B6 (12.11 per R4; 8.4 and 12.10), at 390x844 and 1300x900, against a real Postgres.
//   Toasts: only a success expires. A success toast (role="status") is gone once its 5s window runs out; an error
//   toast (role="alert", here the Credits page's failed Buy) is still drawn long after that window and goes only when
//   its close is pressed. Moments: a bubble already showing stays through a toast opening over the page (a hold only
//   stops arrival), and on touch a bare pointerdown (the start of a scroll) does not dismiss it. Red on main: the
//   error toast expires, a toast ends the bubble, a touch pointerdown ends the bubble.
// WRITES (only the audit account's own `moments_spent`, put back in `finally`, and its About stamp as every probe does).
//   PROBE_BASE=http://localhost:3213 node scripts/probe-walkthrough-b6.mjs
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
  // The About gate, cleared as `probe:verdict-block` clears it, with `greatest` so a checkout
  // pinned behind the database never lowers the stored value.
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}

const TOAST_WINDOW = 5000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The drawn toast with `role` (and `text`, when given): a fixed-position element, so the route announcer and the empty live regions never match. */
const toastWith = (page, role, text = "") =>
  page.evaluate(([r, t]) => [...document.querySelectorAll(`[role="${r}"]`)].some((n) => getComputedStyle(n).position === "fixed" && n.getClientRects().length > 0 && (n.textContent ?? "").includes(t) && (t !== "" || n.querySelector("button"))), [role, text]);
const bubbleOpen = (page) => page.evaluate(() => document.querySelector("[role='note'][data-moment-bubble]") !== null);

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  let userId = null;
  let spent = null;
  try {
    for (const { label, viewport } of WIDTHS) {
      const context = await browser.newContext({ viewport, hasTouch: label === 390 });
      const page = await context.newPage();
      userId = await signIn(page);
      if (spent === null) {
        const rows = await sql`select moments_spent as spent from user_prefs where user_id = ${userId}`;
        spent = rows[0]?.spent ?? [];
      }

      // Success: a status toast announced through the shipped event expires after its window.
      await page.goto(`${BASE}/credits`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      await wait(3000);
      await page.evaluate(() => {
        window.dispatchEvent(new CustomEvent("collection-edit-toast", { detail: { text: "Probe saved", entryId: "probe", removed: false, done: true } }));
        window.dispatchEvent(new Event("collection-edit-toast-arm"));
      });
      await page.waitForFunction(() => document.body.textContent.includes('Probe saved'), null, { timeout: 5000 }).catch(() => null);
      report(`${label}px · a success toast is drawn`, await toastWith(page, "status", "Probe saved"), "role=status, fixed");
      await wait(TOAST_WINDOW + 2500);
      report(`${label}px · the success toast expired`, !(await toastWith(page, "status", "Probe saved")), "gone after its window");

      // Error: a refused Hide on the For you list draws the failed toast.
      await page.goto(`${BASE}/commanders`, { waitUntil: "domcontentloaded" });
      const hide = page.locator('button[aria-label^="Hide "]').first();
      await hide.waitFor({ timeout: 30_000 });
      await wait(1500);
      await page.route("**/commanders*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
      await hide.click();
      await wait(1200);
      report(`${label}px · a refused Hide draws an error toast`, await toastWith(page, "alert", "couldn"), "role=alert, fixed");
      await wait(TOAST_WINDOW + 3000);
      const stays = await toastWith(page, "alert", "couldn");
      report(`${label}px · the error toast outlives the 5s window`, stays, stays ? "still drawn at 8s" : "expired");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/b6-error-toast-${label}.png` });
      const close = page.locator('[role="alert"] button[aria-label]').first();
      if (await close.isVisible().catch(() => false)) await close.click();
      await wait(400);
      report(`${label}px · its close button dismisses it`, !(await toastWith(page, "alert", "couldn")), "gone after Close");
      await page.unroute("**/commanders*");

      // Moments: the Decks page, every moment unspent and the visit fresh.
      await sql`update user_prefs set moments_spent = '{}' where user_id = ${userId}`;
      await page.addInitScript(() => localStorage.removeItem("the99.moments.visit"));
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      await page.evaluate(() => localStorage.removeItem("the99.moments.visit"));
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector("[role='note'][data-moment-bubble]", { timeout: 15_000 }).catch(() => null);
      const shown = await bubbleOpen(page);
      report(`${label}px · a moment bubble is showing`, shown, "the first unspent moment");
      if (shown) {
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/b6-moment-${label}.png` });
        await page.evaluate(() => {
          window.dispatchEvent(new CustomEvent("collection-edit-toast", { detail: { text: "Probe saved", entryId: "probe", removed: false, done: true } }));
          window.dispatchEvent(new Event("collection-edit-toast-arm"));
        });
        await wait(1800);
        report(`${label}px · the bubble stays through a toast`, await bubbleOpen(page), "a hold stops arrival only");
        await wait(1000);
        if (label === 390) {
          await page.evaluate(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })));
          await wait(300);
          report(`${label}px · a touch pointerdown (a scroll start) leaves the bubble`, await bubbleOpen(page), "no dismiss until the tap");
        }
      }
      await context.close();
    }
  } finally {
    try {
      if (userId && spent !== null) await sql`update user_prefs set moments_spent = ${spent} where user_id = ${userId}`;
    } catch (err) {
      console.error("cleanup failed:", err);
      failures += 1;
    }
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
