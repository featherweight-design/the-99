// pnpm probe:home-hero-title (run: tsx scripts/probe-home-hero-title.mts): on the phone, the Home search panel's title
// "What do you want to do?" sits level with the middle of the card fan beside it (Hugh 11-28), in a real browser
// against a real database. Signed in as the audit account, with three recent cards seeded into this browser's storage so
// the fan draws:
//   1. at 390, the title's vertical center is within 1px of the fan's;
//   2. at 1300, the head row keeps its top alignment (the fan is absolute there; the ruling is phone only).
// Fails at 390 with the fix reverted (`items-start` on the head row), where the title sits at the fan's top.
// Read-only: it writes this browser's own localStorage and nothing else. PROBE_SHOTS=<dir> also saves the panel at
// each width, for the contact sheet's before/after cells.
//   PROBE_BASE=http://localhost:3211 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-home-hero-title.mts
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;

// Three catalog cards with art: the fan draws one card per recent entry that has an image, up to three.
const RECENT = [
  { oracleId: "cc187110-1148-4090-bbb8-e205694a39f5", name: "Counterspell", imageUri: "https://cards.scryfall.io/normal/front/4/f/4f616706-ec97-4923-bb1e-11a69fbaa1f8.jpg", flavorName: null },
  { oracleId: "4457ed35-7c10-48c8-9776-456485fdf070", name: "Lightning Bolt", imageUri: "https://cards.scryfall.io/normal/front/7/6/7673784e-db4b-43a1-8d55-1bb9fc1e284f.jpg", flavorName: null },
  { oracleId: "6ad8011d-3471-4369-9d68-b264cc027487", name: "Sol Ring", imageUri: "https://cards.scryfall.io/normal/front/8/e/8ee443cc-e17a-493b-9c93-1f9e141a30e4.jpg", flavorName: null },
];

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as any).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = (window as any).Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await (window as any).Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const box = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`${selector}: no box`);
  return b;
};

async function main() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const [label, width, height] of [["390", 390, 844], ["1300", 1300, 900]] as const) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      await signIn(page);
      // The fan reads the signed-in reader's own recent-cards key (`recentKey` in src/lib/card-search/recent.ts).
      await page.waitForFunction(() => !!(window as any).Clerk?.user?.id, null, { timeout: 15_000 });
      await page.evaluate((recent) => {
        window.localStorage.setItem(`card-search:recent:${(window as any).Clerk.user.id}`, JSON.stringify(recent));
      }, RECENT);
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      await page.locator("[data-home-fan]").first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(800);

      const title = await box(page, "#home-search-title");
      const fan = await box(page, "[data-home-fan]");
      const head = await box(page, "[data-home-search-head]");
      if (label === "390") {
        const delta = Math.abs(title.y + title.height / 2 - (fan.y + fan.height / 2));
        check("390: the title's vertical center meets the fan's", delta <= 1, `off by ${delta.toFixed(1)}px`);
      } else {
        const { align, padTop } = await page
          .locator("[data-home-search-head]")
          .first()
          .evaluate((el) => ({ align: getComputedStyle(el).alignItems, padTop: parseFloat(getComputedStyle(el).paddingTop) }));
        check("1300: the head row keeps its top alignment", align === "flex-start" || align === "start", align);
        check("1300: the title sits at the row's top padding", Math.abs(title.y - head.y - padTop) <= 1, `${(title.y - head.y).toFixed(1)}px below the row's top, padding ${padTop}px`);
      }
      if (SHOTS) await page.locator("[data-home-search-panel]").first().screenshot({ path: `${SHOTS}/home-panel-${label}.png` });
      await context.close();
    }
  } finally {
    await browser.close();
  }
  if (failed) {
    console.log(`${failed} check(s) failed`);
    process.exit(1);
  }
  console.log("all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
