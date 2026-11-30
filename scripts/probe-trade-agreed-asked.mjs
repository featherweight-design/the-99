// probe:trade-agreed-asked — the trade picker and the friend Spares tab draw the reader's own asks (friend trades
// addendum-agreed), pressed for real at 390 (touch) and 1300 wide.
//
// WHAT IT PROVES, each press a real tap or click:
//  - on Rin's side of the picker, a spare Rin said Yes to part of draws ✓ Accepted LEFT of the hugging wanted chip, Add
//    still live, and Add's spoken name says the yes (C1, C3, C5);
//  - a spare with the reader's open ask draws ● Asked first, and Add's name says the ask (C6);
//  - the picker's key and the Spares tab's Wanted key each name "you asked" and "accepted" (C9, C10);
//  - on Vee's Spares tab, where Vee wants nothing of the reader's and no trade is live, Trade sits on the you-want row
//    and a press on it opens the trade sheet (C7).
// On main the picker draws no ask chip and the call-out draws no press without a they-want row, so those legs fail there.
//
// FIXTURE: a scratch branch seeded by scripts/seed-trade-sheet-fixture.mts and then
// scripts/seed-trade-agreed-asked-fixture.mts, with RIN_PUBLIC_ID, ACCEPTED_PART, ASKED_OPEN, VEE_PUBLIC_ID and
// VEE_WANTED exported:
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3291 \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-agreed-asked.mjs
// It only reads (the press opens the sheet and sends nothing), so it reruns on the same seed.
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
assertScratchBranch(branch, "probe-trade-agreed-asked");
const ID = Object.fromEntries(["RIN_PUBLIC_ID", "ACCEPTED_PART", "ASKED_OPEN", "VEE_PUBLIC_ID", "VEE_WANTED"].map((k) => {
  if (!process.env[k]) throw new Error(`export ${k} from the seeds' output`);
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

const TILES = '[data-testid="trade-pick-tile"]';
const FIELD = '[data-testid="trade-pick-search"] input';
// A tile draws its name only in its art and its press's spoken name, so it is found by the press.
const named = (name) => `[data-testid="trade-pick-press"][aria-label*=${JSON.stringify(name)}]`;
const tile = (page, name) => page.locator(TILES).filter({ has: page.locator(named(name)) }).first();
const find = async (page, name) => {
  await page.locator(FIELD).fill(name);
  await page.waitForTimeout(400);
  return shown(page, `${TILES}:has(${named(name)})`, 5000);
};
/** The reader's asks load after the tiles, so a key is read once it settles on both words, or after 15s. */
const keyText = async (page, selector) => {
  const key = page.locator(selector).first();
  for (let i = 0; i < 30; i += 1) {
    const text = (await key.textContent().catch(() => "")) ?? "";
    if ((/you asked/.test(text) && /accepted/.test(text)) || i === 29) return text;
    await page.waitForTimeout(500);
  }
};
/** The chips row of a tile, left to right: each chip's test id and its data-ask. */
const chipsOf = (card) => card.locator('[data-testid="trade-pick-chips"] > *').evaluateAll((els) =>
  els.map((el) => `${el.getAttribute("data-testid")}${el.getAttribute("data-ask") ? `:${el.getAttribute("data-ask")}` : ""}`));
const aria = async (card) => (await card.locator('[data-testid="trade-pick-press"]').getAttribute("aria-label").catch(() => null)) ?? "";

async function picker(page, touch, tag) {
  await visit(page, `${BASE}/friends/${ID.RIN_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
  // The Spares tab's own Wanted key, before the sheet covers it.
  const tabKey = await keyText(page, '[data-testid="wanted-key"]');
  report(`${tag}: the Spares tab's Wanted key names you asked and accepted`, /you asked/.test(tabKey) && /accepted/.test(tabKey), `"${tabKey}"`);

  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  report(`${tag}: Propose a trade opens the picker`, await shown(page, PICKER), "picker");
  const key = await keyText(page, '[data-testid="trade-pick-key"]');
  report(`${tag}: the picker's key names you asked and accepted`, /you asked/.test(key) && /accepted/.test(key), `"${key}"`);

  const part = ID.ACCEPTED_PART;
  report(`${tag}: the part-agreed spare is listed`, await find(page, part), part);
  const agreed = tile(page, part);
  const order = await chipsOf(agreed);
  report(`${tag}: Accepted sits left of the wanted chip`, order[0] === "spare-ask:accepted" && /^spare-on-(wishlist|deck)/.test(order[1] ?? ""), order.join(" | "));
  const said = await aria(agreed);
  report(`${tag}: Add stays live and its name says the yes`, /already said yes to your ask for one/.test(said), `"${said}"`);

  const open = ID.ASKED_OPEN;
  report(`${tag}: the asked spare is listed`, await find(page, open), open);
  const asked = tile(page, open);
  const first = (await chipsOf(asked))[0];
  report(`${tag}: it draws Asked first`, first === "spare-ask:requested", String(first));
  const ask = await aria(asked);
  report(`${tag}: Add's name says the ask`, /You already asked .+ for one/.test(ask), `"${ask}"`);
}

async function callout(page, touch, tag) {
  await visit(page, `${BASE}/friends/${ID.VEE_PUBLIC_ID}/spares`);
  await shown(page, '[data-testid="wanted-callout"]', 60_000);
  const box = page.locator('[data-testid="wanted-callout"]');
  const presses = box.getByRole("button", { name: /^Trade/ });
  const count = await presses.count();
  // The press is in the row whose title names the cards the reader wants.
  const row = count === 1 ? await presses.first().evaluate((b) => b.closest("[class*=relative]")?.textContent ?? "") : "";
  report(`${tag}: Vee's call-out has one Trade press, on the you-want row`, count === 1 && /card you want|cards you want/.test(row), `${count} press(es), row "${row.slice(0, 80)}"`);
  if (count !== 1) return;
  await press(page, touch, presses.first());
  report(`${tag}: a press on it opens the trade sheet`, await shown(page, SHEET, 10_000), "sheet");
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
      await picker(page, size.touch, tag);
      await callout(page, size.touch, tag);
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
