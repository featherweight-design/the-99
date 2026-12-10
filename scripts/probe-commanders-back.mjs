// probe:commanders-back — Back from a commander returns to the window and scroll the reader left.
//
// On each lane (/commanders owned, /discover) at 1300x900, 390x844 and 360x740: reveal to 50,
// scroll to row 40 and open it, press Back. Expected: 50 rows drawn and row 40 at the same place
// on screen (within 2px). Then the other half of the rule: arriving by a fresh navigation starts
// at 25 again. (A filter or order change narrowing the window to 25 is the lists' existing reset, unchanged.)
//
// It makes no writes (read-only). Point it at `local-dev` or a scratch branch.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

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
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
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


const LIST = "ul[class*='list-none']";
const links = (page) => onPage(page, `${LIST} > li a[href^='/commanders/']`);
const drawn = (page) => links(page).count();
const MORE = (page) => onPage(page, "button").filter({ hasText: /^Show 25 more/ }).first();

async function waitList(page) {
  await onPage(page, LIST).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
}

async function lane(browser, width, height, path) {
  const label = `${width} ${path}`;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}${path}`, { waitUntil: "load" });
    if (new URL(page.url()).pathname !== path) throw new Error(`${label}: landed on ${page.url()}`);
    await waitList(page);
    report(`${label}: a fresh visit starts at 25`, (await drawn(page)) === 25, `${await drawn(page)} drawn`);
    await MORE(page).click();
    await page.waitForFunction((sel) => document.querySelectorAll(`main ${sel} > li a[href^='/commanders/']`).length >= 50, LIST, { timeout: 30_000 });
    const target = links(page).nth(39);
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const before = (await target.boundingBox())?.y;
    const href = await target.getAttribute("href");
    await target.click();
    await page.waitForURL((u) => u.pathname === href, { timeout: 30_000 });
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForURL((u) => u.pathname === path, { timeout: 30_000 });
    await waitList(page);
    await page.waitForFunction((sel) => document.querySelectorAll(`main ${sel} > li a[href^='/commanders/']`).length >= 50, LIST, { timeout: 8_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const n = await drawn(page);
    const after = n > 39 ? (await links(page).nth(39).boundingBox())?.y : undefined;
    report(`${label}: Back restores 50 rows`, n === 50, `${n} drawn`);
    report(`${label}: Back keeps row 40 where it was`, before !== undefined && after !== undefined && Math.abs(after - before) <= 2,
      `top ${before} then ${after}`);
    // A fresh arrival (not Back) starts over: a different address first, so this is a new entry
    // and not a same-URL load, which the browser turns into a replace that keeps the entry's state.
    await page.goto(`${BASE}/collection`, { waitUntil: "load" });
    await page.goto(`${BASE}${path}`, { waitUntil: "load" });
    await waitList(page);
    report(`${label}: a new visit after that starts at 25 again`, (await drawn(page)) === 25, `${await drawn(page)} drawn`);
  } finally {
    await context.close();
  }
}

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[1300, 900], [390, 844], [360, 740]]) {
      for (const path of ["/commanders", "/commanders/discover"]) await lane(browser, w, h, path);
    }
  } finally {
    await browser.close();
  }
}

run()
  .catch((error) => { failures += 1; console.error(error); })
  .finally(() => {
    console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
