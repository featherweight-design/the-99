// The R1 addendum's own rulings, driven in a real browser at both widths.
// `probe-top-off-list.mjs` covers the list #360 shipped; this covers only what
// the addendum added on top of it.
//
// Walked here:
//   1  the decline's visible face, a word rather than a glyph
//   2  the bulk restore's singular form, at exactly one decline
//   3  its plural form, at two
//   4  the zero-ticked line's third branch, when every candidate is declined
//   5  the tick box's focus ring, which the base `:focus-visible` cannot draw
//      because the checkbox it would draw on is `sr-only`
//
// Run by hand: `PROBE_BASE=http://localhost:3021 node scripts/probe-top-off-addendum.mjs`.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "CLERK_SECRET_KEY",
]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const DECK = process.env.PROBE_DECK ?? "9ebd7866-d62b-4bc3-b0b5-1aa102707305";
const OUT = "probe-out/top-off-addendum";

const shots = [];
let failures = 0;

function check(label, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "  ok" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Every question the probe asks of a live element is asked through here. The
 * one run that matters is the run where a control has gone missing, and that
 * is exactly the run where `evaluate` throws instead of answering: a missing
 * control would take the whole transcript with it rather than failing the one
 * check that noticed. `fallback` is the answer that reads as a failure.
 */
async function ask(locator, fn, fallback) {
  return locator.evaluate(fn).catch(() => fallback);
}

async function shot(page, label) {
  const file = `${OUT}/${label}.png`;
  await page.screenshot({ path: file, fullPage: false });
  shots.push(file);
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({
          strategy: "email_code",
          emailAddressId: factor?.emailAddressId,
        });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

async function openList(page) {
  await page.goto(`${BASE}/decks/${DECK}`, { waitUntil: "networkidle" });
  const door = page.getByRole("button", { name: /Choose the cards for the last/ });
  await door.waitFor({ timeout: 20_000 });
  // Read before the click: opening the list replaces the door, and the handle
  // to the panel it controls goes with it.
  // An attribute selector rather than `#id`: React's useId emits `«r0»`, which
  // is not a bare CSS identifier, and Node has no CSS.escape.
  const list = page.locator(`[id="${await door.getAttribute("aria-controls")}"]`);
  await door.click();
  await list.getByRole("checkbox").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(300);
  return list;
}

async function walkList(page, w) {
  console.log(`\n[${w}] candidate list`);
  const list = await openList(page);
  const declines = list.getByRole("button", { name: /^Set .* aside$/ });
  const rows = await declines.count();

  // Every read of a locator's text is guarded. A probe whose own failure
  // throws reports nothing — no count, no transcript — and the one run that
  // matters is the run where something is missing.
  const face = await declines
    .first()
    .innerText()
    .catch(() => "(absent)");
  check("decline shows a word, not a glyph", face.trim() === "Set aside", face.trim());

  // The ring is a Tailwind `ring-2`, which is a box-shadow. The check is that
  // focusing the sr-only checkbox puts a shadow on the box beside it — the
  // whole point of the peer, since the base rule draws on a clipped 1px box.
  // Tabbed into rather than focused by script: `:focus-visible` on a checkbox
  // is a keyboard-only match, so a programmatic focus proves nothing about the
  // state a keyboard reader is actually in.
  const box = list.locator("input[type=checkbox]").first();
  await box.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(150);
  check(
    "the tab lands on the tick box",
    await ask(box, (el) => el === document.activeElement, false),
  );
  const shadow = await ask(box, (el) => getComputedStyle(el.nextElementSibling).boxShadow, "none");
  check("focused tick box draws a ring", shadow !== "none" && shadow !== "", shadow);
  await shot(page, `${w}-1-tick-focus`);

  await declines.nth(0).click();
  await page.waitForTimeout(200);
  // Both strings are asserted, not just the one the role selector matches on.
  // The addendum's ruling is about the words a reader sees; an aria-label that
  // stayed right while the visible label drifted is exactly the regression
  // this is here to catch.
  const one = list.getByRole("button", { name: /^Put the declined candidate back on the list$/ });
  const oneFace = await one.innerText().catch(() => "(absent)");
  check("one decline reads singular", (await one.count()) === 1 && oneFace.trim() === "Show the one again", oneFace.trim());
  await shot(page, `${w}-2-declined-one`);

  await declines.nth(0).click();
  await page.waitForTimeout(200);
  const two = list.getByRole("button", { name: /^Put all 2 declined candidates back on the list$/ });
  const twoFace = await two.innerText().catch(() => "(absent)");
  check("two declines read plural", (await two.count()) === 1 && twoFace.trim() === "Show all 2 again", twoFace.trim());

  await two.click();
  await page.waitForTimeout(200);
  check("bulk restore empties the declined set", (await list.locator("text=not this one").count()) === 0);

  // Every candidate declined — the zero-ticked line's third branch, and the
  // only one of the three that names a way back instead of explaining ticks.
  for (let i = 0; i < rows; i += 1) {
    await declines.nth(0).click();
    await page.waitForTimeout(80);
  }
  const allDeclined = await list.locator("text=/set all .* aside/").count();
  check("all declined names the way back", allDeclined > 0);
  await shot(page, `${w}-3-all-declined`);

  await list
    .getByRole("button", { name: /back on the list$/ })
    .first()
    .click();
  await page.waitForTimeout(300);
  check("every row comes back", (await declines.count()) === rows, `${await declines.count()} of ${rows}`);

  await page.getByRole("button", { name: "Cancel" }).first().click();
  await page.waitForTimeout(300);
}

let browser;
try {
  // Everything the run needs sits inside the try with the walk itself: a
  // fixture read, a Clerk setup or a Chromium launch failing is as fatal as a
  // missing control, and reporting them the same way keeps one exit path and
  // one summary.
  browser = await clerkSetup().then(() => chromium.launch());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await signIn(page);
  await walkList(page, "desktop");

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    storageState: await page.context().storageState(),
  });
  await walkList(phone, "phone");
} catch (error) {
  // Counted as a failure rather than rethrown, for the same reason every read
  // of a locator's text is guarded: a probe that dies mid-walk reports nothing
  // — no transcript, no count, no shot list — and the one run that matters is
  // the run where something has gone missing.
  failures += 1;
  console.log(`FAIL  the walk threw — ${error?.message ?? error}`);
} finally {
  await browser?.close();
}

console.log(`\nshots:\n${shots.join("\n")}`);
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} checks failed`);
process.exit(failures === 0 ? 0 : 1);
