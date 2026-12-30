// probe:shopping-trade-marks — a live trade marks the spare glyph and opens from the row, at 390 (touch) and 1300 wide
// (handoff `design_handoff_the99_friend_trades/addendum-shopping-marks`, C1 to C7).
//
// WHAT IT PROVES, each press a real tap or click at the control's centre, on All shopping:
//  - the glyph's mark per card: the open offer and the open ask draw the dot, the accepted and the traded trade the tick,
//    the untouched spare draws plain (C1, C2, C5); the key draws `trade/request pending` (C3).
//  - the spares sheet of the offered card: the trade friend's row draws Open the trade › and no Ask, the other friend
//    keeps Ask; pressing it lands on the friend's Spares tab with that trade open and `from=shopping` (C4).
//  - By friend: Open the trade › replaces Ask on the three traded cards only, and pressing the accepted one lands on it (C7).
// READ ONLY: it writes nothing. On main none of this exists (no trade read, no link), so the marks and presses fail there.
//
// FIXTURE: a SCRATCH branch seeded by scripts/seed-shopping-marks-fixture.mts, whose printed values feed this probe:
//   MARKS_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3158 E2E_AUDIT_USER_EMAIL=...+clerk_test@... \
//     PIA_PUBLIC_ID=... TRADE_OPEN=... TRADE_ACCEPTED=... TRADE_TRADED=... \
//     N0_NAME=... N1_NAME=... N2_NAME=... N3_NAME=... N4_NAME=... node scripts/probe-shopping-trade-marks.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const env = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PIA_PUBLIC_ID", "TRADE_OPEN", "TRADE_ACCEPTED", "TRADE_TRADED",
  "N0_NAME", "N1_NAME", "N2_NAME", "N3_NAME", "N4_NAME"]);
const EMAIL = env.E2E_AUDIT_USER_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.MARKS_PROBE_DATABASE_URL ?? process.env.DATABASE_URL;
const NAMED = process.env.MARKS_PROBE_BRANCH;
if (!TARGET || !NAMED) throw new Error("set MARKS_PROBE_BRANCH (the seeded scratch branch) and a database URL");
const [{ branch }] = await neon(TARGET)`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-shopping-trade-marks");

const WIDTHS = [{ width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }];
const T = (id) => `[data-testid="${id}"]`;
const LINK = T("friend-spare-open-trade");
const SHEET = T("spares-sheet");
const PIA = env.PIA_PUBLIC_ID;
/** The five cards and the mark each glyph must carry. */
const CARDS = [[env.N0_NAME, "requested"], [env.N1_NAME, "accepted"], [env.N2_NAME, "accepted"], [env.N3_NAME, "requested"], [env.N4_NAME, "spare"]];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

/** Waits out the page's finite animations (a sheet sliding in), so a press lands where a person's would. */
const calm = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
  .map((a) => a.finished.catch(() => {}))));
async function visit(page, url) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (error) {
    if (!String(error.message).includes("ERR_ABORTED")) throw error;
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
}
/** One real tap or click at the element's centre, once React owns it and it sits mid-viewport (clear of the tab bar). */
async function press(page, touch, locator) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  await locator.evaluate((el) => new Promise((done) => {
    const owned = () => Object.keys(el).some((k) => k.startsWith("__reactProps$"));
    const t0 = Date.now();
    (function poll() { if (owned() || Date.now() - t0 > 20_000) done(); else setTimeout(poll, 50); })();
  }));
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await calm(page);
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box to press");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
/** The card's spare press on the By card list (its name leads the press's label). */
const glyphPress = (page, name) => page.getByRole("button", { name: new RegExp(`^Friends with a spare of ${escape(name)}`) }).first();
/** Waits for the address to reach the friend's Spares tab, then reads it. */
async function landed(page) {
  await page.waitForURL((u) => u.pathname === `/friends/${PIA}/spares`, { timeout: 20_000 }).catch(() => {});
  return new URL(page.url());
}

async function run(page, touch, tag) {
  // By card: every glyph's mark, once the trades read lands (the accepted trade's tick needs it).
  await visit(page, `${BASE}/decks/shopping`);
  await shown(page, T("spare-glyph"), 30_000);
  await page.waitForFunction(() => !!document.querySelector('[data-mark="accepted"]'), null, { timeout: 15_000 }).catch(() => {});
  for (const [name, want] of CARDS) {
    const mark = await glyphPress(page, name).locator("[data-mark]").getAttribute("data-mark", { timeout: 10_000 }).catch(() => "absent");
    report(`${tag} mark on ${name}`, mark === want, `wants ${want}, draws ${mark}`);
  }
  const keyWord = (await page.locator(T("spare-key-requested")).first().textContent({ timeout: 5_000 }).catch(() => ""))?.trim();
  report(`${tag} key dot item`, keyWord === "trade/request\u00a0pending", `reads "${keyWord}"`);

  // The offered card's sheet: Open the trade › on the trade friend's row, Ask on the other's; the press lands on the trade.
  await press(page, touch, glyphPress(page, env.N0_NAME));
  const sheetHasLink = await shown(page, `${SHEET} ${LINK}`);
  const links = sheetHasLink ? await page.locator(`${SHEET} ${LINK}`).count() : 0;
  const asks = await page.locator(SHEET).getByRole("button", { name: /^Ask/ }).count();
  report(`${tag} sheet rows`, links === 1 && asks === 1, `${links} Open the trade, ${asks} Ask`);
  if (sheetHasLink) {
    await press(page, touch, page.locator(`${SHEET} ${LINK}`).first());
    const u = await landed(page);
    report(`${tag} sheet link lands`, u.pathname === `/friends/${PIA}/spares` && u.searchParams.get("trade") === env.TRADE_OPEN && u.searchParams.get("from") === "shopping",
      `${u.pathname}${u.search}`);
  } else report(`${tag} sheet link lands`, false, "no link to press");

  // By friend: the link on the three traded cards only, and the accepted one's press lands on it.
  await visit(page, `${BASE}/decks/shopping?view=friend`);
  await shown(page, LINK, 30_000);
  const trades = await page.locator(LINK).evaluateAll((els) => els.map((e) => new URL(e.href).searchParams.get("trade")));
  const want = [env.TRADE_OPEN, env.TRADE_ACCEPTED, env.TRADE_TRADED].sort();
  report(`${tag} By friend links`, JSON.stringify([...trades].sort()) === JSON.stringify(want), `${trades.length} links`);
  const accepted = page.locator(`${LINK}[href*="trade=${env.TRADE_ACCEPTED}"]`).first();
  if (await accepted.count()) {
    await press(page, touch, accepted);
    const u = await landed(page);
    report(`${tag} By friend link lands`, u.pathname === `/friends/${PIA}/spares` && u.searchParams.get("trade") === env.TRADE_ACCEPTED && u.searchParams.get("from") === "shopping",
      `${u.pathname}${u.search}`);
  } else report(`${tag} By friend link lands`, false, "no link for the accepted trade");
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
      await run(page, size.touch, tag);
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
