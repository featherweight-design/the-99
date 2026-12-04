// probe:skew-nav-target — a skew reload mid-navigation lands on the page the reader pressed for (issue #3657).
//
// After a deploy, a tab left open on Friends whose next lazy chunk fails (Next reports `Loading chunk N failed`) used
// to reload ITS OWN address, so pressing Home drew the pending state and then Friends again. The guard now reloads onto
// the pressed link's target. Here the target's RSC request is held 2.5s, the press is real (a mouse click at 1300, a
// touch tap at 390), and the failure the browser would raise is dispatched while the press is pending.
//
//   1. the tab ends on Home, and stays there (read twice, a second apart);
//   2. a skew error with no navigation pending still reloads in place (the address does not change).
//
// Needs a dev server started with a deployment id, so the guard mounts its listeners (a local server has none):
//   VERCEL_DEPLOYMENT_ID=probe-skew pnpm dev --port 3622
//   PROBE_BASE=http://localhost:3622 pnpm probe:skew-nav-target
// Mutation it fails on: `reloadForSkew` calling `window.location.reload()` unconditionally (check 1 reads /friends).
// Makes no writes beyond what signing in does. Never production.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (/the99\.app|vercel\.app/.test(BASE)) throw new Error("probe:skew-nav-target never runs against a deployed origin.");
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

async function signIn(page, email, password) {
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
    [email, password ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


let failures = 0;
function check(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}: ${detail}`);
  if (!ok) failures += 1;
}

const SKEW = () =>
  window.dispatchEvent(new ErrorEvent("error", { error: new Error("Loading chunk 77 failed."), message: "Loading chunk 77 failed." }));

async function press(page, touch, locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("press target has no box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

/** The guard mounts no listeners without a deployment id: say so rather than fail as a regression. */
async function requireDeploymentId() {
  const res = await fetch(`${BASE}/api/live`);
  const { deploymentId } = await res.json();
  if (!deploymentId) throw new Error("Start the dev server with VERCEL_DEPLOYMENT_ID set (see the header).");
}

async function run(browser, label, viewport, touch) {
  const context = await browser.newContext({ viewport, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  try {
    await signIn(page, EMAIL, PASSWORD);
    await page.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main");
    await page.waitForTimeout(1500);
    // Hold the target's RSC request so the press stays pending while the failure lands.
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.headers()["rsc"] === "1" && url.pathname === "/") await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    const home = page.locator('nav a[href="/"]:visible, aside a[href="/"]:visible').first();
    // The dev server's own indicator sits over the first tab slot at phone width.
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await press(page, touch, home);
    await page.waitForTimeout(400);
    await page.evaluate(SKEW);
    await page.waitForURL((u) => u.pathname === "/", { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const first = new URL(page.url()).pathname;
    await page.waitForTimeout(1000);
    const second = new URL(page.url()).pathname;
    check(`${label}: a skew error mid-press lands on Home and stays`, first === "/" && second === "/", `read ${first} then ${second}`);
  } finally {
    await context.close();
  }
}

async function runInPlace(browser, label, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  try {
    await signIn(page, EMAIL, PASSWORD);
    await page.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main");
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__before = true; });
    await page.evaluate(SKEW);
    await page.waitForTimeout(2500);
    const reloaded = await page.evaluate(() => window.__before !== true);
    check(`${label}: a skew error with no press reloads in place`, reloaded && new URL(page.url()).pathname === "/friends", `reloaded ${reloaded} at ${new URL(page.url()).pathname}`);
  } finally {
    await context.close();
  }
}

await requireDeploymentId();
await clerkSetup();
const browser = await chromium.launch();
try {
  await run(browser, "1300", { width: 1300, height: 900 }, false);
  await run(browser, "390", { width: 390, height: 844 }, true);
  await runInPlace(browser, "1300", { width: 1300, height: 900 });
} finally {
  await browser.close();
}
if (failures > 0) {
  console.log(`${failures} check(s) failed.`);
  process.exit(1);
}
console.log("All checks passed.");
