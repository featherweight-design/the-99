// pnpm probe:consider-add (walkthrough 8.3b): adding a card from Consider leaves the shelf it came from open, with
// every card still drawn. Main folded a shelf the add brought to its target (and re-sorted it), so the cards the
// reader was looking at vanished a moment after "added".
//
// IT WRITES one card to a deck: run it on a scratch Neon branch from local-dev, with the dev server's DATABASE_URL
// pointed at it. PROBE_BASE=<dev url>; PROBE_SHOTS=<dir> for screenshots. Needs E2E_AUDIT_USER_* and CLERK_SECRET_KEY.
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

async function findDeck(page) {
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2_000);
  return page.evaluate(() => {
    for (const tile of document.querySelectorAll("main li article")) {
      const count = [...tile.querySelectorAll("span")].map((s) => (s.textContent ?? "").trim()).find((t) => /^\d+ \/ \d+$/.test(t));
      if (!count) continue;
      const [built, size] = count.split("/").map((n) => Number(n.trim()));
      if (built < size) return tile.querySelector('a[href^="/decks/"]')?.getAttribute("href") ?? null;
    }
    return null;
  });
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);
    const href = process.env.PROBE_DECK ? `/decks/${process.env.PROBE_DECK}` : await findDeck(page);
    if (!href) throw new Error("no deck with open slots");
    await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
    // A notices sheet that opens on its own would sit over the page and swallow the presses.
    const notices = page.locator('[data-testid="notices-body"]').first();
    if (await notices.waitFor({ state: "visible", timeout: 4_000 }).then(() => true, () => false)) {
      await page.keyboard.press("Escape");
      await notices.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
    }
    const tab = page.locator("#tab-tuning").first();
    await tab.waitFor({ state: "attached", timeout: 20_000 });
    await tab.click();
    await page.locator('button[data-tool-tile="consider"]').first().click();
    await page.waitForSelector('[data-testid="consider-shelf"] [data-testid="suggestion-tile"]', { timeout: 30_000 });
    await page.waitForTimeout(1_200);
    // The first open shelf that is short of its target, with an owned card to add.
    const target = await page.evaluate(() => {
      for (const shelf of document.querySelectorAll('[data-testid="consider-shelf"]')) {
        const key = shelf.getAttribute("data-shelf-key");
        if (key === "synergy" || key === "unowned") continue;
        const open = shelf.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded") === "true";
        const add = shelf.querySelector('button[aria-label^="Add "][aria-label$=" to the deck"]');
        if (open && add) return { key, tiles: shelf.querySelectorAll('[data-testid="suggestion-tile"]').length, label: add.getAttribute("aria-label") };
      }
      return null;
    });
    if (!target) throw new Error(`${vp.label}: no open role shelf with an owned card to add`);
    console.log(`${vp.label}: adding from shelf ${target.key} (${target.tiles} tiles): ${target.label}`);
    await page.evaluate((key) => {
      window.__shelf = { minTiles: 1e9, closedFrames: 0 };
      const look = () => {
        const shelf = document.querySelector(`[data-testid="consider-shelf"][data-shelf-key="${key}"]`);
        const open = shelf?.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded") === "true";
        const n = shelf ? shelf.querySelectorAll('[data-testid="suggestion-tile"]').length : 0;
        window.__shelf.minTiles = Math.min(window.__shelf.minTiles, n);
        if (!open) window.__shelf.closedFrames++;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }, target.key);
    await page.locator(`[data-testid="consider-shelf"][data-shelf-key="${target.key}"] button[aria-label="${target.label}"]`).click();
    await page.waitForTimeout(12_000);
    const seen = await page.evaluate(() => window.__shelf);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/consider-add-${vp.label}.png` });
    const addedName = target.label.replace(/^Add | to the deck$/g, "");
    const stillThere = await page.evaluate(
      ([key, name]) => (document.querySelector(`[data-testid="consider-shelf"][data-shelf-key="${key}"]`)?.textContent ?? "").includes(name),
      [target.key, addedName],
    );
    check(stillThere, `${vp.label}: the added card (${addedName}) is still on its shelf after the refresh`);
    check(seen.closedFrames === 0, `${vp.label}: the shelf stays open after the add (closed frames ${seen.closedFrames})`);
    check(seen.minTiles >= target.tiles, `${vp.label}: no card leaves the shelf (fewest drawn ${seen.minTiles} of ${target.tiles})`);
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");

