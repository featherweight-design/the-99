// probe:trade-picker-sticky — the trade picker's sticky switch and search field cover the card grid as it scrolls
// under them (Hugh's bug, 2026-11-30: the tiles' price plates drew on top of the search field). Pressed for real at
// 390 (touch) and 1300 wide, on both sides of the picker.
//
// WHAT IT PROVES, per side: the sheet is scrolled until a priced tile's price plate sits under the search field, and
// the top element at the plate's centre is the search input, not the plate. The plate is `pointer-events: none`, which
// hit-testing skips, so the probe turns pointer events on for that one plate before it asks; pointer events change
// what a point hits, never the paint order, so the answer is the paint order. The same is asked of the tabs.
// Mutation that fails it: drop `isolate` from TILE_BOX in trade-sheet.tsx; the plate's z-10 climbs over the stack's z-[5].
//
// FIXTURE: a scratch branch made from local-dev and seeded by scripts/seed-trade-sheet-fixture.mts. Read-only.
//   TRADES_PROBE_DATABASE_URL=postgres://... TRADES_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3341 RIN_PUBLIC_ID=... \
//     E2E_AUDIT_USER_EMAIL=...+clerk_test@... node scripts/probe-trade-picker-sticky.mjs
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
assertScratchBranch(branch, "probe-trade-picker-sticky");
const { RIN_PUBLIC_ID: RIN } = requireEnv(["RIN_PUBLIC_ID"]);


const WIDTHS = [{ label: "phone", width: 390, height: 844, touch: true }, { label: "desktop", width: 1300, height: 900, touch: false }];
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

/**
 * Scrolls the sheet so a priced tile's plate sits under `target` (the search input or the tabs), then asks what
 * paints on top at the plate's centre. Picks a plate whose centre falls inside the target horizontally.
 */
async function under(page, target) {
  return page.evaluate((target) => {
    const picker = document.querySelector('[data-testid="trade-picker"]');
    const stack = picker.querySelector('[data-testid="trade-pick-stack"]');
    const field = target === "search" ? stack.querySelector('[data-testid="trade-pick-search"] input') : stack.querySelector('[data-testid="trade-pick-them"]');
    let scroller = stack.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return { error: "no scroll container" };
    const f = field.getBoundingClientRect();
    // Where the field sits once the stack is stuck: the stack's distance from its sticky top is scrolled away first.
    const top = f.top - (stack.getBoundingClientRect().top - scroller.getBoundingClientRect().top);
    const plates = [...picker.querySelectorAll('[data-testid="trade-pick-price"]')];
    // A plate below the field, centred inside the field's width, that the sheet can scroll up to the field's centre.
    const room = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    const plate = plates.find((p) => {
      const r = p.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const need = r.top + r.height / 2 - (f.top + f.height / 2);
      return x > f.left + 2 && x < f.right - 2 && r.top > f.bottom + 40 && need <= room - (f.top - top);
    });
    if (!plate) return { short: `${plates.length} plates, none can scroll up to the ${target} (${Math.round(room)}px of scroll left)` };
    const before = scroller.scrollTop;
    // The field rises with the sheet until the stack sticks, so re-measure and close the gap a few times.
    for (let i = 0; i < 6; i += 1) {
      const a = plate.getBoundingClientRect(), b = field.getBoundingClientRect();
      const gap = (a.top + a.height / 2) - (b.top + b.height / 2);
      if (Math.abs(gap) < 1) break;
      scroller.scrollTop += gap;
    }
    const r = plate.getBoundingClientRect();
    const g = field.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    plate.style.pointerEvents = "auto";
    const hit = document.elementFromPoint(x, y);
    plate.style.pointerEvents = "";
    const inside = y > g.top && y < g.bottom;
    const name = (el) => el ? `${el.tagName.toLowerCase()}${el.dataset.testid ? `[${el.dataset.testid}]` : ""}` : "nothing";
    return {
      scrolled: Math.round(scroller.scrollTop - before),
      inside,
      onTarget: !!hit && (hit === field || field.contains(hit) || (target === "tabs" && !!hit.closest('[data-testid="trade-pick-stack"]'))),
      onPlate: !!hit && (hit === plate || plate.contains(hit)),
      hit: name(hit),
      plate: plate.textContent,
      y: Math.round(y),
      field: `${Math.round(g.top)}-${Math.round(g.bottom)}`,
    };
  }, target);
}

async function run(page, touch, tag) {
  let measured = 0;
  await visit(page, `${BASE}/friends/${RIN}/spares`);
  await shown(page, '[data-testid="spare-tile-press"]', 60_000);
  await press(page, touch, page.locator('[data-testid="trades-propose"]'));
  report(`${tag}: the picker is up`, await shown(page, PICKER, 30_000), "picker");
  for (const side of ["them", "you"]) {
    await press(page, touch, page.locator(`[data-testid="trade-pick-${side}"]`));
    await page.locator(`${PICKER} [data-testid="trade-pick-price"]`).first().waitFor({ state: "attached", timeout: 20_000 });
    await calm(page);
    for (const target of ["search", "tabs"]) {
      const m = await under(page, target);
      if (m.error) { report(`${tag} ${side}: a price plate scrolls under the ${target}`, false, m.error); continue; }
      // A side too short to scroll a plate under the stack cannot show the overlap; the other side must.
      if (m.short) { console.log(`  skip  ${tag} ${side}: ${m.short}`); continue; }
      measured += 1;
      report(`${tag} ${side}: a price plate scrolls under the ${target}`, m.inside, `plate centre y ${m.y}, ${target} ${m.field}, scrolled ${m.scrolled}px`);
      report(`${tag} ${side}: the ${target} paints over the plate`, m.onTarget && !m.onPlate, `top element ${m.hit} over plate ${m.plate}`);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/sticky-${tag.slice(1)}-${side}-${target}.png` });
    }
  }
  report(`${tag}: both the search and the tabs were measured over a plate`, measured >= 2, `${measured} measured`);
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
