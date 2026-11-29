// The deck page keys sit in one shared box (hairline, 12px corners), three columns on the phone, and Lock cards moves nothing.
// READ-ONLY. PROBE_BASE picks the server; PROBE_USER_EMAIL an account with decks (default: the audit user).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL, CLERK_SECRET_KEY } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
// A user that owns some card in two printings (the audit user may own none); PROBE_USER_EMAIL picks another.
const EMAIL = process.env.PROBE_USER_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;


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
const KEY_NAMES = /Marks|Shopping marks|Proxy|key/i;

/** The deck page's key box: the one-line group whose parent draws the 1px hairline and 12px corners. */
const measureKey = (page) =>
  page.evaluate(() => {
    const groups = [...document.querySelectorAll('[role="group"]')].filter((g) => g.getBoundingClientRect().width > 0 && g.querySelector("span"));
    const out = [];
    for (const g of groups) {
      const box = g.closest("[class*='rounded-[12px]']");
      if (!box) continue;
      const cs = getComputedStyle(box);
      const gcs = getComputedStyle(g);
      const r = box.getBoundingClientRect();
      out.push({
        label: g.getAttribute("aria-label"),
        radius: cs.borderTopLeftRadius,
        border: cs.borderTopWidth,
        cols: gcs.display === "grid" ? gcs.gridTemplateColumns.split(" ").length : 0,
        top: Math.round(r.top + window.scrollY),
        height: Math.round(r.height),
        width: Math.round(r.width),
      });
    }
    return out;
  });

async function findDeck(page) {
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3_000);
  const hrefs = await page.$$eval('a[href^="/decks/"]', (as) => [...new Set(as.map((a) => a.getAttribute("href")))].filter((h) => /^\/decks\/[0-9a-f-]{36}$/.test(h)));
  return hrefs;
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page);
  const decks = await findDeck(page);
  console.log(`decks found: ${decks.length}${process.env.PROBE_LIST ? ` ${decks.join(" ")}` : ""}`);
  if (decks.length === 0) check("fixture: the account has a deck", false, "no deck links");
  let tested = 0;
  for (const href of process.env.PROBE_LIST ? [] : decks.slice(0, 8)) {
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w.width, height: w.height });
      await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3_500);
      const keys = await measureKey(page);
      if (keys.length === 0) continue;
      tested++;
      for (const k of keys) {
        check(`${href.slice(-6)} @${w.width} "${k.label}": box 1px / 12px`, k.border === "1px" && k.radius === "12px", JSON.stringify(k));
        if (w.width === 390) check(`${href.slice(-6)} @390 "${k.label}": three columns`, k.cols === 3, JSON.stringify(k));
      }
      // Lock toggle moves nothing.
      const lock = page.getByRole("button", { name: "Lock cards", exact: true }).locator("visible=true").first();
      if (await lock.count()) {
        const before = await measureKey(page);
        await lock.click();
        await page.waitForTimeout(700);
        const during = await measureKey(page);
        check(`${href.slice(-6)} @${w.width} lock mode keeps the key box in place`, JSON.stringify(before.map((k) => [k.top, k.height])) === JSON.stringify(during.map((k) => [k.top, k.height])), `${JSON.stringify(before)} -> ${JSON.stringify(during)}`);
      }
    }
  }
  check("fixture: at least one deck page drew a keys box", tested > 0, "none of the decks drew a key");
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
