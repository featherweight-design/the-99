// probe:choose-colour-scope: Help me choose's colour answers belong to that run only (#3738). Press a pip and run the
// form, then open For you and Discover from the strip: neither carries the colour, in the address or on a pip. The
// reverse: a For you colour filter does not pre-fill Help me choose. At phone and desktop width.
// Needs a signed-in account. It submits Help me choose once per width, which spends the account's daily free run.
//
//   PROBE_BASE=http://localhost:3000 node scripts/probe-choose-colour-scope.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!EMAIL.includes("+clerk_test")) throw new Error("This probe signs in with a +clerk_test address.");

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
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
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} (${detail})`);
  if (!ok) failures += 1;
}

const WIDTHS = [
  { label: "phone", width: 390, height: 844 },
  { label: "desktop", width: 1300, height: 900 },
];
// Zero pips on the page would make every "no pip lit" check pass vacuously, so that throws.
const lit = async (page) => {
  const pips = await page.$$("main [role=group] [role=switch]");
  if (pips.length === 0) throw new Error("no colour pips on the page");
  return page.$$eval("main [role=group] [role=switch][aria-checked=true]", (els) => els.map((e) => e.getAttribute("aria-label")));
};
const search = (page) => new URL(page.url()).search;

await clerkSetup();
const browser = await chromium.launch();
for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.label === "phone" });
  const page = await ctx.newPage();
  await signIn(page);
  const strip = (name) => page.getByRole("link", { name: new RegExp(`^${name}`) }).first();

  // Help me choose, a colour pressed, the form run: its results address names the colour.
  await page.goto(`${BASE}/commanders/choose`, { waitUntil: "domcontentloaded" });
  await page.locator("main [role=switch]").first().click();
  await page.locator("main form button[type=submit]:visible").first().click();
  await page.waitForURL(/v=results/, { timeout: 30_000 });
  report(`${w.label}: the run's address carries the colour`, /[?&]c=w/.test(search(page)), search(page));

  await strip("For you").click();
  await page.waitForURL((u) => u.pathname === "/commanders", { timeout: 30_000 });
  await page.waitForTimeout(2500);
  report(`${w.label}: For you after a run has no colour in its address`, !/[?&]c=/.test(search(page)), `"${search(page)}"`);
  if (w.label === "desktop") report(`${w.label}: For you after a run has no pip lit`, (await lit(page)).length === 0, (await lit(page)).join(","));

  // Back to the form, then out to Discover.
  await page.goto(`${BASE}/commanders/choose?c=w&v=results`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await strip("Discover").click();
  await page.waitForURL((u) => u.pathname === "/commanders/discover", { timeout: 30_000 });
  await page.waitForTimeout(2500);
  report(`${w.label}: Discover after a run has no colour in its address`, !/[?&]c=/.test(search(page)), `"${search(page)}"`);

  // The reverse: a For you colour filter does not pre-fill Help me choose.
  await page.goto(`${BASE}/commanders?c=r`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await strip("Help me choose").click();
  await page.waitForURL((u) => u.pathname === "/commanders/choose", { timeout: 30_000 });
  await page.waitForTimeout(2000);
  report(`${w.label}: Help me choose after a For you filter has no colour in its address`, !/[?&]c=/.test(search(page)), `"${search(page)}"`);
  report(`${w.label}: Help me choose after a For you filter has no pip lit`, (await lit(page)).length === 0, (await lit(page)).join(","));
  await ctx.close();
}
await browser.close();
if (failures) {
  console.log(`${failures} failed`);
  process.exit(1);
}
console.log("all passed");
