// Collection, /decks and the all-decks cart keys sit in the shared key box (1px hairline, 12px corners), three columns on the phone;
// the cart key is its own line outside the pinned controls (Wishlist keys PR 2).
// READ-ONLY. PROBE_BASE picks the server; PROBE_USER_EMAIL an account with decks (default: the audit user).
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


const WIDTHS = [{ width: 390, height: 844 }, { width: 1300, height: 900 }];

/** Every visible key group on the page, with its box, columns and whether it sits inside the cart's pinned controls. */
const measure = (page) =>
  page.evaluate(() => [...document.querySelectorAll('[role="group"][aria-label]')]
    .filter((g) => g.getBoundingClientRect().width > 0 && g.querySelector("span") && !g.closest('[aria-hidden="true"]'))
    .map((g) => {
      const box = g.closest("[class*='rounded-[12px]']");
      const cs = box ? getComputedStyle(box) : null;
      const gcs = getComputedStyle(g);
      return {
        label: g.getAttribute("aria-label"),
        border: cs?.borderTopWidth ?? null,
        radius: cs?.borderTopLeftRadius ?? null,
        cols: gcs.display === "grid" ? gcs.gridTemplateColumns.split(" ").length : 0,
        inControls: Boolean(g.closest("[data-cart-controls]")),
      };
    }));

await clerkSetup();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page);
  for (const [path, matcher] of [["/collection", /mark|card|availab/i], ["/decks", /marks/i], ["/decks/shopping", /marks/i]]) {
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(4_000);
      const keys = (await measure(page)).filter((k) => matcher.test(k.label ?? ""));
      console.log(`${path} @${w.width}: ${keys.length} key group(s)`);
      for (const k of keys) {
        check(`${path} @${w.width} "${k.label}": box 1px / 12px`, k.border === "1px" && k.radius === "12px", JSON.stringify(k));
        if (w.width === 390) check(`${path} @390 "${k.label}": three columns`, k.cols === 3, JSON.stringify(k));
        if (path === "/decks/shopping") check(`${path} @${w.width} "${k.label}": outside the pinned controls`, !k.inControls, JSON.stringify(k));
      }
      if (path !== "/decks") check(`${path} @${w.width}: the key is drawn`, keys.length > 0, "no key group");
    }
  }
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
