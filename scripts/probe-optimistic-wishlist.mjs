// Optimistic wishlist presses (optimistic-press queue, PR 1): a light press shows its success state at the press and the
// request runs behind it, with no dimming or loading state; a refusal rolls back under the existing failure toast.
//
// Every server action reply is held for 2 s. For each press the probe asserts the new state is drawn within two animation
// frames of the press while the reply is still held, then (for a refusal) that the held request fails, the old state
// comes back and the failure toast shows. Only the Add that must reach card details writes: its reply is held 2 s and then
// let through, and the line is removed in a finally.
//
// Presses: the search's first Add (stepper at the press), card details' stepper +, Remove, the printings panel foot's
// printing pick, and the Cart offer's Add them (the strip leaves at the press; it SKIPs, loudly, when the account has no
// offer to press).
//
//   PROBE_BASE=http://localhost:3410 PROBE_CARD="Counterspell" node scripts/probe-optimistic-wishlist.mjs
// Mutation: restore `setBusy`-style waiting in card-wishlist.tsx `write` (set want after the answer) or `await` before the
// `setPending` in wishlist-search.tsx `add`; the at-press checks fail.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, E2E_AUDIT_USER_PASSWORD: PASSWORD } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "E2E_AUDIT_USER_PASSWORD",
  "CLERK_SECRET_KEY",
]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const CARD = process.env.PROBE_CARD;
if (!CARD) throw new Error("Set PROBE_CARD to a card with two or more printings that the account does not want.");
const HOLD_MS = 2000;
const FAILED_ADD = /We couldn.t add that to your wishlist/;
const FAILED_SET = /We couldn.t change that/;
const FAILED_OFFER = /Couldn.t add them/;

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
  const state = { mode: "pass", answered: false, seen: 0 };
  page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
    if (state.mode === "pass") return route.continue();
    state.seen++;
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

// Presses, then reads the page two frames later. `held` is true when the reply had not come yet at that read.
async function press(page, state, locator, mode, read) {
  state.mode = mode;
  state.answered = false;
  const seenBefore = state.seen;
  await locator.click();
  await frames(page);
  const drawn = await read();
  return { drawn, held: !state.answered, sent: state.seen > seenBefore || !state.answered };
}

async function waitAnswered(state, label) {
  const until = Date.now() + HOLD_MS + 8000;
  while (!state.answered && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  if (!state.answered) check(`${label}: the held reply was released`, false);
  state.mode = "pass";
}

async function run(viewport, label) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });
  const page = await context.newPage();
  const state = holdActions(page);
  let added = false;
  try {
    await signIn(page);
    await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "domcontentloaded" });
    const search = page.getByPlaceholder(/Add a card to your wishlist/).first();
    await search.waitFor({ timeout: 30_000 });
    await page.waitForLoadState("networkidle").catch(() => {});

    // 1. The search's first Add: the stepper shows at the press. First a refusal, then a slow success.
    await search.click();
    await search.pressSequentially(CARD, { delay: 40 });
    const results = page.getByTestId("wishlist-results");
    const addBtn = () => results.getByRole("button", { name: /^Add( to wishlist)?$/ }).first();
    await addBtn().waitFor({ timeout: 20_000 });
    let r = await press(page, state, addBtn(), "refuse", async () => ({
      stepper: await results.getByTestId("want-stepper").count(),
      dim: await results.locator("[aria-busy='true']").count(),
    }));
    check(`${label} search Add: the stepper is drawn at the press`, r.drawn.stepper === 1, JSON.stringify(r.drawn));
    check(`${label} search Add: nothing dims or reports busy`, r.drawn.dim === 0, JSON.stringify(r.drawn));
    check(`${label} search Add: drawn while the reply is still held`, r.held);
    await waitAnswered(state, `${label} search Add`);
    await page.getByRole("alert").filter({ hasText: FAILED_ADD }).first().waitFor({ timeout: 8000 }).catch(() => {});
    check(`${label} search Add: a refusal shows the failure toast`, (await page.getByRole("alert").filter({ hasText: FAILED_ADD }).count()) > 0);
    await addBtn().waitFor({ timeout: 5000 }).catch(() => {});
    check(`${label} search Add: a refusal takes the stepper away`, (await results.getByTestId("want-stepper").count()) === 0 && (await addBtn().count()) === 1);

    added = true;
    r = await press(page, state, addBtn(), "slow", async () => ({ stepper: await results.getByTestId("want-stepper").count() }));
    check(`${label} search Add (slow reply): the stepper is drawn at the press`, r.drawn.stepper === 1 && r.held, JSON.stringify(r));
    await waitAnswered(state, `${label} search Add (slow)`);

    // 2. Card details: the stepper, Remove and the printing pick, each with a refusal.
    const tile = page.getByTestId("wishlist-tile").filter({ hasText: CARD }).first();
    await tile.waitFor({ timeout: 20_000 });
    await tile.locator("button, a").first().click();
    const dialog = page.getByRole("dialog").first();
    await dialog.waitFor({ timeout: 20_000 });
    if (viewport.width < 600) await dialog.getByRole("button", { name: /All details/ }).first().click();
    const section = dialog.locator("[data-testid=card-wishlist]:visible").first();
    await section.waitFor({ timeout: 10_000 }).catch(async (e) => {
      if (process.env.PROBE_SHOT) await page.screenshot({ path: process.env.PROBE_SHOT });
      throw e;
    });
    const count = async () => Number(((await section.getByRole("status").first().textContent()) ?? "").trim());
    const before = await count();
    const more = section.getByRole("button", { name: /Want one more/ });
    r = await press(page, state, more, "refuse", async () => ({
      count: await count(),
      dim: await section.locator("[aria-busy='true'], .opacity-60, .cursor-progress").count(),
    }));
    check(`${label} stepper +: the count moves at the press`, r.drawn.count === before + 1, JSON.stringify({ before, ...r.drawn }));
    check(`${label} stepper +: nothing dims or reports busy`, r.drawn.dim === 0, JSON.stringify(r.drawn));
    check(`${label} stepper +: drawn while the reply is still held`, r.held);
    await waitAnswered(state, `${label} stepper +`);
    await page.getByRole("alert").filter({ hasText: FAILED_SET }).first().waitFor({ timeout: 8000 }).catch(() => {});
    check(`${label} stepper +: a refusal shows the failure toast`, (await page.getByRole("alert").filter({ hasText: FAILED_SET }).count()) > 0);
    check(`${label} stepper +: a refusal puts the count back`, (await count()) === before, String(await count()));

    r = await press(page, state, section.getByRole("button", { name: /^Remove$/ }), "refuse", async () => ({
      add: await section.getByRole("button", { name: /^Add to wishlist$/ }).count(),
    }));
    check(`${label} Remove: the line is gone at the press`, r.drawn.add === 1 && r.held, JSON.stringify(r));
    await waitAnswered(state, `${label} Remove`);
    await section.getByTestId("want-stepper").waitFor({ timeout: 8000 }).catch(() => {});
    check(`${label} Remove: a refusal brings the line back`, (await section.getByTestId("want-stepper").count()) === 1);

    // The printing pick, in the printings panel foot: a fresh open of the card, so the phone's sheet is not expanded.
    await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("wishlist-tile").filter({ hasText: CARD }).first().waitFor({ timeout: 20_000 });
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(2000);
    await page.getByTestId("wishlist-tile").filter({ hasText: CARD }).first().locator("button, a").first().click();
    await dialog.waitFor({ timeout: 20_000 }).catch(async (e) => {
      if (process.env.PROBE_SHOT) await page.screenshot({ path: process.env.PROBE_SHOT });
      console.log(page.url());
      throw e;
    });
    if (viewport.width < 600) await dialog.getByTestId("printings-button").click();
    else await dialog.getByRole("button", { name: /search printings/i }).first().click();
    const panel = dialog.getByTestId("printings-panel");
    await panel.waitFor({ timeout: 10_000 });
    const foot = panel.getByTestId("panel-wishlist-foot");
    await foot.waitFor({ timeout: 10_000 });
    await panel.locator("button[aria-pressed='false']").first().click();
    const want = foot.getByRole("button", { name: /^Want [A-Z0-9]+ \S+, .* from / });
    await want.waitFor({ timeout: 10_000 });
    const picked = (((await want.textContent()) ?? "").trim()).replace(/^Want /, "");
    r = await press(page, state, want, "refuse", async () => ({
      text: (await foot.textContent()) ?? "",
      dim: await foot.locator("[aria-busy='true'], .opacity-60, .cursor-progress").count(),
    }));
    check(`${label} printing pick: the foot reads Wanted: ${picked} at the press`, r.drawn.text.includes(`Wanted: ${picked}`) && r.held, JSON.stringify(r.drawn.text.slice(0, 80)));
    check(`${label} printing pick: nothing dims or reports busy`, r.drawn.dim === 0, JSON.stringify(r.drawn));
    await waitAnswered(state, `${label} printing pick`);
    await frames(page, 4);
    check(`${label} printing pick: a refusal puts the foot back`, /Wanted: any printing/.test((await foot.textContent()) ?? ""), (await foot.textContent()) ?? "");
    check(`${label} printing pick: a refusal says so`, (await page.getByText(/Couldn.t change the printing/).count()) > 0);
    await page.keyboard.press("Escape").catch(() => {});
  } finally {
    state.mode = "pass";
    if (added) {
      try {
        await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "load" });
        await page.getByTestId("wishlist-tile").filter({ hasText: CARD }).first().locator("button, a").first().click();
        const d = page.getByRole("dialog").first();
        await d.waitFor({ timeout: 10_000 });
        await d.getByText("Remove", { exact: true }).first().evaluate((el) => el.click());
        await page.getByTestId("wishlist-tile").filter({ hasText: CARD }).first().waitFor({ state: "detached", timeout: 15_000 });
      } catch (error) {
        console.log(`FAIL  CLEANUP: remove ${CARD} from the wishlist by hand (${String(error).slice(0, 120)})`);
        process.exitCode = 1;
      }
    }
    // 3. The Cart offer: Add them takes the strip away at the press and a refusal brings it back.
    try {
      await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "domcontentloaded" });
      await page.getByPlaceholder(/Add a card to your wishlist/).first().waitFor({ timeout: 30_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      const offer = page.getByTestId("wishlist-offer");
      if ((await offer.count()) === 0) {
        console.log(`SKIP  ${label} Add them: this account has no Cart offer to press`);
      } else {
        const r = await press(page, state, offer.getByRole("button", { name: /^Add them$/ }), "refuse", async () => ({ offer: await page.getByTestId("wishlist-offer").count() }));
        check(`${label} Add them: the strip is gone at the press`, r.drawn.offer === 0 && r.held, JSON.stringify(r));
        await waitAnswered(state, `${label} Add them`);
        await page.getByTestId("wishlist-offer").waitFor({ timeout: 8000 }).catch(() => {});
        check(`${label} Add them: a refusal brings the strip back`, (await page.getByTestId("wishlist-offer").count()) === 1);
        check(`${label} Add them: a refusal shows the failure toast`, (await page.getByText(FAILED_OFFER).count()) > 0);
      }
    } catch (error) {
      check(`${label} Add them: reached the offer`, false, String(error).slice(0, 160));
    }
    await browser.close();
  }
}

await clerkSetup();
await run({ width: 390, height: 844 }, "phone");
await run({ width: 1300, height: 900 }, "desktop");
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nall passed");
