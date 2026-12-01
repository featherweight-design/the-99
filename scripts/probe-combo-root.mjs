// A combo opened from the Collection is the ROOT: only the combo sheet, with no card under it and no back pill, and every
// card in it opens its own details over it, two layers at most, its pill reading `← Back to combo`.
//
// Run by hand against a dev server: `PROBE_BASE=http://localhost:3399 E2E_AUDIT_USER_EMAIL=<+clerk_test account> node scripts/probe-combo-root.mjs`.
// At 390 and 1300 it selects the first pair on the Collection's combos view, counts the layers, presses EACH card in the
// combo, counts the layers again and reads the pill. Writes nothing. It fails on main, where the combo opens over a card.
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
const pillOf = (page) => page.locator('[data-testid^="card-modal-back"]:visible').first();

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/collection?combos=both`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-combo-pair]", { timeout: 30_000 });
    const select = vp.wide ? page.getByRole("button", { name: "How it works" }).first() : page.locator("[data-combo-pair]").first();
    await select.click();
    await page.waitForSelector("[data-card-combo]", { timeout: 20_000 });
    await page.waitForTimeout(800);
    check((await comboLayers(page)) === 1 && (await cardLayers(page)) === 0, `${vp.label}: selecting a combo opens only the combo sheet (combo ${await comboLayers(page)}, card ${await cardLayers(page)})`);
    check((await pillOf(page).count()) === 0, `${vp.label}: the root combo has no back pill`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-root-${vp.label}.png` });
    const plates = await page.locator("[data-card-combo] [data-testid=receipt-tile]").count();
    check(plates >= 2, `${vp.label}: the combo draws its cards as presses (${plates})`);
    for (let i = 0; i < plates; i++) {
      await page.locator("[data-card-combo] [data-testid=receipt-tile]").nth(i).click();
      await page.waitForSelector('[aria-labelledby="card-modal-title"]', { timeout: 20_000 });
      await page.waitForTimeout(900);
      check((await cardLayers(page)) === 1 && (await comboLayers(page)) === 1, `${vp.label}: card ${i + 1} opens its details over the combo, two layers`);
      if (process.env.PROBE_SHOTS && i === 0) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-root-${vp.label}-card.png` });
      const pill = pillOf(page);
      const text = ((await pill.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
      check(/^←\s?Back to combo$/.test(text), `${vp.label}: card ${i + 1}'s pill reads "← Back to combo" (read "${text}")`);
      await pill.click();
      await page.waitForTimeout(900);
      check((await cardLayers(page)) === 0 && (await comboLayers(page)) === 1, `${vp.label}: the pill returns to the combo`);
    }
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
