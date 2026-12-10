// Proves a skew reload never lands on a page the reader has left (deploy-skew navigation bounce, fourth report). A skew
// reload is aimed at the address of the moment it starts and the page stays usable while its document loads. Two ways the
// held document used to land on that old address and pull the reader back: (A) a route change after the load had been
// in flight over 30 s (the re-aim window had closed), (B) a change of the search or hash only, which re-aimed nothing.
// Each case holds the document response, moves the reader, then lets the load go and asserts the tab is on the
// address the reader chose. Read-only: signs in and presses, writes nothing.
//
//   VERCEL_DEPLOYMENT_ID=dpl_probe pnpm exec next dev -p 3399   (SkewGuard is inert without a deployment id)
//   PROBE_BASE=http://localhost:3399 node scripts/probe-skew-nav-bounce.mjs
// Mutations: A fails if retargetReload() in skew-guard.tsx expires the re-aim after 30 s (the old RELOAD_INFLIGHT_MS);
// B fails if the `currententrychange` listener in SkewGuard is removed.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const WIDTHS = [
  { label: "phone", width: 390, height: 844, mobile: true },
  { label: "desktop", width: 1300, height: 900, mobile: false },
];

const step = (m) => process.env.PROBE_TRACE && console.log(`  .. ${m}`);
let failed = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};
async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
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
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


await clerkSetup();
const browser = await chromium.launch();
for (const w of WIDTHS) {
  for (const kase of ["A late route change", "B search-only change"]) {
    if (process.env.PROBE_CASE && !kase.startsWith(process.env.PROBE_CASE)) continue;
    const tag = `${w.label} ${w.width}x${w.height} ${kase}`;
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.mobile, isMobile: w.mobile });
    let releaseGate = () => {};
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    try {
      await signIn(page);
      step("signed in");
      await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(4000);
      const target = await page.evaluate(() => {
        for (const a of document.querySelectorAll("a[href^='/']")) {
          const r = a.getBoundingClientRect();
          const h = a.getAttribute("href");
          if (r.width > 20 && r.height > 10 && r.top > 0 && r.top < window.innerHeight && h !== "/collection" && !/[?#]/.test(h) && !h.startsWith("/api/")) return { h, x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
        return null;
      });
      if (process.env.PROBE_TRACE) page.on("request", (r) => r.isNavigationRequest() && step(`nav request ${r.url()}`));
      if (process.env.PROBE_TRACE) page.on("response", (r) => r.request().isNavigationRequest() && step(`nav response ${r.status()} ${r.url()} ${r.headers().location ?? ""}`));
      if (process.env.PROBE_TRACE) page.on("requestfailed", (r) => r.isNavigationRequest() && step(`nav failed ${r.url()}`));
      if (process.env.PROBE_TRACE) await page.evaluate(() => { window.navigation?.addEventListener("currententrychange", () => console.log("[probe] currententrychange")); console.log("[probe] navigation api", !!window.navigation); });
      if (process.env.PROBE_TRACE) page.on("console", (m) => m.text().startsWith("[probe]") && step(m.text()));
      let hold = false;
      const gate = new Promise((r) => (releaseGate = r));
      await page.route("**/*", async (route) => {
        if (hold && route.request().isNavigationRequest()) await gate;
        return route.continue();
      });
      hold = true;
      step("hold on");
      // One evaluate only: Playwright's evaluate stalls while the held document request is pending, so the later address
      // change is scheduled here, in the page, the way mirrorUrl writes it (replaceState).
      await page.evaluate((later) => {
        if (later) setTimeout(() => history.replaceState(history.state, "", "/collection?sort=quantity"), 1500);
        const e = new Error("Loading chunk 123 failed");
        e.name = "ChunkLoadError";
        window.dispatchEvent(new ErrorEvent("error", { error: e, message: e.message }));
      }, !kase.startsWith("A"));
      await page.waitForTimeout(800);
      step("error dispatched");
      let want;
      if (kase.startsWith("A")) {
        check(`${tag}: a link to another route is on screen`, !!target);
        if (!target) continue;
        await page.waitForTimeout(35_000); // past the old 30 s re-aim window, the document still held
        hold = false; // the re-aimed document, if one is made, loads at once
        await page.mouse.click(target.x, target.y);
        await page.waitForURL((u) => u.pathname === target.h, { timeout: 8000 }).catch(() => {});
        want = target.h;
      } else {
        await page.waitForTimeout(2000);
        step("replaced");
        hold = false;
        want = "/collection?sort=quantity";
      }
      releaseGate(); // the held document, if it is still in flight, lands now
      await page.waitForTimeout(8000);
      const u = new URL(page.url());
      const got = u.pathname + u.search + u.hash;
      check(`${tag}: the tab ends on the address the reader is on`, got === want, `wanted ${want}, ended on ${got}`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${tag}: ${String(error.stack).split("\n").slice(0, 3).join(" | ").slice(0, 300)}`);
    } finally {
      releaseGate(); // a held route handler would block close()
      await context.close();
    }
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
