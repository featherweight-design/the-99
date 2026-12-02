// ModalChrome drag-to-dismiss, PR 2 of the modal series: the handle and the head of a `ModalChrome` sheet pressed for
// real at 390.
//
// Run by hand against a dev server: `PROBE_BASE=http://localhost:3107 node scripts/probe-modal-chrome-drag.mjs`.
// Opens a sample of the sheets drawn by `ModalChrome` (a deck's change-commander sheet) and drags each by its handle and by its head with real pointer events: 40px snaps back and
// the sheet stays open, 120px dismisses. A press on the close button inside the head must still close the sheet, not
// start a drag. Red on main, where `ModalChrome` draws no draggable handle. Not part of `pnpm test`: it needs a
// browser and a signed-in session.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;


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


const SURFACES = [
  {
    name: "change commander (a deck)",
    path: "/decks",
    open: async (p) => {
      await p.waitForLoadState("networkidle").catch(() => {});
      const hrefs = await p.locator('a[href^="/decks/"]').evaluateAll((n) => n.map((a) => a.getAttribute("href")));
      const href = hrefs.find((h) => /^\/decks\/[0-9a-f-]{20,}$/.test(h ?? ""));
      if (!href) throw new Error(`no deck link on /decks: ${JSON.stringify(hrefs.slice(0, 12))}`);
      await p.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      return p.getByRole("button", { name: "Change commander" }).first();
    },
  },
];
const DIALOG = '[data-testid="receipt-modal"]';
const HANDLE = `${DIALOG} [data-sheet-grabber].touch-none`;
const HEAD = `${DIALOG} [data-sheet-drag="header"]`;

async function drag(page, from, dy) {
  const box = await from.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 4 });
  await page.mouse.move(x, y + dy, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

await clerkSetup();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false });
const page = await ctx.newPage();
await signIn(page);
for (const s of SURFACES) {
  await page.goto(`${BASE}${s.path}`, { waitUntil: "domcontentloaded" });
  const trigger = await s.open(page);
  await trigger.waitFor({ state: "visible", timeout: 30_000 });
  await trigger.click();
  await page.locator(DIALOG).waitFor({ state: "visible", timeout: 10_000 });
  check((await page.locator(HANDLE).count()) === 1, `${s.name}: draws a draggable handle`);
  for (const [grip, sel] of [["handle", HANDLE], ["head", HEAD]]) {
    for (const [dy, stays] of [[40, true], [120, false]]) {
      if ((await page.locator(DIALOG).count()) === 0) {
        await trigger.click();
        await page.locator(DIALOG).waitFor({ state: "visible", timeout: 10_000 });
      }
      const target = page.locator(sel).first();
      if ((await target.count()) === 0) {
        check(false, `${s.name}: has a ${grip}`);
        continue;
      }
      await page.waitForTimeout(700); // the entrance animation plays once; a press during it measures the keyframe
      // The head's press lands left of its close button, on the title strip.
      const box = await target.boundingBox();
      if (grip === "head") {
        await page.mouse.move(box.x + 40, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + 40, box.y + box.height / 2 + dy / 2, { steps: 4 });
        await page.mouse.move(box.x + 40, box.y + box.height / 2 + dy, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(250);
      } else {
        await drag(page, target, dy);
      }
      const open = (await page.locator(DIALOG).count()) > 0;
      check(open === stays, `${s.name}: ${dy}px drag from the ${grip} ${stays ? "snaps back, stays open" : "dismisses"}`);
      if (open && !stays) await page.keyboard.press("Escape");
    }
  }
  if ((await page.locator(DIALOG).count()) === 0) {
    await trigger.click();
    await page.locator(DIALOG).waitFor({ state: "visible", timeout: 10_000 });
  }
  await page.waitForTimeout(700);
  // The close button inside the draggable head is still a button: pressed, it closes the sheet.
  await page.locator(`${DIALOG} ${'[data-sheet-drag="header"]'} button[aria-label]`).last().click();
  await page.locator(DIALOG).waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
  check((await page.locator(DIALOG).count()) === 0, `${s.name}: the close button inside the head still closes`);
}
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
