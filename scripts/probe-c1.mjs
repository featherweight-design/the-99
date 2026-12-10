// pnpm probe:c1 (walkthrough 2.7, 8.10b), at 390 and 1300. Read-only.
//  - 2.7: Collection > Cards draws one door to the upload flow named "Update collection" (visible text on desktop,
//    the first row of the Cards toolbar's File sheet on the phone, at 360 and 390, update home R2), inside the viewport,
//    a 44px target, and it opens /collection/replace. The Add cards sheet and the phone strip carry no link to it; the strip
//    does not scroll sideways, its five tabs are equal and Add + stays inside the viewport.
//  - 8.10b: the deck's Export dialog has no Shopping list tab and no Mana Pool link row; the decklist still shows.
// PROBE_BASE=<dev url>; PROBE_SHOTS=<dir> for screenshots. Needs E2E_AUDIT_USER_* and CLERK_SECRET_KEY.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const VIEWPORTS = [
  { label: "360", width: 360, height: 780, wide: false },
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
    if (vp.wide) {
      const door = page.locator('a[href="/collection/replace"]:visible', { hasText: /^Update( collection)?$/ }).first();
      check(await door.count() > 0, `${vp.label}: the head draws a door to /collection/replace`);
      if (await door.count()) {
        check((await door.innerText()).trim() === "Update", `${vp.label}: the door is named "Update" (the head drops "collection" for room, collection export R5)`);
        const box = await door.boundingBox();
        check(box.x >= 0 && box.x + box.width <= vp.width && box.height >= 30, `${vp.label}: the door sits inside the viewport at a usable size (${JSON.stringify(box)})`);
        if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/c1-collection-${vp.label}.png` });
        await door.click();
        check(await page.waitForURL("**/collection/replace", { timeout: 15_000 }).then(() => true, () => false), `${vp.label}: the door opens /collection/replace`);
      }
    } else {
      // Update door R1: the strip carries no icon link, Add + sits alone at the trailing edge, and the door is the Cards toolbar's File menu.
      const tabs = page.locator('[data-testid^="collection-tab-"]:visible');
      const strip = tabs.first().locator("xpath=ancestor::nav[1]");
      check((await strip.locator('a[href="/collection/replace"]').count()) === 0, `${vp.label}: the strip draws no link to /collection/replace`);
      const m = await strip.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
      check(m.scroll <= m.client, `${vp.label}: the strip does not scroll sideways (${JSON.stringify(m)})`);
      const widths = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
      check(widths.length === 5 && Math.max(...widths) - Math.min(...widths) <= 2, `${vp.label}: the five tabs are equal (${widths.join(",")})`);
      const add = page.locator('[data-testid="collection-add-phone"]:visible').first();
      const ab = await add.boundingBox();
      check(!!ab && ab.x >= 0 && ab.x + ab.width <= vp.width + 0.5 && ab.height >= 44, `${vp.label}: Add + sits inside the viewport at 44px (${JSON.stringify(ab)})`);
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/c1-collection-${vp.label}.png` });
      // Update home M1: the Add cards sheet no longer carries Update collection once there are cards.
      await add.click();
      await page.waitForTimeout(900); // the sheet slides up; measure it settled
      check((await page.locator('[data-testid="collection-update-phone"], [data-testid="collection-upload-phone"]').count()) === 0, `${vp.label}: the Add cards sheet has no Update collection or upload row`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      // Update home M4: the File chip on the Cards toolbar is the one phone home.
      const file = page.locator('[data-testid="collection-cards-menu"]:visible').first();
      check(await file.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false), `${vp.label}: the Cards toolbar draws the File chip`);
      if (await file.count()) {
        check(/^File\b/.test((await file.innerText()).trim()), `${vp.label}: the chip reads "File"`);
        const fb = await file.boundingBox();
        check(!!fb && fb.height >= 44 && fb.x >= 0 && fb.x + fb.width <= vp.width + 0.5, `${vp.label}: the File chip is 44px and inside the viewport (${JSON.stringify(fb)})`);
        await file.click();
        const row = page.getByRole("link", { name: "Update collection" }).first();
        check(await row.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false), `${vp.label}: File opens a sheet with the Update collection row`);
        await page.waitForTimeout(900);
        if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/c1-file-sheet-${vp.label}.png` });
        await row.click();
        check(await page.waitForURL("**/collection/replace", { timeout: 15_000 }).then(() => true, () => false), `${vp.label}: the row opens /collection/replace`);
      }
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
