// pnpm probe:account-menu-tour (run: tsx scripts/probe-account-menu-tour.mts): the account menu's `Take the tour` starts
// the tour of the page the reader is on (Hugh, 2026-11-30), in a real browser at 1300x900 and 390x844. Per width:
//   0. on `/collection`, the press opens Collection's tour there;
//   1. on `/collection/wishlist` (a sub-route whose tour the Collection layout mounts), the press stays on that route,
//      opens Collection's tour on its first stop with that stop's control drawn and lit in view, and strips `?tour=1`;
//   2. on that page again, closing the tour and pressing the row once more opens the tour again (a same-route restart);
//   3. on a deck page (`PROBE_DECK_ID`, one of the account's decks), the press opens the deck's tour on its first stop;
//   4. on `/settings`, which has no tour of its own, the press lands on Home with Home's tour open.
// Writes nothing itself; each tour's spend stamps its `user_prefs` column only while null. Run it on a scratch branch made
// from local-dev with the account's tours already spent, so a tour that opens can only have come from the press:
//   PROBE_BASE=http://localhost:3142 PROBE_DECK_ID=<deck id> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-account-menu-tour.mts
// Fails with the row pointed back at `TOUR_HREF` (`go(TOUR_HREF)` and `href: TOUR_HREF` in account-menu.tsx): checks
// 0, 1, 2 and 3 land on Home at both widths.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { tourAgainCopy } from "../src/lib/copy/discovery";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DECK_ID: DECK } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DECK_ID"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page: Page): Promise<void> {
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

/** Opens the account menu and presses its tour row, each with one real click at its centre. */
async function pressTourRow(page: Page): Promise<void> {
  await pressAt(page, page.locator("[data-account-trigger]:visible").first());
  const row = page.getByRole("menuitem", { name: tourAgainCopy.menu });
  await row.waitFor({ state: "visible", timeout: 10_000 });
  // The phone sheet slides in: press the row where it comes to rest, not mid-slide.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  await pressAt(page, row);
}

async function pressAt(page: Page, target: ReturnType<Page["locator"]>): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error("nothing to press");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** The open tour's first stop, once a card is drawn, or null when none opens. */
async function openStop(page: Page): Promise<string | null> {
  const card = page.locator("[data-tour-card]");
  try {
    await card.waitFor({ state: "visible", timeout: 20_000 });
  } catch {
    return null;
  }
  return card.getAttribute("data-tour-card");
}

/** Whether the lit control for `target` is drawn and wholly in the viewport. */
async function litInView(page: Page, target: string): Promise<{ ok: boolean; saw: string }> {
  return page.evaluate((target) => {
    const el = [...document.querySelectorAll(`[data-target="${target}"]`)].find((e) => e.getBoundingClientRect().width > 0);
    if (!el) return { ok: false, saw: "no drawn control" };
    const r = el.getBoundingClientRect();
    const ok = r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    return { ok, saw: `${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.width.toFixed(0)}x${r.height.toFixed(0)} in ${innerWidth}x${innerHeight}` };
  }, target);
}

async function settle(page: Page, path: string): Promise<void> {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  check(`${path} opens no tour before the press`, (await page.locator("[data-tour-card]").count()) === 0);
}

async function closeTour(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.locator("[data-tour-card]").waitFor({ state: "detached", timeout: 10_000 });
}

async function run(width: number, height: number, label: string): Promise<void> {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", hasTouch: width < 768 });
  // The Next dev-tools badge (bottom-left, `nextjs-portal`) sits on the desktop rail's account trigger and takes the press.
  await context.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    }),
  );
  const page = await context.newPage();
  try {
    await signIn(page);

    // 0. The route Hugh pressed it on.
    await settle(page, "/collection");
    await pressTourRow(page);
    const root = await openStop(page);
    check(`${label}: /collection opens Collection's tour on its first stop`, root === "cards" && new URL(page.url()).pathname === "/collection", `stop=${root} at ${new URL(page.url()).pathname}`);
    if (root !== null) await closeTour(page);

    // 1. A layout-mounted tour, pressed from its sub-route.
    await settle(page, "/collection/wishlist");
    await pressTourRow(page);
    const first = await openStop(page);
    check(`${label}: /collection/wishlist opens Collection's tour on its first stop`, first === "cards", `stop=${first} at ${new URL(page.url()).pathname}`);
    check(`${label}: the press stays on /collection/wishlist`, new URL(page.url()).pathname === "/collection/wishlist", page.url().replace(BASE, ""));
    const lit = await litInView(page, "tour:collection-cards");
    check(`${label}: the first stop's control is drawn and in view`, lit.ok, lit.saw);
    await page.waitForFunction(() => !new URLSearchParams(location.search).has("tour"), null, { timeout: 5_000 }).catch(() => {});
    check(`${label}: the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));

    // 2. The same route, pressed again: the tour restarts.
    if (first !== null) await closeTour(page);
    await pressTourRow(page);
    const again = await openStop(page);
    check(`${label}: a second press on the same route opens the tour again`, again === "cards" && new URL(page.url()).pathname === "/collection/wishlist", `stop=${again} at ${new URL(page.url()).pathname}`);
    if (again !== null) await closeTour(page);

    // 3. A page-mounted tour.
    await settle(page, `/decks/${DECK}`);
    await pressTourRow(page);
    const deck = await openStop(page);
    check(`${label}: a deck page opens the deck's tour on its first stop`, deck === "next" && new URL(page.url()).pathname === `/decks/${DECK}`, `stop=${deck} at ${new URL(page.url()).pathname}`);
    if (deck !== null) await closeTour(page);

    // 4. A page with no tour of its own.
    await settle(page, "/settings");
    await pressTourRow(page);
    await page.waitForURL((url) => url.pathname === "/", { timeout: 20_000 }).catch(() => {});
    const home = await openStop(page);
    check(`${label}: /settings lands on Home with Home's tour open`, new URL(page.url()).pathname === "/" && home !== null, `stop=${home} at ${new URL(page.url()).pathname}`);
  } catch (error) {
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/account-menu-tour-${label}.png` }).catch(() => {});
    check(`${label}: the run completes`, false, String(error).split("\n")[0]);
  } finally {
    await browser.close();
  }
}

await clerkSetup();
await run(1300, 900, "1300");
await run(390, 844, "390");
console.log(failed === 0 ? "ALL PASS" : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
