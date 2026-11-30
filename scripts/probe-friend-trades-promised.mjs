// probe:friend-trades-promised — the trade picker draws a card a Yes already promised as promised, never hides it
// (friend trades addendum-promised), pressed for real at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click:
//  - Rin's spare another friend's Yes holds stays in the list, draws Promised in Add's place with its art at 50%, and a
//    press on it adds nothing (C1, C5).
//  - Rin's spare Rin said Yes to the reader for reads Accepted (C5).
//  - the reader's spare the reader said Yes to Tam for draws Promised and a lock chip naming Tam (C1, C2); the chip opens
//    the Promised to popover inside the sheet, its row reads "Your yes · <day>" (C4), and Open › closes the sheet and
//    lands on /friends/requests with the Of you tab selected.
//  - nothing is wider than the page with the popover open.
// On main the promised cards are offered with Add like any other, so every Promised leg fails there.
//
// FIXTURE: the scratch branch of probe:friend-trades-sheet, seeded by scripts/seed-trade-sheet-fixture.mts and then
// scripts/seed-trade-promised-fixture.mts, with RIN_PUBLIC_ID and the PROMISED_YOURS, AGREED_THEIRS and PROMISED_THEIRS
// lines exported:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3282 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-friend-trades-promised.mjs
// It only reads, so it reruns on the same seed.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.TRADES_PROBE_DATABASE_URL;
const NAMED = process.env.TRADES_PROBE_BRANCH;
if (!TARGET || !NAMED) throw new Error("set TRADES_PROBE_DATABASE_URL and TRADES_PROBE_BRANCH (the seeded scratch branch)");
const [{ branch }] = await neon(TARGET)`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-friend-trades-promised");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "PROMISED_YOURS", "AGREED_THEIRS", "PROMISED_THEIRS"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seed's output`);
  return [k, process.env[k]];
}));

const WIDTHS = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
const SHEET = '[data-testid="trade-sheet"]';
const PICKER = '[data-testid="trade-picker"]';
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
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

/** Waits out the page's finite animations (a sheet sliding in), so a press lands where a person's would; spinners are skipped. */
const calm = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
  .map((a) => a.finished.catch(() => {}))));
/** A navigation the app's own address write cut short (net::ERR_ABORTED) is tried once more. */
async function visit(page, url) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (error) {
    if (!String(error.message).includes("ERR_ABORTED")) throw error;
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
}
/** One real tap or click at the element's centre, after it is visible (never `locator.click`, which waits out movement). */
async function press(page, touch, locator) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  await locator.scrollIntoViewIfNeeded();
  await calm(page);
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box to press");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
const gone = (page, selector, timeout = 10_000) => page.locator(selector).first().waitFor({ state: "hidden", timeout }).then(() => true, () => false);

const TILES = '[data-testid="trade-pick-tile"]';
const FIELD = '[data-testid="trade-pick-search"] input';
const tile = (page, name) => page.locator(TILES).filter({ hasText: name }).first();
const find = async (page, name) => {
  await page.locator(FIELD).fill(name);
  await page.waitForTimeout(400);
  return shown(page, `${TILES}:has-text(${JSON.stringify(name)})`, 5000);
};

async function promised(page, touch, tag) {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  report(`${tag}: Propose a trade opens the picker`, await shown(page, PICKER), "picker");

  // Their side: Promised, naming no one, and inert.
  const held = ID.PROMISED_THEIRS;
  report(`${tag}: their spare another friend's Yes holds is still listed`, await find(page, held), held);
  const card = tile(page, held);
  const label = card.locator('[data-testid="trade-pick-promised"]');
  const text = (await label.textContent().catch(() => "")) ?? "";
  report(`${tag}: it draws Promised in Add's place`, /Promised/.test(text) && (await card.locator('[data-testid="trade-pick-press"]').count()) === 0, `"${text}"`);
  // The art fades in on load, so the reading waits for it to stop moving.
  let fade = "no art";
  for (let i = 0; i < 20; i += 1) {
    const now = await card.locator("img").first().evaluate((el) => getComputedStyle(el).opacity).catch(() => "no art");
    if (now === fade) break;
    fade = now;
    await page.waitForTimeout(150);
  }
  report(`${tag}: its art is at 50%`, Math.abs(Number(fade) - 0.5) < 0.01, `opacity ${fade}`);
  await press(page, touch, label);
  await page.waitForTimeout(300);
  const picked = await page.locator('[data-testid="trade-pick-press"][aria-pressed="true"]').count();
  report(`${tag}: a press on it adds nothing to the trade`, picked === 0, `${picked} picked`);

  const agreed = ID.AGREED_THEIRS;
  await find(page, agreed);
  const said = (await tile(page, agreed).locator('[data-testid="trade-pick-promised"]').textContent().catch(() => "")) ?? "";
  report(`${tag}: their spare they said Yes to you for reads Accepted`, /Accepted/.test(said), `"${said}"`);

  // Your side: Promised, the lock chip naming Tam, its popover inside the sheet, Open › to Of you.
  await page.locator(FIELD).fill("");
  await press(page, touch, page.locator('[data-testid="trade-pick-you"]'));
  const mine = ID.PROMISED_YOURS;
  report(`${tag}: your spare promised to Tam is still listed`, await find(page, mine), mine);
  const yours = tile(page, mine);
  const lock = (await yours.locator('[data-testid="trade-pick-promised"]').textContent().catch(() => "")) ?? "";
  report(`${tag}: your spare draws Promised`, /Promised/.test(lock) && (await yours.locator('[data-testid="trade-pick-press"]').count()) === 0, `"${lock}"`);
  const chip = yours.locator('[data-testid="trade-chip-offered"]');
  const who = (await chip.textContent().catch(() => "")) ?? "";
  report(`${tag}: its lock chip names Tam`, /Tam/.test(who), `"${who}"`);
  // The dev server's own badge sits at the bottom left, over this chip at 390; production draws none.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await press(page, touch, chip);
  const pop = page.locator('[data-testid="trade-offered-pop"]');
  const open = await shown(page, '[data-testid="trade-offered-pop"]', 5000);
  await calm(page);
  const fit = open ? await page.evaluate(() => {
    const p = document.querySelector('[data-testid="trade-offered-pop"]').getBoundingClientRect();
    const s = document.querySelector('[data-testid="trade-sheet"]').getBoundingClientRect();
    return { l: Math.round(p.left - s.left), r: Math.round(s.right - p.right) };
  }) : null;
  report(`${tag}: the chip opens the Promised to popover inside the sheet`, !!fit && fit.l >= 0 && fit.r >= 0, fit ? `${fit.l}px from the left edge, ${fit.r}px from the right` : "no popover");
  const row = (await pop.locator('[data-testid="trade-promised-row"]').first().textContent().catch(() => "")) ?? "";
  report(`${tag}: its row reads Your yes and the day`, /Your yes · [A-Z][a-z]{2} \d{1,2}/.test(row), `"${row}"`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report(`${tag}: nothing wider than the page with the popover open`, wide <= 0, `overflow ${wide}px`);
  await press(page, touch, pop.locator('[data-testid="trade-promised-row"]').first().getByRole("link"));
  await page.waitForURL((u) => u.pathname === "/friends/requests", { timeout: 30_000 }).catch(() => {});
  const tabOn = await page.locator('#rh-tab-ofYou[aria-selected="true"]').waitFor({ state: "visible", timeout: 30_000 }).then(() => true, () => false);
  const url = new URL(page.url());
  report(`${tag}: Open › lands on the Of you tab of /friends/requests`, url.pathname === "/friends/requests" && url.searchParams.get("tab") === "ofYou" && tabOn, `${url.pathname}${url.search}, Of you selected ${tabOn}`);
  report(`${tag}: and the sheet is closed`, await gone(page, SHEET, 5000), "sheet");
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const size of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
    const page = await context.newPage();
    const tag = `@${size.width}`;
    try {
      await signIn(page);
      await promised(page, size.touch, tag);
    } catch (error) {
      console.error(`${tag}:`, error.message);
      failures += 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
