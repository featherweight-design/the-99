// pnpm probe:c1 (walkthrough 2.7, 8.10b), at 390 and 1300. Read-only.
//  - 2.7: Collection > Cards draws one door to the upload flow named "Update collection" (visible text on desktop,
//    the link's accessible name on the phone, where it is an icon beside Add +), inside the viewport, a 44px target
//    on the phone, clear of the Add control, and it opens /collection/replace.
//  - 8.10b: the deck's Export dialog has no Shopping list tab and no Mana Pool link row; the decklist still shows.
// PROBE_BASE=<dev url>; PROBE_SHOTS=<dir> for screenshots. Needs E2E_AUDIT_USER_* and CLERK_SECRET_KEY.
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
const SHOTS_DIR = process.env.PROBE_SHOTS;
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



await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2_500);
    const door = page.locator('a[href="/collection/replace"]:visible', vp.wide ? { hasText: "Update collection" } : {}).first();
    check(await door.count() > 0, `${vp.label}: the head draws a door to /collection/replace`);
    if (await door.count()) {
      const name = vp.wide ? (await door.innerText()).trim() : await door.getAttribute("aria-label");
      check(name === "Update collection", `${vp.label}: the door is named "Update collection" (${name})`);
      const box = await door.boundingBox();
      check(box.x >= 0 && box.x + box.width <= vp.width && box.height >= (vp.wide ? 30 : 44), `${vp.label}: the door sits inside the viewport at a usable size (${JSON.stringify(box)})`);
      const add = page.locator(vp.wide ? '[data-testid="collection-add"]' : '[data-testid="collection-add-phone"]').first();
      if (await add.count()) {
        const ab = await add.boundingBox();
        check(box.x + box.width <= ab.x + 0.5 || ab.x + ab.width <= box.x + 0.5, `${vp.label}: the door does not overlap Add`);
      }
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/c1-collection-${vp.label}.png` });
      await door.scrollIntoViewIfNeeded();
      const b2 = await door.boundingBox();
      await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2);
      check(await page.waitForURL("**/collection/replace", { timeout: 15_000 }).then(() => true, () => false), `${vp.label}: the door opens /collection/replace`);
    }
    // 8.10b
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2_000);
    const href = await page.evaluate(() => document.querySelector('main li article a[href^="/decks/"]')?.getAttribute("href") ?? null);
    if (!href) { console.log("SKIP 8.10b: no deck"); continue; }
    await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2_500);
    if (await page.locator('[data-testid="notices-body"]').first().isVisible().catch(() => false)) await page.keyboard.press("Escape");
    let opener = page.locator('button:visible, [role="menuitem"]:visible', { hasText: /^\s*Export/ }).first();
    if (!(await opener.count())) {
      const more = page.locator('button[aria-label*="More" i]:visible, button[aria-label*="menu" i]:visible').first();
      if (await more.count()) { await more.click({ force: true }).catch(() => {}); await page.waitForTimeout(500); }
      opener = page.locator('button:visible, [role="menuitem"]:visible', { hasText: /Export/ }).first();
    }
    if (!(await opener.count())) { check(false, `${vp.label}: found the Export opener`); continue; }
    await opener.evaluate((el) => el.click());
    const dialog = page.locator('[role="dialog"]:visible', { hasText: "Export deck" }).first();
    check(await dialog.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false), `${vp.label}: Export opens`);
    await page.waitForTimeout(600);
    check((await dialog.locator('[role="tab"]').count()) === 0, `${vp.label}: Export has no tabs`);
    check(!(await dialog.innerText()).includes("Shopping list"), `${vp.label}: Export does not offer a Shopping list`);
    check((await dialog.locator('a[href*="manapool"]').count()) === 0, `${vp.label}: Export has no Mana Pool link`);
    check(await page.locator("pre:visible").first().isVisible().catch(() => false), `${vp.label}: Export still shows the decklist`);
    if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/c1-export-${vp.label}.png` });
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.log(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nPASS");
