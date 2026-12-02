// pnpm probe:tour-ask-delay (walkthrough 3.13b): `Take the tour` opens the tour at once. Main held an asked-for tour
// for the 600 ms arrival hush, which exists only for the tour nobody asked for, so the card drew over half a second
// after the page was already clear. Measures press-to-card on Home, phone and desktop. The first press only warms the route (a dev server compiles Home's
// tour on demand); the second, with the route warm, is measured.
//
// Read-only: pressing the row never writes (the seen stamp is spent only while it is unset). PROBE_BASE=<dev url>.
// Needs E2E_AUDIT_USER_* and CLERK_SECRET_KEY.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const VIEWPORTS = [
  { label: "390", width: 390, height: 844, wide: false },
  { label: "1300", width: 1300, height: 900, wide: true },
];
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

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
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const BUDGET_MS = 450;

/** Opens the account menu, presses `Take the tour`, and returns the ms from the press to the first drawn card. */
async function pressTour(page) {
  const row = page.getByRole("menuitem", { name: "Take the tour" });
  for (let attempt = 0; attempt < 3 && !(await row.isVisible().catch(() => false)); attempt++) {
    // Clicked on the element itself: a dev server's own badge can sit over the desktop rail's avatar and swallow a
    // pointer press there. The press that is timed, on the row below, is a real one.
    await page.locator("[data-account-trigger]:visible").first().evaluate((el) => el.click());
    await row.waitFor({ state: "visible", timeout: 6_000 }).catch(() => {});
  }
  await row.waitFor({ state: "visible", timeout: 2_000 });
  // The phone sheet slides in: press the row where it comes to rest, not mid-slide.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  await page.evaluate(() => {
    window.__pressedAt = 0;
    window.__cardAt = 0;
    document.addEventListener("pointerdown", () => { window.__pressedAt = performance.now(); }, { capture: true, once: true });
    const look = () => {
      if (!window.__cardAt && document.querySelector("[data-tour-card]")) window.__cardAt = performance.now();
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const box = await row.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector("[data-tour-card]", { timeout: 20_000 });
  await page.waitForTimeout(100);
  const { pressedAt, cardAt } = await page.evaluate(() => ({ pressedAt: window.__pressedAt, cardAt: window.__cardAt }));
  return Math.round(cardAt - pressedAt);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.waitForTimeout(4_000);
    const notices = page.locator('[data-testid="notices-body"]').first();
    if (await notices.isVisible().catch(() => false)) {
      await page.keyboard.press("Escape");
      await notices.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
    }
    await pressTour(page);
    await page.keyboard.press("Escape");
    await page.waitForSelector("[data-tour-card]", { state: "detached", timeout: 10_000 });
    await page.waitForFunction(() => !new URLSearchParams(location.search).has("tour"), null, { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1_000);
    const ms = await pressTour(page);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/tour-ask-delay-${vp.label}.png` });
    check(ms >= 0 && ms < BUDGET_MS, `${vp.label}: the asked-for tour card draws ${ms} ms after the press (budget ${BUDGET_MS} ms)`);
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
