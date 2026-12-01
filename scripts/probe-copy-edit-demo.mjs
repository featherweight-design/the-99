// The copy editor's Edit copy door must work while the landing demo's dialog or a tour is up. Both are full-screen modals that hold
// every other part of the page inert; the door, bar and tray were part of that page (and under the tour's scrim, z-70), so a press on
// the door did nothing. For the demo (/preview/landing, "Try it") and a tour (/?tour=1), at 390 and 1300: the door must be the
// topmost thing at its own centre, and a real press there must open the editor's bar with the modal still open. On the phone the
// header pencil is covered, so the pill must show.
// Needs a dev server with the copy editor's gate open for the account:
//   ADMIN_USER_IDS=<the account's Clerk id> ADMIN_ENV_LABEL=staging VERCEL_PROJECT_PRODUCTION_URL=staging.the-99.dev pnpm dev
//   PROBE_BASE=http://localhost:3000 node scripts/probe-copy-edit-demo.mjs     (read-only; PROBE_SHOTS=<dir> keeps PNGs)
// Sign-in: the +clerk_test account and its fixed email code, as the other probes do.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";

const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const EMAIL = "alpha-test+clerk_test@the99.app";
const VIEWPORTS = [
  { label: "phone", width: 390, height: 844, touch: true },
  { label: "desktop", width: 1300, height: 900, touch: false },
];
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  await page.evaluate(async (email) => {
    try {
      const s = window.Clerk.client.signIn;
      let a = await s.create({ identifier: email });
      if (a.status === "needs_first_factor" || a.status === "needs_client_trust") {
        const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
        await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
        a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      await window.Clerk.setActive({ session: a.createdSessionId });
    } catch {}
  }, EMAIL);
  await page.waitForFunction(() => window.Clerk?.loaded && window.Clerk.user, null, { timeout: 60_000 });
}

// Every drawn door (the phone has the header pencil and, under a covering modal, the pill) with whether a pointer would land on it.
// The press goes to one a pointer can reach, else the first drawn.
const doorState = (page) =>
  page.evaluate(() => {
    const doors = [...document.querySelectorAll("[data-copy-door]")]
      .filter((d) => d.getBoundingClientRect().width > 0)
      .map((door) => {
        const r = door.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return { x, y, topmost: top !== null && door.contains(top) };
      });
    return doors.find((d) => d.topmost) ?? doors[0] ?? null;
  });

async function pressDoor(page, label, vp, modalOpen) {
  const d = await doorState(page);
  check(`${vp.label} ${label}: Edit copy door is drawn`, d !== null);
  if (!d) return;
  check(`${vp.label} ${label}: the door is what a press lands on`, d.topmost);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${vp.label}-${label}-before.png` });
  await page.mouse.click(d.x, d.y);
  await page.waitForTimeout(1200);
  const bar = await page.locator('[role="region"][aria-keyshortcuts]').count();
  check(`${vp.label} ${label}: the press opens the editor bar`, bar === 1, `bars ${bar}`);
  check(`${vp.label} ${label}: the modal is still open`, await modalOpen());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${vp.label}-${label}-after.png` });
}

await clerkSetup();
const browser = await chromium.launch();
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });
  const page = await ctx.newPage();
  await signIn(page);

  await page.goto(`${BASE}/preview/landing`, { waitUntil: "load", timeout: 180_000 });
  await page.getByTestId("demo-start").first().click({ timeout: 30_000 });
  await page.getByTestId("demo-dialog").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await pressDoor(page, "demo", vp, async () => (await page.getByTestId("demo-dialog").count()) === 1);

  await page.goto(`${BASE}/?tour=1`, { waitUntil: "load", timeout: 180_000 });
  await page.locator("[data-tour-card]").waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await pressDoor(page, "tour", vp, async () => (await page.locator("[data-tour-card]").count()) === 1);
  await ctx.close();
}
await browser.close();
if (failed > 0) {
  console.log(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("all checks passed");
