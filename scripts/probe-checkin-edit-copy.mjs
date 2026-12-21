// The check-in preview (/admin/feedback > "Preview the check-in") must stay open when the copy editor's Edit copy door is
// pressed, so its strings can be edited in place. The preview is a modal sheet, and a modal holds the rest of the page
// `inert`; the copy editor's door, bar and tray were held with it, so a press on the door fell through to the sheet's
// scrim and closed the check-in. Desktop (1300): presses the real door and checks the preview is open before and after,
// the mode is on (the bar's Done is there), nothing of the editor is held inert, every line of the check-in is outlined,
// a press on a line opens the line editor with the preview still up, and Done leaves the preview open. On main the
// preview closes at the door press, so those checks FAIL and this exits 1. At both widths the sheet must also sit clear of
// the admin header: no ancestor of the sheet may form a stacking context below the header (the preview used to render
// inside the sticky filter bar's z-1 context, which hid the sheet's title and close mark under the header), the title and
// close mark must be what a press lands on, and a press on the title opens its line editor and on the close mark closes
// the sheet. Escape steps down a layer: with a line editor open over the preview the first Escape closes the editor and leaves
// the preview (focus can still be on the sheet's title, so the editor takes the key on window), the second closes the preview. Phone (390): the pencil sits in the header,
// under every sheet's scrim, so it is not pressable while any sheet is up (the pill now shows there, and probe-copy-edit-demo presses it); the probe only draws the
// preview there and checks the page is not scrolled sideways.
//   ADMIN_USER_IDS=<audit user id> ADMIN_ENV_LABEL=staging VERCEL_PROJECT_PRODUCTION_URL=staging.the-99.dev pnpm dev -p 3239
//   PROBE_BASE=http://localhost:3239 node scripts/probe-checkin-edit-copy.mjs     (read-only; PROBE_SHOTS=<dir> keeps PNGs)
// Needs a browser and the audit user (`E2E_AUDIT_USER_EMAIL`, `CLERK_SECRET_KEY`); never production.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3239";
const SHOTS = process.env.PROBE_SHOTS;
const VIEWPORTS = [
  { label: "phone", width: 390, height: 844, touch: true },
  { label: "desktop", width: 1300, height: 900, touch: false },
];

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : detail ? `  (${detail})` : ""}`);
};

// Email-code path: a +clerk_test address has no password we hold, and always accepts 424242.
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
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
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

const PREVIEW = '[data-testid="receipt-modal"]';
// The sheet's title and close mark: centre of each, and whether the sheet itself (not the admin header over it) is what a
// press there lands on. The preview used to sit inside the sticky filter bar's stacking context, under the header.
const headMarks = (page) => page.evaluate((sel) => {
  const sheet = document.querySelector(sel);
  const title = [...sheet.querySelectorAll("h1,h2,h3")].find((e) => e.textContent?.includes("going"));
  const close = sheet.querySelector('button[aria-label="Close"]');
  const at = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, ok: hit !== null && el.contains(hit) };
  };
  // elementFromPoint ignores how the header paints over the sheet in the broken layout, so also read the stacking: no
  // ancestor of the sheet may form a stacking context of its own below the admin header (z-index 2).
  const held = [];
  for (let n = sheet.parentElement; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    const z = cs.zIndex === "auto" ? null : Number(cs.zIndex);
    const forms = (z !== null && cs.position !== "static") || cs.transform !== "none" || cs.filter !== "none" || Number(cs.opacity) < 1 || cs.isolation === "isolate";
    if (forms && (z === null || z < 50)) held.push(`${n.tagName}.${String(n.className).slice(0, 40)} z=${cs.zIndex}`);
  }
  return { title: at(title), close: at(close), held };
}, PREVIEW);

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
    const page = await ctx.newPage();
    await signIn(page);
    await page.goto(`${BASE}/admin/feedback`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    const show = page.getByRole("button", { name: "Preview the check-in" });
    await show.waitFor({ timeout: 180_000 });
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    // Press until the sheet opens: a press before hydration does nothing.
    for (let i = 0; i < 5 && (await page.locator(PREVIEW).count()) === 0; i++) {
      await show.click({ timeout: 10_000 });
      await page.waitForTimeout(1500);
    }
    await page.waitForSelector(PREVIEW, { timeout: 15_000 });
    await page.waitForTimeout(800);
    check(`${vp.label}: preview open`, (await page.locator(PREVIEW).count()) === 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkin-${vp.label}-before.png` });
    const marks = await headMarks(page);
    check(`${vp.label}: no ancestor holds the sheet below the admin header`, marks.held.length === 0, marks.held.join(" | "));
    check(`${vp.label}: the sheet's title is not under the admin header`, marks.title?.ok === true, JSON.stringify(marks.title));
    check(`${vp.label}: the sheet's close mark is not under the admin header`, marks.close?.ok === true, JSON.stringify(marks.close));
    if (vp.touch) {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${vp.label}: no horizontal overflow`, over <= 0, `${over}px`);
      if (marks.close) await page.touchscreen.tap(marks.close.x, marks.close.y);
      await page.waitForTimeout(600);
      check(`${vp.label}: a tap on the close mark closes the preview`, (await page.locator(PREVIEW).count()) === 0);
      await ctx.close();
      continue;
    }
    const door = page.locator("button:visible", { hasText: "Edit copy" });
    check(`${vp.label}: Edit copy door is there`, (await door.count()) === 1);
    // A real press at the door's position, as a pointer lands: an inert door takes no press and the scrim under it
    // gets it (Playwright's own click would wait for an element that never answers).
    const box = await door.first().boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(1200);
    check(`${vp.label}: preview stays open after pressing Edit copy`, (await page.locator(PREVIEW).count()) === 1);
    check(`${vp.label}: edit mode is on (Done is there)`, (await page.getByRole("button", { name: /^Done/ }).count()) > 0);
    const held = await page.evaluate(() => [...document.querySelectorAll("[data-copy-editor]")].some((el) => el.closest("[inert]")));
    check(`${vp.label}: the editor's bar and tray are not held inert`, !held);
    // Every outlined line whose centre is drawn on the check-in sheet itself (the page behind it is held inert and is not outlined).
    const inSheet = await page.evaluate((sel) => {
      const sheet = document.querySelector(sel);
      if (!sheet) return [];
      return [...document.querySelectorAll("[data-copy-editor] [data-copy-outline]")]
        .map((o) => o.getBoundingClientRect())
        .map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))
        .filter((c) => {
          const hit = document.elementFromPoint(c.x, c.y);
          return hit !== null && sheet.contains(hit);
        });
    }, PREVIEW);
    check(`${vp.label}: the check-in's lines are outlined`, inSheet.length >= 10, `${inSheet.length}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkin-${vp.label}-on.png` });
    if (inSheet.length > 0) {
      await page.mouse.move(inSheet[Math.floor(inSheet.length / 2)].x, inSheet[Math.floor(inSheet.length / 2)].y);
      await page.waitForTimeout(500); // the hover targets the line; a press then opens it
      await page.mouse.click(inSheet[Math.floor(inSheet.length / 2)].x, inSheet[Math.floor(inSheet.length / 2)].y);
      await page.waitForTimeout(800);
      check(`${vp.label}: a press on a check-in line opens the line editor, the preview still up`, (await page.locator("[data-copy-editor] [role=dialog]").count()) > 0 && (await page.locator(PREVIEW).count()) === 1);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/checkin-${vp.label}-editor.png` });
      // Cancel, not Escape: with focus still on the sheet, an Escape is the sheet's own and closes it.
      await page.locator("[data-copy-editor] [role=dialog]").getByRole("button", { name: /^(Cancel|Close)$/ }).first().click();
      await page.waitForTimeout(400);
    }
    if (marks.title) {
      // The title is a line of the check-in like any other: pressed in place, it opens its editor.
      await page.mouse.move(marks.title.x, marks.title.y);
      await page.waitForTimeout(500);
      await page.mouse.click(marks.title.x, marks.title.y);
      await page.waitForTimeout(800);
      check(`${vp.label}: a press on the sheet's title opens the line editor, the preview still up`, (await page.locator("[data-copy-editor] [role=dialog]").count()) > 0 && (await page.locator(PREVIEW).count()) === 1);
      await page.locator("[data-copy-editor] [role=dialog]").getByRole("button", { name: /^(Cancel|Close)$/ }).first().click();
      await page.waitForTimeout(400);
    }
    const done = page.getByRole("button", { name: /^Done/ });
    if ((await done.count()) > 0) {
      const d = await done.first().boundingBox();
      if (d) await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
      await page.waitForTimeout(600);
    }
    check(`${vp.label}: Done ends the mode and the preview is still open`, (await page.getByRole("button", { name: /^Done/ }).count()) === 0 && (await page.locator(PREVIEW).count()) === 1);
    // The close mark is pressed where it is drawn: the sheet's own, not the admin header's.
    if (marks.close) await page.mouse.click(marks.close.x, marks.close.y);
    await page.waitForTimeout(600);
    check(`${vp.label}: a press on the close mark closes the preview`, (await page.locator(PREVIEW).count()) === 0);
    // Escape steps down one layer at a time: with a line editor open over the preview the first Escape closes the editor
    // and leaves the preview, the second closes the preview.
    await show.click({ timeout: 10_000 });
    await page.waitForSelector(PREVIEW, { timeout: 15_000 });
    await page.waitForTimeout(800);
    const door2 = await page.locator("button:visible", { hasText: "Edit copy" }).first().boundingBox();
    if (door2) await page.mouse.click(door2.x + door2.width / 2, door2.y + door2.height / 2);
    await page.waitForTimeout(1200);
    const t2 = (await headMarks(page)).title;
    if (t2) {
      await page.mouse.move(t2.x, t2.y);
      await page.waitForTimeout(500);
      await page.mouse.click(t2.x, t2.y);
      await page.waitForTimeout(800);
      const editorUp = async () => (await page.locator("[data-copy-editor] [role=dialog]").count()) > 0;
      check(`${vp.label}: Escape test: the line editor is open over the preview`, (await editorUp()) && (await page.locator(PREVIEW).count()) === 1);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      check(`${vp.label}: the first Escape closes the line editor and leaves the preview`, !(await editorUp()) && (await page.locator(PREVIEW).count()) === 1);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      check(`${vp.label}: the second Escape closes the preview`, (await page.locator(PREVIEW).count()) === 0);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
if (failed) {
  console.error(`probe-checkin-edit-copy: ${failed} check(s) failed`);
  process.exit(1);
}
console.log("probe-checkin-edit-copy: ok");
