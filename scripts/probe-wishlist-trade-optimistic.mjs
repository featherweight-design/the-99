// Trade from a friend's Wishlist tab is optimistic (friend trades addendum, PR 2): the Trade press draws the sheet at the
// press and the read it needs was started when the tab mounted, so a held server reply cannot hold the press back.
//
// Every server action reply is held 2 s from the moment the page has settled (the mount's own read passes). Then:
//  1. Rin's "You have this" sheet: Trade draws the trade sheet, its picker filled, within two animation frames. The sheet
//     mounts at any press; the picker is what the mount's read (`prime`) buys. The press's own re-read runs behind it.
//  2. Vee's call-out (no live trade): its Trade press draws the sheet the same way.
//  3. Refusal: the mount's read is refused, so the press reads for itself:
//     the read is refused, the sheet closes and the existing failure toast shows.
//
//   PROBE_BASE=http://localhost:3627 RIN_PUBLIC_ID=... VEE_PUBLIC_ID=... E2E_AUDIT_USER_EMAIL=...+clerk_test@... \
//     node scripts/probe-wishlist-trade-optimistic.mjs
// Mutation: delete the `prime` effect in friend-wishlist.tsx (useHaveTrade); the picker checks of 1 and 2 fail (it draws
// shapes until the held read lands).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD ?? "";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const RIN = process.env.RIN_PUBLIC_ID, VEE = process.env.VEE_PUBLIC_ID;
if (!RIN || !VEE) throw new Error("Set RIN_PUBLIC_ID and VEE_PUBLIC_ID (the trade sheet fixture's output).");
const HOLD_MS = 2000;
const FAILED = /We couldn.t send that/;

let failed = 0;
const check = (label, ok, saw = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${saw === "" ? "" : `  (${saw})`}`);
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
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

// A server action is a POST carrying a `next-action` header. `mode` decides what happens to the next one: "refuse" holds
// it HOLD_MS and aborts it (the action throws, the press rolls back); "slow" holds it HOLD_MS and lets it through;
// "pass" (the rest of the time) lets every action through at once.
function holdActions(page) {
  const state = { mode: "pass", answered: false };
  page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
    if (state.mode === "pass") return route.continue();
    state.answered = false;
    await new Promise((r) => setTimeout(r, HOLD_MS));
    state.answered = true;
    if (state.mode === "refuse") return route.abort("failed").catch(() => {});
    return route.continue().catch(() => {});
  });
  return state;
}

const frames = (page, n = 2) =>
  page.evaluate(
    (count) =>
      new Promise((resolve) => {
        const step = (left) => (left === 0 ? resolve(performance.now()) : requestAnimationFrame(() => step(left - 1)));
        step(count);
      }),
    n,
  );


async function visit(page, state, path, mode) {
  state.mode = mode;
  state.answered = true;
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("have-callout").waitFor({ timeout: 30_000 });
  // A first visit raises the friend page tour over the page; Esc skips it (its own write passes in the mode of the visit).
  const tour = page.locator("[data-tour]").first();
  if (await tour.waitFor({ state: "visible", timeout: 4000 }).then(() => true, () => false)) {
    await page.keyboard.press("Escape");
    await tour.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
  }
  // The mount's read: let it finish (or be refused) before the press.
  await page.waitForLoadState("networkidle").catch(() => {});
  const until = Date.now() + HOLD_MS + 6000;
  while (!state.answered && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 400));
}

async function pressAndRead(page, state, locator) {
  state.mode = "slow";
  state.answered = false;
  await locator.click();
  await frames(page);
  return {
    sheet: await page.getByTestId("trade-sheet").count(),
    have: await page.getByTestId("have-sheet").count(),
    picker: await page.getByTestId("trade-picker").count(),
  };
}

// The first have in a live trade draws Open the trade; walk the have rows to one that draws Trade and Offer.
async function openUntradedHave(page) {
  const presses = page.getByTestId("have-press");
  const offer = page.getByTestId("have-offer");
  for (let i = 0; i < (await presses.count()); i++) {
    await presses.nth(i).click();
    if (await offer.waitFor({ timeout: 4000 }).then(() => true, () => false)) break;
    await page.keyboard.press("Escape");
    await page.getByTestId("have-sheet").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  }
  await offer.waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  return offer;
}

async function run(viewport, label) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });
  const page = await context.newPage();
  const state = holdActions(page);
  try {
    await signIn(page);

    // 1. Rin: a have's sheet, then Trade.
    await visit(page, state, `/friends/${RIN}/wishlist`, "pass");
    const offer = await openUntradedHave(page);
    let r = await pressAndRead(page, state, page.getByTestId("have-trade").first());
    check(`${label} Rin Trade: the trade sheet is drawn at the press`, r.sheet === 1 && r.have === 0, JSON.stringify(r));
    check(`${label} Rin Trade: the picker is drawn at the press`, r.picker === 1, JSON.stringify(r));
    state.mode = "pass";

    // 2. Vee: the call-out's Trade.
    await visit(page, state, `/friends/${VEE}/wishlist`, "pass");
    r = await pressAndRead(page, state, page.getByTestId("have-callout").getByRole("button", { name: /^Trade$/ }));
    check(`${label} Vee call-out Trade: the trade sheet is drawn at the press`, r.sheet === 1, JSON.stringify(r));
    check(`${label} Vee call-out Trade: the picker is drawn at the press`, r.picker === 1, JSON.stringify(r));
    state.mode = "pass";

    // 3. The mount's read is refused: the press reads for itself, and a refusal closes the sheet with the failure toast.
    await visit(page, state, `/friends/${RIN}/wishlist`, "refuse");
    await openUntradedHave(page);
    const trade = page.getByTestId("have-trade").first();
    state.mode = "refuse";
    state.answered = false;
    await trade.click();
    await frames(page);
    const toast = page.getByText(FAILED);
    const shown = await toast.waitFor({ timeout: HOLD_MS + 8000 }).then(() => true, () => false);
    check(`${label} refused read: the failure toast shows`, shown);
    check(`${label} refused read: the trade sheet closed`, (await page.getByTestId("trade-sheet").count()) === 0);
  } finally {
    await browser.close();
  }
}

await clerkSetup();
await run({ width: 390, height: 844 }, "phone");
await run({ width: 1300, height: 900 }, "desktop");
console.log(failed === 0 ? "ALL PASS" : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
