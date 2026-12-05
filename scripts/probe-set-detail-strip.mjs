// probe:set-detail-strip — a set's own page (/collection/sets/<code>) keeps the Collection place strip, at 390 (touch)
// and 1300 wide. Reported by Hugh: opening a set from Sets dropped the Cards / Sets / Proxies tab row, so another
// collection tab was a Back away.
//
// WHAT IT PROVES, each press a real tap or click at the control's centre:
//  - the place strip (`nav` with the collection-tab testids) is visible on a set's page, with Sets the current tab
//    (`aria-current`), above the set's own breadcrumb;
//  - pressing the Cards tab from there lands on /collection, and Sets from there lands on /collection/sets;
//  - an unknown set code (the failure page) keeps the strip too;
//  - nothing wider than the page.
// On main the set page sits outside the `(list)` route group, so no strip renders and the first check fails.
//
// READ-ONLY: it signs in and reads pages, so it may run on local-dev. SET_CODE is a set the catalog holds.
//   SET_CODE=4ed PROBE_BASE=http://localhost:3517 PROBE_WIDTH=phone node scripts/probe-set-detail-strip.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const CODE = process.env.SET_CODE;
if (!CODE) throw new Error("set SET_CODE to a set the catalog holds");
const ALL = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
const WIDTHS = ALL.filter((w) => w.label === process.env.PROBE_WIDTH);
if (WIDTHS.length !== 1) throw new Error("set PROBE_WIDTH to phone or desktop");
const SHOTS = process.env.PROBE_SHOTS;
const TAB = (name) => `[data-testid="collection-tab-${name}"]`;
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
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
}
const calm = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
  .map((a) => a.finished.catch(() => {}))));
async function visit(page, url) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (error) {
    if (!String(error.message).includes("ERR_ABORTED")) throw error;
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
}
async function press(page, touch, locator) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  await locator.scrollIntoViewIfNeeded();
  await calm(page);
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box to press");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
const shown = (page, selector, timeout = 30_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.touch, isMobile: w.touch });
    const page = await context.newPage();
    await signIn(page);
    const at = (path) => page.waitForFunction((p) => location.pathname === p, path, { timeout: 30_000 }).then(() => true, () => false);

    await visit(page, `${BASE}/collection/sets/${CODE}`);
    const strip = await shown(page, TAB("sets"), 60_000);
    report(`${w.label}: the set page draws the place strip`, strip, strip ? "Sets tab visible" : "no collection tab on the set page");
    if (strip) {
      const current = await page.locator(TAB("sets")).first().getAttribute("aria-current");
      report(`${w.label}: Sets is the current tab`, current === "page", `aria-current=${current}`);
      const tab = await page.locator(TAB("sets")).first().boundingBox();
      const crumb = await page.getByText(new RegExp(`Collection\\s*/\\s*Sets\\s*/\\s*${CODE}`, "i")).first().boundingBox().catch(() => null);
      report(`${w.label}: the strip sits above the breadcrumb`, !!crumb && !!tab && tab.y + tab.height <= crumb.y, `tab bottom=${tab ? Math.round(tab.y + tab.height) : "none"}, crumb top=${crumb ? Math.round(crumb.y) : "none"}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w.label}-set-detail.png` });
      await press(page, w.touch, page.locator(TAB("cards")).first());
      report(`${w.label}: Cards from a set page lands on /collection`, await at("/collection"), `path=${new URL(page.url()).pathname}`);
      await visit(page, `${BASE}/collection/sets/${CODE}`);
      await shown(page, TAB("sets"), 60_000);
      await press(page, w.touch, page.locator(TAB("sets")).first());
      report(`${w.label}: Sets from a set page lands on /collection/sets`, await at("/collection/sets"), `path=${new URL(page.url()).pathname}`);
    }

    await visit(page, `${BASE}/collection/sets/zzzzz`);
    const unknown = await shown(page, TAB("sets"), 60_000);
    report(`${w.label}: an unknown code keeps the strip`, unknown, unknown ? "Sets tab visible" : "no collection tab");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w.label}-set-unknown.png` });

    await visit(page, `${BASE}/collection/sets/${CODE}`);
    await shown(page, "main", 60_000);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    report(`${w.label}: nothing wider than the page`, wide <= 0, `overflow ${wide}px`);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
