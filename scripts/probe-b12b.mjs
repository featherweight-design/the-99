// pnpm probe:b12b (walkthrough 12.12, 8.12a, 7.5b), at 390 and 1300:
//  - 12.12: a button that is waiting (`aria-busy`) draws the busy edge along its bottom. Pressed on a token's "I have one"
//    with the server action held open.
//  - 8.12a: "I have one" shows a receipt with Undo, and Undo unmarks the token.
//  - 7.5b: the Mana Balance "Trade 1 X for it" label sits centered in its button (opportunistic: needs a deck whose
//    Mana Balance offers a trade; a run without one reports a SKIP).
//
// IT WRITES (marks one token, then undoes it): run it on a scratch Neon branch from local-dev, with the dev server's
// DATABASE_URL pointed at it. PROBE_BASE=<dev url>; PROBE_SHOTS=<dir> for screenshots. Needs E2E_AUDIT_USER_* and
// CLERK_SECRET_KEY.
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


const SHOTS_DIR = process.env.PROBE_SHOTS;
async function decksList(page) {
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2_000);
  return page.evaluate(() =>
    [...document.querySelectorAll('main li article a[href^="/decks/"]')].map((a) => a.getAttribute("href")).filter((h, i, all) => h && all.indexOf(h) === i),
  );
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await signIn(page);
    const hrefs = (await decksList(page)).slice(0, 8);
    let tokenDone = false;
    let tradeDone = false;
    for (const href of hrefs) {
      await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      const notices = page.locator('[data-testid="notices-body"]').first();
      if (await notices.waitFor({ state: "visible", timeout: 3_000 }).then(() => true, () => false)) await page.keyboard.press("Escape");
      await page.waitForTimeout(2_500);
      if (!tokenDone) {
        const mark = page.locator('button[aria-label^="Mark the "][aria-label$=" token as in your collection"]:visible').first();
        if (!(await mark.count())) {
          // A run on main leaves a token marked (it has no Undo): put one back so this run has an unmarked token.
          const unmark = page.locator('button[aria-label^="Unmark the "]:visible').first();
          if (await unmark.count()) {
            await unmark.scrollIntoViewIfNeeded();
            await unmark.evaluate((el) => el.click());
            await page.waitForTimeout(3_000);
          }
        }
        if (await mark.count()) {
          tokenDone = true;
          const pressedLabel = await mark.getAttribute("aria-label");
          const pressedName = pressedLabel.replace(/^Mark the | token as in your collection$/g, "");
          await mark.scrollIntoViewIfNeeded();
          await page.waitForTimeout(400);
          const box = await mark.boundingBox();
          // 12.12: a held write shows the busy edge on the button while it waits.
          let release;
          const gate = new Promise((r) => (release = r));
          await page.route("**/*", async (route) => {
            const req = route.request();
            if (req.method() === "POST" && req.headers()["next-action"]) await gate;
            await route.continue().catch(() => {});
          });
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(700);
          const edge = await mark.evaluate((el) => {
            const cs = getComputedStyle(el);
            return { busy: el.getAttribute("aria-busy"), bg: cs.backgroundImage !== "none", anim: cs.animationName };
          });
          check(edge.busy === "true" && edge.bg && edge.anim.includes("busy-edge"), `${vp.label}: a held token press draws the busy edge (${JSON.stringify(edge)})`);
          if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/b12b-busy-${vp.label}.png` });
          release();
          // 8.12a: the receipt with Undo appears; Undo unmarks.
          const undo = page.locator('[role="status"]', { hasText: `${pressedName} token marked as yours.` }).locator('button:has-text("Undo")').first();
          check(await undo.waitFor({ state: "visible", timeout: 15_000 }).then(() => true, () => false), `${vp.label}: Undo receipt shows after "I have one"`);
          if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/b12b-held-undo-${vp.label}.png` });
          const ub = await undo.boundingBox();
          await page.mouse.click(ub.x + ub.width / 2, ub.y + ub.height / 2);
          const back = page.locator(`button[aria-label="${pressedLabel}"]:visible`).first();
          check(await back.waitFor({ state: "visible", timeout: 20_000 }).then(() => true, () => false), `${vp.label}: Undo puts ${pressedName} back to unmarked`);
        }
      }
      if (!tradeDone) {
        const tile = page.locator("button[data-tool-tile='mana']").first();
        if (await tile.count()) {
          await page.locator("#tab-tuning").first().click().catch(() => {});
          await page.waitForTimeout(500);
          await tile.click().catch(() => {});
          await page.waitForTimeout(4_000);
          const trade = page.locator("button", { hasText: /^Trade 1 .* for it$/ }).first();
          if (await trade.count()) {
            tradeDone = true;
            const m = await trade.evaluate((el) => {
              const r = el.getBoundingClientRect();
              const span = el.querySelector("span").getBoundingClientRect();
              return { left: span.left - r.left, right: r.right - span.right, w: r.width, lw: span.width };
            });
            check(Math.abs(m.left - m.right) <= 2, `${vp.label}: the Trade label is centered in its button (${JSON.stringify(m)})`);
            if (SHOTS_DIR) await trade.screenshot({ path: `${SHOTS_DIR}/b12b-trade-${vp.label}.png` });
          }
        }
      }
      if (tokenDone && tradeDone) break;
    }
    if (!tokenDone) console.log(`SKIP ${vp.label}: no deck with an unmarked token`);
    if (!tradeDone) console.log(`SKIP ${vp.label}: no Trade button reachable`);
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
