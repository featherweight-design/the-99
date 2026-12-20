// probe:guided-direction — the guided sheet's typed direction, at 390 and 1300.
//
// Claims (5.6 PR 2): the Strategy step draws the words box (optional, with its caption) under the strategies; typing
// keeps the words; `[[` opens the card list and a pick lands as a tag, shown by name on the Cards step's "You wrote"
// block; Edit goes back to the Strategy step with the words intact; closing the sheet and reopening it keeps the words;
// the box stops at its cap; nothing scrolls sideways. Read-only: the confirm is never pressed (it would spend).
// Point it at `local-dev`, never production.
//
//   PROBE_BASE=http://localhost:3481 node scripts/probe-guided-direction.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";
import { nativeDisabled } from "./lib/native-disabled.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const COMMANDER = "7656f93b-336f-49cb-b8fe-c2b5c014258f"; // The Wise Mothman, scored for the fixture account
const CAP = 800;

let failures = 0;
function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " ok " : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}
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
          if (!factor?.emailAddressId) return "no email_code first factor";
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (e) {
        return String(e?.errors?.[0]?.longMessage ?? e);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(failure);
}

async function openSheet(page, group) {
  await page.waitForTimeout(1500);
  await group.locator("label").nth(1).click();
  // Never press before the Guided press reads Next: a free build would create a deck.
  await page.waitForFunction(() => /Next/.test(document.querySelector("form button[type=submit]")?.textContent ?? ""), null, { timeout: 10_000 }).catch(async (e) => {
    console.log("press:", await onPage(page, "form button[type=submit]").first().innerText(), "checked:", await group.locator("input[type=radio]").evaluateAll((r) => r.map((x) => x.checked)));
    throw e;
  });
  await page.fill("form input[type=text]", "Probe deck");
  await onPage(page, "form button[type=submit]").first().click();
  const dialog = onPage(page, "[role=dialog]");
  await dialog.waitFor({ timeout: 15_000 }).catch(async (e) => {
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/direction-fail.png` });
    throw e;
  });
  return dialog;
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const [tag, width, height] of [["phone", 390, 844], ["desktop", 1300, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    await signIn(page);
    await page.goto(`${BASE}/decks/new?commander=${COMMANDER}`, { waitUntil: "domcontentloaded" });
    const group = onPage(page, "[role=radiogroup]");
    await group.waitFor({ timeout: 30_000 });
    const radios = group.locator("input[type=radio]");
    if ((await radios.count()) !== 3 || (await nativeDisabled(radios.nth(1)))) {
      report(false, `${tag}: the Guided row is on for the fixture account`, `radios=${await radios.count()} disabled=${(await radios.count()) > 1 && (await nativeDisabled(radios.nth(1)))} ${(await radios.nth(1).getAttribute("aria-describedby").then((id) => (id ? onPage(page, `[id="${id}"]`).innerText() : "")).catch(() => "")).replace(/\s+/g, " ")}`);
      await ctx.close();
      continue;
    }
    let dialog = await openSheet(page, group);
    const box = dialog.locator("textarea");
    await box.waitFor({ timeout: 15_000 });
    report(true, `${tag}: the Strategy step draws the words box`);
    const dialogText = await dialog.innerText();
    report(/optional/i.test(dialogText), `${tag}: the box is marked optional`);

    // Type, then a `[[` lookup and a pick.
    await box.click();
    await box.pressSequentially("sharks and ");
    await box.pressSequentially("[[Wise Moth");
    const option = onPage(page, "[role=option]").first();
    await option.waitFor({ timeout: 15_000 });
    report(true, `${tag}: [[ opens the card list`);
    await option.click();
    const value = await box.inputValue();
    report(/^sharks and \[\[\u2060?[^\]]+\]\]/.test(value), `${tag}: a pick lands as a tag`, value.slice(0, 70));

    // Cap.
    await box.fill("");
    await box.fill("x".repeat(CAP));
    await box.click();
    await box.press("End");
    await box.pressSequentially("yyy");
    const capped = (await box.inputValue()).length;
    report(capped === CAP, `${tag}: the box stops at ${CAP}`, `length=${capped}`);
    await box.fill("");
    await box.fill("sharks and pirates");

    // The Cards step quotes the words; Edit returns to the box with them intact.
    await dialog.locator("[role=radio]").first().click();
    for (let i = 0; i < 2; i += 1) {
      const go = dialog.locator("button:not([aria-label])").filter({ hasText: /Next/ }).last();
      await go.click();
      await dialog.locator("[role=radio]").first().waitFor({ timeout: 5_000 });
      if (i === 0) await dialog.locator("[role=radio]").first().click();
    }
    const wrote = dialog.locator("[data-testid=guided-wrote]");
    await wrote.waitFor({ timeout: 10_000 });
    report((await wrote.innerText()).includes("sharks and pirates"), `${tag}: the Cards step quotes the words`);
    await wrote.getByRole("button").click();
    const back = dialog.locator("textarea");
    await back.waitFor({ timeout: 5_000 });
    report((await back.inputValue()) === "sharks and pirates", `${tag}: Edit returns to the box with the words intact`);

    // Closing the sheet keeps the words on the screen.
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached", timeout: 5_000 });
    await onPage(page, "form button[type=submit]").first().click();
    dialog = onPage(page, "[role=dialog]");
    await dialog.waitFor({ timeout: 15_000 });
    report((await dialog.locator("textarea").inputValue()) === "sharks and pirates", `${tag}: closing and reopening keeps the words`);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    report(overflow <= 0, `${tag}: nothing scrolls sideways`, `overflow=${overflow}`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/direction-${tag}.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
