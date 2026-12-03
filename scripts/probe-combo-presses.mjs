// Three presses on the Collection's combos view, at 390 and 1300:
//  1. Own one: How it works (phone: the pair) opens ONLY the combo sheet, with no card under it first (3.4a).
//  2. Own both: a card pressed inside that combo pages through just the pair ("1 of 2"), never the collection (3.4b).
//  3. Edit copies: from a card pressed in the list, Edit copies > More > Save leaves no frame with neither the sheet nor the card on screen,
//     so the details do not pause and reopen (3.12b), and with every action held 2.5s the card is back inside 800ms of Save (3.12). This one WRITES one copy: run it on a scratch branch, never local-dev.
//
// `PROBE_BASE=<dev url> E2E_AUDIT_USER_EMAIL=<+clerk_test account> node scripts/probe-combo-presses.mjs`. `PROBE_SHOTS=<dir>` keeps frames.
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


const cardLayers = (page) => page.locator('[aria-labelledby="card-modal-title"]').count();
const comboLayers = (page) => page.locator("[data-card-combo]").count();
const GAP_MS = 120;

async function openCombo(page, vp) {
  const select = vp.wide ? page.getByRole("button", { name: "How it works" }).first() : page.locator("[data-combo-pair]").first();
  // Any frame with a card's details up counts: main opens the card first and the combo after it.
  await page.evaluate(() => {
    window.__sawCard = false;
    const look = () => {
      if (document.querySelector('[aria-labelledby="card-modal-title"]')) window.__sawCard = true;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await select.click();
  await page.waitForTimeout(2500);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);

    await page.goto(`${BASE}/collection?combos=one`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-combo-pair]", { timeout: 30_000 });
    await openCombo(page, vp);
    check((await comboLayers(page)) === 1 && !(await page.evaluate(() => window.__sawCard)), `${vp.label}: Own one opens only the combo sheet (combo ${await comboLayers(page)}, card ${await cardLayers(page)}, card seen on the way ${await page.evaluate(() => window.__sawCard)})`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-presses-${vp.label}-one.png` });

    await page.goto(`${BASE}/collection?combos=both`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-combo-pair]", { timeout: 30_000 });
    await openCombo(page, vp);
    await page.waitForSelector("[data-card-combo]", { timeout: 20_000 });
    await page.locator("[data-card-combo] [data-testid=receipt-tile]").first().click();
    await page.waitForSelector('[aria-labelledby="card-modal-title"]', { timeout: 20_000 });
    await page.waitForTimeout(900);
    const text = await page.locator('[aria-labelledby="card-modal-title"]').first().innerText();
    const total = Number(/\b\d[\d,]* of (\d[\d,]*)\b/.exec(text)?.[1]?.replace(/,/g, "") ?? 1);
    check(total <= 2, `${vp.label}: a card in the combo pages through the pair only (total ${total})`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-presses-${vp.label}-card.png` });

    // Edit copies is drawn on a card with no sheet under it, so 3.12b starts from a card pressed in the list itself.
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main button[aria-busy]", { timeout: 30_000 });
    await page.locator("main button[aria-busy]").first().click();
    await page.waitForSelector('[aria-labelledby="card-modal-title"]', { timeout: 20_000 });
    await page.waitForTimeout(900);
    const edit = page.locator("[data-testid=edit-copies-link]").first();
    if (!(await edit.isVisible().catch(() => false))) {
      await page.getByText("All details").first().click().catch(() => {});
      await page.waitForTimeout(800);
    }
    if (!(await edit.isVisible().catch(() => false))) {
      check(false, `${vp.label}: the card's Edit copies link is drawn (the Edit copies switch may be off for this account)`);
      await context.close();
      continue;
    }
    await edit.click();
    const save = page.getByRole("button", { name: /^Save/ });
    await save.waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "More" }).first().click();
    await page.evaluate(() => {
      const gaps = [];
      let last = null;
      const frame = (t) => {
        const card = document.querySelector('[aria-labelledby="card-modal-title"]');
        const sheet = [...document.querySelectorAll("button")].some((b) => /^(Save|Saving|Retry)/.test(b.textContent ?? ""));
        if (card || sheet) {
          if (last !== null) gaps.push(t - last);
          last = null;
        } else if (last === null) last = t;
        window.__gaps = gaps;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    // Every Server Action answers 2.5s late from here, so a Save that waits for the write cannot get the card back inside 800ms (3.12).
    const LATE_MS = 2500;
    await page.route("**/*", async (route) => {
      const r = route.request();
      if (r.method() === "POST" && r.headers()["next-action"]) await new Promise((done) => setTimeout(done, LATE_MS));
      await route.continue();
    });
    const pressed = Date.now();
    await save.click();
    const back = await page
      .waitForFunction(
        () => document.querySelector('[aria-labelledby="card-modal-title"]') && ![...document.querySelectorAll("button")].some((b) => /^(Save|Saving|Retry)/.test(b.textContent ?? "")),
        undefined,
        { timeout: LATE_MS },
      )
      .then(() => Date.now() - pressed, () => null);
    check(back !== null && back < 800, `${vp.label}: Save returns to the card before the write answers (${back === null ? "not within 2.5s" : `${back}ms`})`);
    await page.waitForTimeout(LATE_MS + 3500);
    const worst = await page.evaluate(() => Math.max(0, ...(window.__gaps ?? [0])));
    check(worst < GAP_MS, `${vp.label}: Save to the reopened card has no empty frame (worst ${Math.round(worst)}ms)`);
    check((await cardLayers(page)) === 1, `${vp.label}: the card details are back after the save`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-presses-${vp.label}-saved.png` });
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length > 0) {
  console.log(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
