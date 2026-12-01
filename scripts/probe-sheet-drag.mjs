// Sheet drag-to-dismiss, PR 1 of the modal series: the handle of the shared `useSheetDrag` pressed for real at 390.
//
// Run by hand against a dev server: `PROBE_BASE=http://localhost:3107 node scripts/probe-sheet-drag.mjs`.
// Opens the three surfaces that take their drag from the hook (the collection filter `Sheet`, the commander rack's
// filter sheet, `FilterPanel`'s phone sheet) and drags each handle with real pointer events: 40px snaps back and the
// sheet stays open, 120px dismisses. Proven red with the hook's `onPointerUp` dismissal removed. Not part of
// `pnpm test`: it needs a browser and a signed-in session.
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
  { name: "Sheet (collection filters)", path: "/collection", open: (p) => p.getByRole("button", { name: "Filter cards" }) },
  { name: "rack filter sheet (/commanders)", path: "/commanders", open: (p) => p.getByRole("button", { name: /^Filters/ }).first() },
  { name: "FilterPanel (collection)", path: "/collection", open: (p) => p.getByRole("button", { name: /^Sort cards/ }) },
];
const HANDLE = '[role="dialog"] div[aria-hidden="true"].touch-none:has(> span)';

async function drag(page, handle, dy) {
  const box = await handle.boundingBox();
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
  const trigger = s.open(page);
  if (false) { await page.waitForTimeout(6000); console.log(s.path, page.url(), await page.locator('button:visible').evaluateAll((n) => n.map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30)).slice(0, 40))); }
  await trigger.waitFor({ state: "visible", timeout: 30_000 });
  for (const [dy, stays] of [[40, true], [120, false]]) {
    if ((await page.locator(HANDLE).count()) === 0) await trigger.click();
    const handle = page.locator(HANDLE).first();
    await handle.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForTimeout(700); // the entrance animation plays once; a press during it measures the keyframe
    await drag(page, handle, dy);
    const open = (await page.locator(HANDLE).count()) > 0;
    if (process.env.PROBE_DEBUG) console.log(dy, await page.locator('[role="dialog"]').evaluateAll((n) => n.map((d) => d.getAttribute('aria-label') + ' ' + JSON.stringify(d.getBoundingClientRect().toJSON()))));
    check(open === stays, `${s.name}: ${dy}px drag ${stays ? "snaps back, stays open" : "dismisses"}`);
    if (open && !stays) await page.keyboard.press("Escape");
  }
  if ((await page.locator(HANDLE).count()) > 0) await page.keyboard.press("Escape");
}
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
