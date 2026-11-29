// Collection > Wishlist boxes fold (Wishlist keys PR 3): each box's title is a disclosure button, folding unmounts its
// tiles and drops the band hairline, the fold is remembered per browser, and Open deck never folds. The spare key (when a
// tile draws a mark) is its own boxed key above the boxes, off the meta line. Writes only this browser's localStorage. PROBE_BASE picks the server; PROBE_USER_EMAIL an account with decks (default: the audit user).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL, CLERK_SECRET_KEY } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
// A user with decks (the audit user may own none); PROBE_USER_EMAIL picks another.
const EMAIL = process.env.PROBE_USER_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";


let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : detail ? `  (${detail})` : ""}`);
};

// Ticket path: a one-use sign-in token from the Clerk Backend API (CLERK_SECRET_KEY) for the audit user, so no
// password or email code is needed and a wrong credential can never lock the account.
async function signIn(page) {
  const headers = { Authorization: `Bearer ${CLERK_SECRET_KEY}`, "Content-Type": "application/json" };
  const found = await (await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(EMAIL)}`, { headers })).json();
  if (!found[0]?.id) throw new Error("Clerk: no user for E2E_AUDIT_USER_EMAIL.");
  const made = await (
    await fetch("https://api.clerk.com/v1/sign_in_tokens", {
      method: "POST",
      headers,
      body: JSON.stringify({ user_id: found[0].id, expires_in_seconds: 120 }),
    })
  ).json();
  if (!made.token) throw new Error("Clerk: could not mint a sign-in token.");
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (ticket) => {
    try {
      const attempt = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, made.token);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}



const FOLD_KEY = "the99.wishlist.folded";
const WIDTHS = [{ width: 390, height: 844 }, { width: 1300, height: 900 }];
const boxState = (page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-testid="wishlist-box"]')].map((b) => {
    const btn = b.querySelector('[data-testid="wishlist-box-fold"]');
    const band = btn?.closest("div");
    return {
      hasButton: Boolean(btn),
      expanded: btn?.getAttribute("aria-expanded") ?? null,
      grid: Boolean(b.querySelector('[data-testid="wishlist-box-grid"]')),
      rule: band ? getComputedStyle(band).borderBottomWidth : null,
      openDeckInButton: Boolean(btn?.querySelector("a")),
    };
  }));

await clerkSetup();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w.width, height: w.height });
    await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "domcontentloaded" });
    await page.evaluate((k) => localStorage.removeItem(k), FOLD_KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4_000);
    const before = await boxState(page);
    check(`@${w.width}: the wishlist draws boxes`, before.length > 0, "no boxes: the account needs wishlist sync on and a deck's card");
    if (before.length === 0) continue;
    check(`@${w.width}: every box has a fold button`, before.every((b) => b.hasButton), JSON.stringify(before));
    check(`@${w.width}: every box starts open`, before.every((b) => b.expanded === "true" && b.grid), JSON.stringify(before));
    check(`@${w.width}: Open deck is not inside the fold button`, before.every((b) => !b.openDeckInButton));
    await page.locator('[data-testid="wishlist-box-fold"]').first().click();
    await page.waitForTimeout(300);
    const folded = await boxState(page);
    check(`@${w.width}: the folded box unmounts its tiles`, folded[0].expanded === "false" && !folded[0].grid, JSON.stringify(folded[0]));
    check(`@${w.width}: the folded band draws no hairline`, folded[0].rule === "0px", JSON.stringify(folded[0]));
    check(`@${w.width}: the others stay open`, folded.slice(1).every((b) => b.expanded === "true" && b.grid));
    const link = page.locator('[data-testid="wishlist-box"] a[href^="/decks/"]').first();
    if (await link.count()) {
      const href = await link.getAttribute("href");
      await link.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault(), { once: true }));
      await link.click();
      const after = await boxState(page);
      check(`@${w.width}: Open deck leaves the box as it was`, JSON.stringify(after) === JSON.stringify(folded), href ?? "");
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    // The fold is read after hydration (the server draws every box open), so wait for it rather than for a fixed time.
    await page.waitForFunction(
      () => document.querySelector('[data-testid="wishlist-box-fold"]')?.getAttribute("aria-expanded") === "false",
      null,
      { timeout: 20_000 },
    ).catch(() => {});
    const again = await boxState(page);
    check(`@${w.width}: the fold is remembered on reload`, again[0].expanded === "false" && !again[0].grid, JSON.stringify(again[0]));
    await page.locator('[data-testid="wishlist-box-fold"]').first().click();
    await page.waitForTimeout(300);
    const reopened = await boxState(page);
    check(`@${w.width}: pressing again reopens it`, reopened[0].expanded === "true" && reopened[0].grid);
    const meta = await page.evaluate(() => {
      const key = document.querySelector('[data-testid="wishlist-key"]');
      const box = key?.querySelector("[class*='rounded-[12px]']");
      const cs = box ? getComputedStyle(box) : null;
      return { drawn: Boolean(key), border: cs?.borderTopWidth ?? null, radius: cs?.borderTopLeftRadius ?? null };
    });
    if (meta.drawn) check(`@${w.width}: the spare key is boxed`, meta.border === "1px" && meta.radius === "12px", JSON.stringify(meta));
    await page.evaluate((k) => localStorage.removeItem(k), FOLD_KEY);
  }
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
