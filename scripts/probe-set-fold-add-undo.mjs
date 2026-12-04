// Gate for walkthrough follow-ups 3.6 (set page) and 3.10 (add-cards review bin and Undo), at phone and desktop.
//
//   3.6  the "$X to finish" fold: the toggle stays as the head, aria-expanded flips on the one button, the fold
//        opens with a grid-rows transition (not an instant swap), its controls leave the tab order while folded,
//        and an unowned cell's art draws at .5 opacity.
//   3.10 in the Add cards review the remove press is a bin, a removed card leaves an Undo row at its own place,
//        Undo puts it back, and the next add clears the Undo row.
//
// Makes no writes: it never presses Save. Signs in through Clerk's dev instance; point it at local-dev.
//
//   PROBE_BASE=http://localhost:3711 node scripts/probe-set-fold-add-undo.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SET = process.env.PROBE_SET ?? null;
const SHEETS = process.env.PROBE_SHEETS ?? null;
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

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
          if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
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


const failures = [];
const check = (w, ok, what, saw) => {
  console.log(`${ok ? "PASS" : "FAIL"} [${w}] ${what}${saw === undefined ? "" : ` (${saw})`}`);
  if (!ok) failures.push(`[${w}] ${what}`);
};

const WIDTHS = [
  { name: "390", width: 390, height: 844, touch: true },
  { name: "1300", width: 1300, height: 900, touch: false },
];

async function setPage(page, w) {
  await page.goto(`${BASE}/collection/sets`, { waitUntil: "domcontentloaded" });
  const href = await page.waitForFunction(
    () => document.querySelector('main a[href^="/collection/sets/"]')?.getAttribute("href") ?? null,
    null,
    { timeout: 60_000 },
  ).then((h) => h.jsonValue());
  await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
  await page.locator("[data-set-cost]").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  const fold = page.locator("[data-cost-fold]").first();
  const toggle = page.locator("[data-set-cost-toggle]").first();
  if (w.width < 768) {
    check(w.name, (await toggle.getAttribute("aria-expanded")) === "false", "the fold starts closed on the phone");
    check(w.name, (await fold.evaluate((el) => getComputedStyle(el).visibility)) === "hidden", "folded content is not in the tab order (visibility hidden)");
    await toggle.click();
    // Mid-flight: the grid track is between 0 and its full height, so the open is a motion, not a swap.
    await page.waitForTimeout(90);
    const mid = await fold.evaluate((el) => getComputedStyle(el).gridTemplateRows);
    await page.waitForTimeout(400);
    const end = await fold.evaluate((el) => getComputedStyle(el).gridTemplateRows);
    check(w.name, mid !== end, "the fold animates open (rows differ mid-flight)", `${mid} -> ${end}`);
    check(w.name, (await toggle.getAttribute("aria-expanded")) === "true", "the same button now reads expanded");
    check(w.name, (await fold.evaluate((el) => getComputedStyle(el).visibility)) === "visible", "open content is reachable");
    await toggle.click();
    await page.waitForTimeout(500);
    check(w.name, (await toggle.getAttribute("aria-expanded")) === "false", "and closes again on the same button");
  } else {
    check(w.name, (await fold.evaluate((el) => getComputedStyle(el).visibility)) === "visible", "desktop: the cost card is always open");
    check(w.name, !(await toggle.isVisible()), "desktop: no toggle is drawn");
  }
  const opacities = await page.evaluate(() =>
    [...document.querySelectorAll("main img.art-lift")].filter((i) => i.complete && i.naturalWidth > 0).map((i) => Number(getComputedStyle(i).opacity)).filter((o) => o > 0));
  const dim = opacities.filter((o) => o < 1);
  check(w.name, dim.length > 0 && dim.every((o) => Math.abs(o - 0.5) < 0.02), "unowned cells draw at .5 opacity", `${dim.length} dim, min ${Math.min(...dim)}`);
}

async function addReview(page, w) {
  await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Add cards", exact: true }).locator("visible=true").first().click({ timeout: 60_000 });
  const dialog = page.getByRole("dialog", { name: /Add cards/ });
  const field = dialog.getByRole("combobox");
  const addOne = async (query) => {
    await field.fill(query, { timeout: 60_000 });
    const option = dialog.getByRole("option").first();
    await option.waitFor({ timeout: 30_000 });
    await option.click();
  };
  await addOne("Sol Ring");
  const remove = dialog.getByRole("button", { name: /^Take .* off the list$/ }).first();
  await remove.waitFor({ timeout: 30_000 });
  check(w.name, (await remove.locator("svg").count()) === 1 && (await remove.innerText()).trim() === "", "the remove press is a drawn bin, not a ✕ character");
  await remove.click();
  const undo = dialog.getByRole("button", { name: "Undo", exact: true });
  await undo.waitFor({ timeout: 10_000 });
  check(w.name, (await dialog.getByRole("button", { name: /^Take .* off the list$/ }).count()) === 0, "the removed line is gone");
  check(w.name, await undo.isVisible(), "an Undo row takes its place");
  await undo.click();
  check(w.name, (await dialog.getByRole("button", { name: /^Take .* off the list$/ }).count()) === 1 && (await undo.count()) === 0, "Undo puts the card back and the row leaves");
  await dialog.getByRole("button", { name: /^Take .* off the list$/ }).first().click();
  await undo.waitFor({ timeout: 10_000 });
  await addOne("Arcane Signet");
  await page.waitForTimeout(400);
  check(w.name, (await undo.count()) === 0, "the next add clears the Undo row");
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.touch, isMobile: w.touch });
    const page = await context.newPage();
    await signIn(page);
    try {
      await setPage(page, w);
      await addReview(page, w);
    } catch (e) {
      check(w.name, false, `probe step threw: ${String(e).split("\n")[0]}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} FAILED` : "\nall passed");
process.exit(failures.length ? 1 : 0);
