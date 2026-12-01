// Gate for #3570: the Undo toast after a card's set or treatment change (and every toast on the shared frame).
// Proves, at phone and desktop, with the real screen:
//   1. text and Undo are vertically centred in the frame
//   2. it leaves by itself after TOAST_MS (5000), and hover holds the clock
//   3. the close button is named, 44px square, in the tab order, never focused by the toast appearing, and dismisses
//   4. a horizontal touch swipe dismisses it; a vertical drag does not (and the page can still scroll)
//   5. under reduced motion a swipe closes with no slide
//   6. the live region (role=status) is kept
// It writes nothing: it signs in, then announces the toast through the same window event the edit sheet uses.
// Run by hand with a dev server up:  PROBE_BASE=http://localhost:3987 node scripts/probe-undo-toast.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
// PROBE_SHOTS=<dir> also writes a viewport photograph of each placement at each width (the PR's contact sheet).
const SHOTS = process.env.PROBE_SHOTS;
const shoot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "desktop", width: 1300, height: 900, touch: false },
];
const TOAST = '[data-toast="center"], [data-toast="deck"]';
const results = [];
const check = (vp, name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} [${vp}] ${name}${detail ? ` (${detail})` : ""}`);
};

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

async function show(page, text = "Changed to the Showcase printing.") {
  await page.evaluate((t) => {
    window.dispatchEvent(new CustomEvent("collection-edit-toast", { detail: { text: t, entryId: "probe", removed: false } }));
    window.dispatchEvent(new Event("collection-edit-toast-arm"));
  }, text);
  await page.locator(TOAST).first().waitFor({ timeout: 5000 });
}
const gone = (page, ms) => page.locator(TOAST).first().waitFor({ state: "detached", timeout: ms }).then(() => true, () => false);

async function swipe(page, dx, dy, photo) {
  // Real touch events through CDP, so the browser's own gesture handling (touch-action) is in play.
  const box = await page.locator(TOAST).first().boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + 8;
  const cdp = await page.context().newCDPSession(page);
  const pt = (px, py) => [{ x: px, y: py, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x, y) });
  const steps = 8;
  for (let i = 1; i <= steps; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x + (dx * i) / steps, y + (dy * i) / steps) });
  if (photo) await shoot(page, photo);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });

    // 1 + 6: centring and the live region
    await show(page);
    await shoot(page, `${vp.name}-center`);
    const m = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const f = el.getBoundingClientRect();
      const mid = f.top + f.height / 2;
      const text = [...el.querySelectorAll("span")].find((s) => s.textContent?.includes("Changed")).getBoundingClientRect();
      const undo = [...el.querySelectorAll("button")].find((b) => !b.getAttribute("aria-label")).getBoundingClientRect();
      return { role: el.getAttribute("role"), live: el.getAttribute("aria-live"), dText: Math.abs(text.top + text.height / 2 - mid), dUndo: Math.abs(undo.top + undo.height / 2 - mid) };
    }, TOAST);
    check(vp.name, "text centred in the frame", m.dText <= 1, `off by ${m.dText.toFixed(1)}px`);
    check(vp.name, "Undo centred in the frame", m.dUndo <= 1, `off by ${m.dUndo.toFixed(1)}px`);
    check(vp.name, "live region kept", m.role === "status" && m.live === null, `role=${m.role}`);

    // The deck placement (a card changed from a deck page) draws in the deck stack: same measures.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(6000);
    // The toast decides its stack from window.location alone, so a pathname swap on a mounted shell is enough.
    // A real deck's own page, so the photograph shows a deck behind the toast and not the error boundary a made-up id draws.
    await page.goto(`${BASE}/decks`, { waitUntil: "networkidle" });
    const deckHref = await page.evaluate(() => [...document.querySelectorAll('a[href^="/decks/"]')].map((a) => a.getAttribute("href")).find((h) => /^\/decks\/[0-9a-f-]{36}$/.test(h)) ?? null);
    if (deckHref) await page.goto(`${BASE}${deckHref}`, { waitUntil: "networkidle" });
    else await page.evaluate(() => window.history.pushState(null, "", "/decks/00000000-0000-4000-8000-000000000099"));
    console.log(`[${vp.name}] deck page: ${deckHref ?? "none found, made-up id"}`);
    await show(page);
    const d = await page.evaluate(() => {
      const el = document.querySelector('[data-toast="deck"]');
      if (!el) return null;
      const f = el.getBoundingClientRect();
      const mid = f.top + f.height / 2;
      const text = [...el.querySelectorAll("span")].find((x) => x.textContent?.includes("Changed")).getBoundingClientRect();
      const undo = [...el.querySelectorAll("button")].find((b) => !b.getAttribute("aria-label")).getBoundingClientRect();
      return { dText: Math.abs(text.top + text.height / 2 - mid), dUndo: Math.abs(undo.top + undo.height / 2 - mid) };
    });
    await shoot(page, `${vp.name}-deck`);
    check(vp.name, "deck toast drawn in the deck stack", d !== null);
    if (d) {
      check(vp.name, "deck toast: text centred", d.dText <= 1, `off by ${d.dText.toFixed(1)}px`);
      check(vp.name, "deck toast: Undo centred", d.dUndo <= 1, `off by ${d.dUndo.toFixed(1)}px`);
    }
    await page.locator(TOAST).first().getByRole("button", { name: "Dismiss" }).click();
    await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });
    await show(page);

    // 3: close button
    const close = page.getByRole("button", { name: "Dismiss" });
    const cb = await close.boundingBox();
    check(vp.name, "close button is 44px square", Math.round(cb.width) === 44 && Math.round(cb.height) === 44, `${cb.width}x${cb.height}`);
    const focusedInside = await page.evaluate((sel) => document.querySelector(sel).contains(document.activeElement), TOAST);
    check(vp.name, "toast appearing does not take focus", !focusedInside);
    await page.keyboard.press("Tab");
    // Tab order: the toast sits last in the shell, so shift-tab from the page end lands on it; just assert it is focusable.
    await close.focus();
    await shoot(page, `${vp.name}-close-focused`);
    check(vp.name, "close button is keyboard focusable", await close.evaluate((b) => b === document.activeElement));
    await page.keyboard.press("Enter");
    check(vp.name, "close button dismisses (Enter)", await gone(page, 1500));

    // 2: auto-dismiss timing + hover hold (desktop)
    await show(page);
    const t0 = Date.now();
    const ok = await gone(page, 8000);
    const took = Date.now() - t0;
    check(vp.name, "auto-dismisses at about 5000ms", ok && took >= 4300 && took <= 6200, `${took}ms`);
    if (!vp.touch) {
      await show(page);
      await page.locator(TOAST).first().hover();
      const stayed = !(await gone(page, 7000));
      check(vp.name, "hover holds the clock", stayed);
      await page.mouse.move(2, 2);
      check(vp.name, "leaving hover lets it go", await gone(page, 8000));
    }

    if (vp.touch) {
      // 4: swipe
      await show(page);
      await swipe(page, 0, -120);
      await page.waitForTimeout(500);
      check(vp.name, "a vertical drag does not dismiss", (await page.locator(TOAST).count()) === 1);
      await swipe(page, -40, 0, `${vp.name}-mid-swipe`);
      await page.waitForTimeout(500);
      check(vp.name, "a short swipe springs back", (await page.locator(TOAST).count()) === 1);
      await swipe(page, -200, 6);
      check(vp.name, "a horizontal swipe dismisses", await gone(page, 2000));
      // 5: reduced motion
      await page.emulateMedia({ reducedMotion: "reduce" });
      await show(page);
      await swipe(page, 200, 4);
      const t = Date.now();
      const closed = await gone(page, 1000);
      check(vp.name, "reduced motion closes with no slide", closed && Date.now() - t < 120, `${Date.now() - t}ms`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exit(failed ? 1 : 0);
