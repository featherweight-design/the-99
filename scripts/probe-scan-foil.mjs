// probe:scan-foil — the Add sheet's foil picker (card-scan addendum, F1-F8), pressed for real at 390 and 1300.
//
// A card with three copies on the list gets its unlit Foil chip as a single-choice dropdown (`◆ Foil ▾`): pick 1 and one copy
// moves to a Foil line directly under the nonfoil line, which keeps two. The probe proves, per width:
//  - SPLIT: the picker opens (a popover on desktop, the "How many are foil?" sheet on phone), picking 1 of 3 leaves a nonfoil ×2
//    line with a foil ×1 line directly under it, the foil line drawing the glint, the nonfoil line none.
//  - FOCUS: after the pick focus sits on the foil line's Foil chip, a toggle button at ×1 (never lost to <body>).
//  - ORDER: Escape closes the open picker FIRST and leaves the Add sheet up; a second Escape closes the sheet.
//  - PHONE VIEWPORT: the picker's sheet fills the viewport width although the Add sheet carries a transform.
//  - EDIT UNCHANGED: Edit copies keeps the all-or-nothing Foil toggle (a button, no dropdown) and draws no glint.
//
// The list is never saved: the probe writes nothing. Needs a server on local-dev or a scratch branch (the account's catalog).
//
//   pnpm dev -p 3650      PROBE_BASE=http://localhost:3650 pnpm probe:scan-foil
import path from "node:path";
import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const CARD = "Sol Ring";
const OUT = path.resolve("contact-sheets/probe-scan-foil");
mkdirSync(OUT, { recursive: true });

let failed = 0;
const check = (width, label, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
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

/** Lines of the Add sheet's list for the card, top to bottom: finish (by which chip is lit) and count. */
const lines = (page) =>
  page.evaluate((name) =>
    [...document.querySelectorAll("[data-line-id]")]
      .filter((li) => li.textContent?.includes(name))
      .map((li) => ({
        id: li.getAttribute("data-line-id"),
        foilLit: li.querySelector("[data-finish-chip=foil] button")?.getAttribute("aria-pressed") === "true",
        glint: li.querySelector("[data-testid=foil-mark]") !== null,
        count: Number(li.querySelector("input")?.value ?? NaN),
      })),
    CARD,
  );

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const [label, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1300, height: 900 }]].filter(([l]) => !process.env.ONLY || process.env.ONLY === l)) {
    console.log(`\n${label} ${viewport.width}`);
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: label === "phone" });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    await page.locator("main h1").first().waitFor({ timeout: 60_000 });
    for (let i = 0; !(await page.locator("[role=dialog]").first().isVisible()); i++) {
      if (i === 20) throw new Error("the Add cards sheet never opened");
      await onPageRole(page, "button", /^(\+\s*)?Add( cards)?$/).first().click();
      await page.waitForTimeout(1500);
    }
    const sheet = page.locator("[role=dialog]").first();
    await sheet.getByRole("combobox").fill(CARD);
    await sheet.getByRole("option").first().click();
    // The printing step opens: take the first printing that carries a foil finish, else the first.
    await page.locator("[data-line-id]").first().waitFor({ timeout: 30_000 });
    const line = page.locator("[data-line-id]").first();
    await line.getByRole("searchbox").fill("cmm");
    await line.getByRole("radio").first().click();
    await page.waitForTimeout(800);
    const count = line.locator("input").first();
    await count.fill("3");
    await count.blur();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${label}-1-three.png` });
    const discarding = () => page.locator("[aria-labelledby$='-discard']").count();
    const trigger = line.locator("[data-finish-chip=foil] button").first();
    const ask = page.getByRole("dialog", { name: "How many are foil?" });
    // The picker: a popover (desktop) or the sheet titled "How many are foil?" (phone). Pressing it opens it, showing 1..3.
    const open = async () => {
      await trigger.click();
      await page.getByRole("radio", { name: /^3 foil$/ }).or(page.getByRole("option", { name: /^3 foil$/ })).first().waitFor({ timeout: 5_000 });
    };
    await open();
    if (process.env.DEBUG_FOCUS) console.log("DEBUG active", await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName} role=${a.getAttribute("role")} label=${a.getAttribute("aria-label")} inDialog=${a.closest("[role=dialog]")?.getAttribute("aria-label") ?? a.closest("[role=dialog]")?.getAttribute("aria-labelledby")}` : "none"; }));
    await page.screenshot({ path: `${OUT}/${label}-1-open.png` });
    const rowsShown = await page.getByRole("radio", { name: / foil$/ }).or(page.getByRole("option", { name: / foil$/ })).count();
    check(label, "the picker offers 1 to 3", rowsShown === 3, `${rowsShown} rows`);
    if (label === "phone") {
      await page.waitForTimeout(700);
      const box = await ask.boundingBox().catch(() => null);
      check(label, "the phone sheet fills the viewport width (fixed panel resolves against the viewport)", box !== null && Math.abs(box.width - viewport.width) <= 1 && Math.abs(box.x) <= 1, JSON.stringify(box));
    }
    // ORDER: Escape closes the picker first, the Add sheet stays; a second Escape closes the sheet.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    const pickerGone = (await page.getByRole("radio", { name: /^3 foil$/ }).or(page.getByRole("option", { name: /^3 foil$/ })).count()) === 0;
    check(label, "Escape closes the picker first", pickerGone);
    check(label, "...and leaves the Add sheet open, no discard question", await sheet.isVisible() && (await lines(page)).length === 1 && (await discarding()) === 0);
    if (label === "phone") {
      // Back (the phone's history entry for an open sheet) closes the picker, not the Add sheet.
      await open();
      await page.goBack();
      await page.waitForTimeout(600);
      check(label, "Back closes the picker first", (await page.getByRole("radio", { name: /^3 foil$/ }).count()) === 0);
      check(label, "...and leaves the Add sheet open, no discard question", await sheet.isVisible() && (await lines(page)).length === 1 && (await discarding()) === 0);
    }
    // SPLIT: pick 1 of 3.
    await open();
    await page.getByRole("radio", { name: /^1 foil$/ }).or(page.getByRole("option", { name: /^1 foil$/ })).first().click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${label}-2-split.png` });
    const after = await lines(page);
    check(label, "one foil of three splits into two lines", after.length === 2, JSON.stringify(after.map((l) => [l.count, l.foilLit])));
    check(label, "the nonfoil line keeps 2, no glint", after[0]?.count === 2 && !after[0].foilLit && !after[0].glint);
    check(label, "the foil line sits directly under it: 1 copy, lit, glint", after[1]?.count === 1 && after[1].foilLit && after[1].glint);
    // FOCUS: on the foil line's Foil chip (a toggle button at x1), never lost to <body>.
    const focus = await page.evaluate(() => {
      const el = document.activeElement;
      const li = el?.closest("[data-line-id]");
      return { inFoilChip: el?.closest("[data-finish-chip=foil]") !== null && el?.closest("[data-finish-chip=foil]") !== undefined, pressed: el?.getAttribute?.("aria-pressed"), line: li ? [...document.querySelectorAll("[data-line-id]")].indexOf(li) : -1 };
    });
    check(label, "focus lands on the foil line's Foil chip", focus.inFoilChip && focus.pressed === "true" && focus.line === 1, JSON.stringify(focus));
    // The whole line: with 2 nonfoil copies, picking 2 turns the line foil and folds into the foil twin (one line, 3 copies, foil).
    const nonfoil = page.locator("[data-line-id]").filter({ hasText: CARD }).first();
    await nonfoil.locator("[data-finish-chip=foil] button").first().click();
    await page.getByRole("radio", { name: /^2 foil$/ }).or(page.getByRole("option", { name: /^2 foil$/ })).first().click();
    await page.waitForTimeout(700);
    const folded = await lines(page);
    check(label, "all of the line folds into the foil twin: one foil line of 3", folded.length === 1 && folded[0].count === 3 && folded[0].foilLit && folded[0].glint, JSON.stringify(folded.map((l) => [l.count, l.foilLit])));
    // Second Escape: with no picker open it is the Add sheet's own (an unsaved list asks to discard).
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    check(label, "Escape with no picker open reaches the Add sheet (its discard question)", (await discarding()) === 1);
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await page.waitForTimeout(600);
    check(label, "...and Discard closes it", !(await sheet.isVisible().catch(() => false)));

    // EDIT UNCHANGED: Edit copies keeps the all-or-nothing Foil toggle and draws no glint.
    const search = page.getByRole("dialog", { name: "Search all cards" });
    for (let i = 0; i < 8 && !(await search.isVisible()); i++) {
      await page.getByRole("button", { name: "Search all cards", exact: true }).locator("visible=true").first().click();
      await search.waitFor({ timeout: 3_000 }).catch(() => {});
    }
    await search.getByRole("combobox").fill(CARD);
    const result = search.getByRole("option").first();
    await result.waitFor({ timeout: 30_000 });
    await result.click();
    const details = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: new RegExp(CARD, "i") }) });
    await details.first().waitFor({ timeout: 30_000 });
    const more = details.first().getByRole("button", { name: /All details/ }).locator("visible=true").first();
    if (await more.count()) await more.click();
    await details.getByRole("button", { name: /Edit copies/ }).locator("visible=true").first().click();
    const edit = page.getByRole("dialog", { name: "Edit copies" });
    await edit.waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => !document.body.textContent?.includes("Reading your copies"), null, { timeout: 30_000 });
    await page.screenshot({ path: `${OUT}/${label}-3-edit.png` });
    const editState = await edit.evaluate((root) => {
      const foil = [...root.querySelectorAll("[data-finish-chip=foil] button")];
      return {
        chips: foil.length,
        popups: foil.filter((b) => b.hasAttribute("aria-haspopup") || b.hasAttribute("aria-expanded")).length,
        toggles: foil.filter((b) => b.hasAttribute("aria-pressed")).length,
        glints: root.querySelectorAll("[data-line-id] [data-testid=foil-mark]").length,
      };
    });
    check(label, "Edit copies keeps the Foil toggle: buttons that press, none opens a dropdown", editState.chips > 0 && editState.popups === 0 && editState.toggles === editState.chips, JSON.stringify(editState));
    check(label, "Edit copies draws no glint on its lines", editState.glints === 0, `${editState.glints}`);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failed === 0 ? "\nprobe:scan-foil passed" : `\nprobe:scan-foil FAILED ${failed}`);
process.exit(failed === 0 ? 0 : 1);
