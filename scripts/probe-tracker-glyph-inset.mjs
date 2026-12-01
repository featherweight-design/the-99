// Probe: the Home life-tracker entry's glyph (idle card) is the tracker's own Mini: the same inset on its left and right,
// and a column gap as wide as the mock draws (about 5.5 in the 32x56 mini). Measures the drawn rects at 390 and 1300.
// Read-only: signs in as a +clerk_test account and loads Home; writes nothing. Run:
//   E2E_AUDIT_USER_EMAIL=<+clerk_test account> PROBE_BASE=http://localhost:<port> node scripts/probe-tracker-glyph-inset.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHOTS = process.env.PROBE_SHOTS;
const WIDTHS = [{ label: 390, viewport: { width: 390, height: 844 } }, { label: 1300, viewport: { width: 1300, height: 820 } }];
let failures = 0;
const report = (label, ok, detail = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) failures += 1; };

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL).catch((error) => {
    // setActive can navigate the page before evaluate returns; the reload below checks the session either way.
    if (/Execution context was destroyed/.test(String(error?.message))) return null;
    throw error;
  });
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  // Signing in reloads the page; wait it out (waitForFunction survives the navigation) so the walk's first
  // evaluate never races it.
  await page.waitForFunction(() => window.Clerk?.loaded && window.Clerk.user, null, { timeout: 60_000 });
  await page.waitForLoadState("load");
}


async function walk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  await signIn(page);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  const glyph = page.locator('[data-testid="home-tracker-idle"] svg').first();
  await glyph.waitFor({ state: "visible", timeout: 60_000 });
  const m = await glyph.evaluate((el) => {
    const svg = el.getBoundingClientRect();
    const cells = [...el.querySelectorAll("rect")].slice(1).map((r) => r.getBoundingClientRect());
    const left = Math.min(...cells.map((c) => c.left));
    const right = Math.max(...cells.map((c) => c.right));
    const xs = [...new Set(cells.map((c) => Math.round(c.left * 10)))].sort((x, y) => x - y);
    const firstColRight = Math.max(...cells.filter((c) => Math.round(c.left * 10) === xs[0]).map((c) => c.right));
    return { l: left - svg.left, r: svg.right - right, gap: xs.length > 1 ? xs[1] / 10 - firstColRight : 0, h: svg.height, cols: xs.length };
  });
  const L = (s) => `${width.label}: ${s}`;
  report(L("the glyph draws two columns"), m.cols === 2, `cols ${m.cols}`);
  report(L("left inset equals right inset"), Math.abs(m.l - m.r) < 0.6, `left ${m.l.toFixed(2)}, right ${m.r.toFixed(2)}`);
  report(L("the gap between the columns is the mock's (about 5.5)"), m.gap >= 4.8 && m.gap <= 6.2, `gap ${m.gap.toFixed(2)}`);
  report(L("the glyph is the mock's 56 tall"), Math.abs(m.h - 56) < 0.6, `h ${m.h}`);
  if (SHOTS) await page.locator('[data-testid="home-tracker-idle"]').first().screenshot({ path: `${SHOTS}/glyph-${width.label}.png` });
  await context.close();
}

await clerkSetup();
const browser = await chromium.launch();
try { for (const w of WIDTHS) await walk(browser, w); } finally { await browser.close(); }
if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall checks passed");
