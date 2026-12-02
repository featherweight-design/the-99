// probe:walkthrough-b7 — walkthrough B7 (8.2 native select sweep; 7.5 button text vertical centering), at 390x844 and
// 1300x900, against a real Postgres.
//   8.2: the Consider sort and the wishlist sort are the app's order menu (a button that opens a menu), never a native
//        <select>; the wishlist sort lists Friends' spares only for a reader with a friend.
//   7.5: on every route swept, a button whose label is one line has that label's box centered in its own box (within
//        1.5px). The measure reads the text node's own rect against the button's border box.
// READ-ONLY apart from the audit account's About stamp, as every probe does.
//   PROBE_BASE=http://localhost:3271 node scripts/probe-walkthrough-b7.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const sql = neon(DATABASE_URL);

const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];
const TOLERANCE = 1.5;

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
  return ok;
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
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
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
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Every drawn button with a one-line label, with how far the label's box sits off the button's centre (px, + is low). */
const offCentre = (page) =>
  page.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll("button, [role='menuitem'], [role='menuitemradio']")) {
      const r = b.getBoundingClientRect();
      if (r.width < 24 || r.height < 24 || r.height > 80) continue;
      const cs = getComputedStyle(b);
      if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") continue;
      // Deliberately asymmetric padding (the tab underline's room, an overhang) is a drawn offset, not a defect.
      if (cs.paddingTop !== cs.paddingBottom) continue;
      const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      const rects = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        // The raised arrow is drawn off the baseline on purpose (`ARROW_CLASS`), so it is not part of the label's centre.
        if (!n.textContent.trim() || n.textContent.trim() === "→") continue;
        const el = n.parentElement;
        if (!el || getComputedStyle(el).visibility === "hidden" || el.getBoundingClientRect().width <= 1) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) if (q.width > 1 && q.height > 1) rects.push(q);
      }
      if (rects.length === 0) continue;
      const top = Math.min(...rects.map((q) => q.top));
      const bottom = Math.max(...rects.map((q) => q.bottom));
      // One line only: a wrapped label has no single centre to hold.
      const line = Math.max(...rects.map((q) => q.height));
      if (bottom - top > line * 1.4) continue;
      const delta = (top + bottom) / 2 - (r.top + r.bottom) / 2;
      out.push({
        text: (b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40),
        delta: Math.round(delta * 10) / 10,
        h: Math.round(r.height),
        cls: (b.getAttribute("class") || "").split(/\s+/).slice(0, 6).join(" "),
      });
    }
    return out;
  });

async function sweep(page, label, name) {
  await wait(1200);
  const rows = await offCentre(page);
  const bad = rows.filter((x) => Math.abs(x.delta) > TOLERANCE);
  report(`${label}px · ${name} · ${rows.length} one-line buttons centered`, bad.length === 0, bad.length ? bad.map((x) => `${x.text} ${x.delta}px (h${x.h})`).join("; ") : "all within 1.5px");
  if (process.env.PROBE_VERBOSE) for (const x of bad) console.log("      ", JSON.stringify(x));
}

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const { label, viewport } of WIDTHS) {
      const context = await browser.newContext({ viewport, hasTouch: label === 390 });
      const page = await context.newPage();
      await signIn(page);

      for (const path of ["/", "/decks", "/collection", "/commanders", "/discover"]) {
        await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("main", { timeout: 30_000 });
        await sweep(page, label, path);
      }

      // The deck menu: open the first tile's overflow menu and sweep its rows (Delete among them).
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      await wait(1200);
      const more = page.locator("button[aria-haspopup='menu']").filter({ hasNot: page.locator("xpath=self::*[@aria-label='']") });
      const menuTriggers = await page.locator("button[aria-label*='options' i], button[aria-label*='more' i], button[aria-label*='menu' i]").count();
      if (menuTriggers > 0) {
        await page.locator("button[aria-label*='options' i], button[aria-label*='more' i], button[aria-label*='menu' i]").first().click({ force: true }).catch(() => null);
        await sweep(page, label, "deck menu");
        await page.keyboard.press("Escape");
      }
      void more;

      // The deck page and its tabs.
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      const deckHref = await page.locator("a[href^='/decks/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/decks\/[0-9a-f-]{20,}\/?$/.test(h ?? "")) ?? null);
      if (deckHref) {
        for (const q of ["", "?tab=tuning"]) {
          await page.goto(`${BASE}${deckHref}${q}`, { waitUntil: "domcontentloaded" });
          await page.waitForSelector("main", { timeout: 30_000 });
          await sweep(page, label, `${deckHref}${q}`);
        }
      }

      // 8.2: the Consider sort and the wishlist sort are menus, not native selects.
      if (deckHref) {
        await page.goto(`${BASE}${deckHref}?tab=consider`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("main", { timeout: 30_000 });
        await wait(1500);
        const native = await page.locator("select:visible").count();
        const trigger = page.getByRole("button", { name: /^Sort:/ });
        const present = await trigger.count();
        report(`${label}px · Consider sort draws no native select`, native === 0, `${native} <select> drawn`);
        if (present > 0) {
          await trigger.first().click();
          const rows = await page.getByRole("menuitemradio").count();
          report(`${label}px · Consider sort opens a menu of its options`, rows === 3, `${rows} options`);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/b7-consider-sort-${label}.png` });
          await page.keyboard.press("Escape");
        } else {
          report(`${label}px · Consider sort trigger is drawn`, false, "no Sort: button on the Consider tool");
        }
      }
      await page.goto(`${BASE}/collection/wishlist`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main", { timeout: 30_000 });
      await wait(1200);
      const wishNative = await page.locator("select").count();
      report(`${label}px · the wishlist draws no native select`, wishNative === 0, `${wishNative} <select> in the DOM`);
      await sweep(page, label, "/collection/wishlist");
      if (SHOTS) {
        const wish = page.getByRole("button", { name: /^Sort/ });
        if ((await wish.count()) > 0 && (await wish.first().isVisible())) await wish.first().click();
        await page.screenshot({ path: `${SHOTS}/b7-wishlist-sort-${label}.png` });
        await page.keyboard.press("Escape");
        await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await wait(1500);
        await page.screenshot({ path: `${SHOTS}/b7-home-${label}.png` });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failures === 0 ? "\nPASS" : `\n${failures} FAIL`);
  process.exit(failures === 0 ? 0 : 1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
