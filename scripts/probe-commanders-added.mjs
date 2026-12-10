// probe:commanders-added — the owned lane's Date added order.
//
// On /commanders at 1300x900, 390x844 and 360x740: press Order, pick Date added · Newest. Expected: the
// address carries `o=added`, every drawn row's foot line carries a date figure, undated rows come last, and
// Oldest first writes `o=added-asc` and draws the figures in a different order than Newest (the direction and
// tie rules themselves are pinned by `added-order.test.ts`). Then open the
// first row and press Back: the order, the figures and the first row survive. A fresh load of the bare lane
// carries no date figure (Fit is untouched). Screenshots go to PROBE_SHOTS when it is set.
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


import { mkdirSync } from "node:fs";

const SHOTS = process.env.PROBE_SHOTS;
const LIST = "ul[class*='list-none']";
const rowLinks = (page) => onPage(page, `${LIST} > li a[href^='/commanders/']`);
const FIGURE = /^(since )?[A-Z][a-z]{2} \d{1,2}( \u2019\d{2})?$/;

async function waitList(page) {
  await onPage(page, LIST).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
}

/** The foot-line date figures of the drawn rows: spans whose whole text is a date. */
async function figures(page) {
  return page.evaluate((sel) => {
    const re = /^(since )?[A-Z][a-z]{2} \d{1,2}( \u2019\d{2})?$/;
    return [...document.querySelectorAll(`main ${sel} > li`)].map((li) => {
      const span = [...li.querySelectorAll("span")].find((s) => re.test(s.textContent.trim()) && s.children.length === 0);
      return span ? span.textContent.trim() : null;
    });
  }, LIST);
}

async function pick(page, label) {
  await onPage(page, "button").filter({ hasText: /Order/ }).or(page.getByRole("button", { name: /^Order/ })).first().click();
  await page.getByRole("menuitemradio", { name: label }).first().click();
  await page.waitForTimeout(500);
}

async function run1(browser, width, height) {
  const label = `${width}`;
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/commanders`, { waitUntil: "load" });
    await waitList(page);
    report(`${label}: Fit draws no date figure`, (await figures(page)).every((f) => f === null), "bare lane");

    await pick(page, /Date added · Newest/);
    report(`${label}: Newest writes o=added`, new URL(page.url()).searchParams.get("o") === "added", page.url());
    const figs = await figures(page);
    const drawn = figs.filter((f) => f !== null);
    report(`${label}: every dated row draws a figure`, drawn.length > 0 && drawn.every((f) => FIGURE.test(f)), `${drawn.length} of ${figs.length}`);
    // Undated rows (null) sit after every dated one.
    const firstNull = figs.indexOf(null);
    report(`${label}: undated rows last`, firstNull === -1 || figs.slice(firstNull).every((f) => f === null), `first undated at ${firstNull}`);
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/commanders-added-newest-${label}.png` }); }

    const first = await rowLinks(page).first().getAttribute("href");
    await rowLinks(page).first().click();
    await page.waitForURL((u) => u.pathname === first, { timeout: 30_000 });
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/commanders", { timeout: 30_000 });
    await waitList(page);
    report(`${label}: Back keeps o=added`, new URL(page.url()).searchParams.get("o") === "added", page.url());
    report(`${label}: Back keeps the figures and the first row`, (await figures(page))[0] === figs[0] && (await rowLinks(page).first().getAttribute("href")) === first, `${(await figures(page))[0]}`);

    await pick(page, /Date added · Oldest/);
    report(`${label}: Oldest writes o=added-asc`, new URL(page.url()).searchParams.get("o") === "added-asc", page.url());
    const oldest = (await figures(page)).filter((f) => f !== null);
    const differs = oldest.join("|") !== drawn.join("|") || new Set(drawn).size === 1;
    report(`${label}: Oldest draws the figures in another order`, differs, `${oldest.slice(0, 3)} vs ${drawn.slice(0, 3)}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/commanders-added-oldest-${label}.png` });
  } finally {
    await context.close();
  }
}

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[1300, 900], [390, 844], [360, 740]]) await run1(browser, w, h);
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
