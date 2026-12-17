// The Analysis boxes and the reasoning modal's combo row (walkthrough 8.5, G-D), measured at 1300x900 and 390x844.
//
// WHY A BROWSER. Two properties are geometry: the Overview box and the bracket (verdict) box start on the SAME top
// edge at desktop, and the reasoning's "see the combo" is a full-width row under the pieces, not a small link.
// It finds a deck whose findings hold a two-card combo (the lean that once marked one retired with the Dec 14, 2026
// rules), and FAILS when none of the first twelve does.
//
// IT WRITES ONE ROW: `user_prefs.about_version_seen`, and clears then restores each opened deck's stored reading.
// Point it at `local-dev`, never production.
//
//   PROBE_BASE=http://localhost:3010 node scripts/probe-analysis-boxes.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertModelStandIn, pageGet } from "./lib/model-stand-in.mjs";
import { holdProfile } from "./lib/profile-hold.mjs";
import { onPage, onPageRole, PAGE } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "CLERK_SECRET_KEY",
  // Read only to clear the About gate. This probe writes nothing else.
  "DATABASE_URL",
]);
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];

let failures = 0;
/** Every deck whose stored reading this run cleared, and how to put it back. */
const held = new Map();
const heldSql = neon(DATABASE_URL);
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
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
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

  // CLEAR THE ABOUT GATE BEFORE ANY ROUTE IS ASKED FOR. Since #658 `proxy.ts` redirects a reader
  // below the current `ABOUT_VERSION` to `/about?next=…` — so a probe that navigates straight to
  // `/decks` scrapes the About page instead, and its specimen deck links then read as this
  // account's decks. The first run of this file did exactly that: it reported "no Analysis tab"
  // about `/decks/about-resume-edited`, a routing problem wearing a flag problem's clothes.
  //
  // Seeded rather than clicked through: the flag lives in `user_prefs` and this account may have
  // no row at all, so visiting the page does not write one. Left set afterwards on purpose —
  // "this account has seen the About page" is true once this ran.
  //
  // `greatest(...)`, which is what `lib/about/read.ts` itself writes. A bare assignment LOWERS
  // the stored value when this checkout is pinned behind the database's, putting the About page
  // back in front of a real reader on their next navigation.
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  await neon(DATABASE_URL)`
    insert into user_prefs (user_id, about_version_seen)
    values (${await page.evaluate(() => window.Clerk.user.id)}, ${version})
    on conflict (user_id) do update
      set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, await page.evaluate(() => window.Clerk.user.id));
}

/** Every deck on the account, asked of the page. */
async function deckHrefs(page) {
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  return page.evaluate((scope) => {
    const root = document.querySelector(scope);
    return [...new Set([...(root?.querySelectorAll("a[href^='/decks/']") ?? [])]
      .map((a) => a.getAttribute("href"))
      .filter((h) => h && h.split("/").length === 3 && /^[0-9a-f-]{36}$/.test(h.split("/")[2])))];
  }, PAGE);
}

/** Open the deck's Analysis tab by a PRESS — the tab is client state and has no address. */
async function openAnalysis(page, href) {
  // THE PRESS IS REQUIRED. The deck's stored reading is cleared first (held on disk, restored in
  // `run()`'s `finally`), so the only way to a reading is the press. A probe that fell back on a
  // stored reading stayed green through a renamed button and measured nothing.
  const deckId = href.split("/")[2];
  if (!held.has(deckId)) held.set(deckId, await holdProfile(heldSql, deckId));
  await heldSql`delete from deck_profiles where deck_id = ${deckId}::uuid`;
  await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
  const up = await page.waitForSelector(`${PAGE} [role="tablist"]`, { timeout: 20_000 })
    .then(() => true).catch(() => false);
  if (!up) return false;
  await page.waitForTimeout(500);
  const tab = onPageRole(page, "tab", /analysis/i);
  if ((await tab.count()) === 0) return false;
  await tab.first().click();
  // `Analyze` before a reading (PR B's label), `Re-analyze` on the banner over a stale one (C2).
  const invite = onPageRole(page, "button", /^Analyze$/);
  if (!report(`the Analyze press is on ${href}`, (await invite.count()) > 0, "none: the press was renamed or removed")) return false;
  await invite.first().click();
  return page.waitForSelector(`${PAGE} [data-testid="findings-block"]`, { timeout: 30_000 })
    .then(() => true).catch(() => false);
}

const hasCombo = (page) => onPageRole(page, "button", /two-card combos? in this deck/).count().then((n) => n > 0);

async function walk(page, label, width) {
  const phone = width < 768;
  if (!phone) {
    const tops = await page.evaluate((scope) => {
      const root = document.querySelector(scope);
      const verdict = root?.querySelector('[data-testid="verdict-cell"] > *');
      const overview = root?.querySelector('[data-testid="synopsis-overview"], [data-testid="overview-box"]');
      return { v: verdict ? Math.round(verdict.getBoundingClientRect().top) : null, o: overview ? Math.round(overview.getBoundingClientRect().top) : null };
    }, PAGE);
    if (tops.o === null) console.log("       (no Overview box on this reading; top-edge check skipped)");
    else report(`${label}px · the Overview and bracket boxes share a top edge`, tops.v === tops.o, `bracket ${tops.v}, overview ${tops.o}`);
  }
  await onPageRole(page, "button", /see the reasoning/).click();
  const modal = page.locator('[data-testid="receipt-modal"]');
  await modal.waitFor({ state: "visible", timeout: 5_000 });
  const row = modal.getByRole("button", { name: /see the combo/i }).first();
  const have = (await row.count()) > 0;
  if (report(`${label}px · the reasoning draws a "see the combo" row`, have, have ? "drawn" : "none: still a small link or removed")) {
    const [r, m] = await Promise.all([row.boundingBox(), modal.locator('[data-testid="reasoning-pieces"]').boundingBox()]);
    report(`${label}px · the row spans the pieces' width`, Math.abs(r.width - m.width) <= 2 && r.height >= 40, `row ${Math.round(r.width)}x${Math.round(r.height)}, pieces ${Math.round(m.width)}`);
  }
}

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const first = await browser.newContext({ viewport: WIDTHS[0].viewport });
    const scout = await first.newPage();
    await signIn(scout);
    await assertModelStandIn(BASE, ["synopsis"], { get: pageGet(scout) });
    let found = null;
    for (const candidate of (await deckHrefs(scout)).slice(0, 12)) {
      if ((await openAnalysis(scout, candidate)) && (await hasCombo(scout))) { found = candidate; break; }
    }
    await first.close();
    if (!report("a deck with a two-card combo", found !== null, found ?? "none of the first 12 decks has one")) return;
    for (const { label, viewport } of WIDTHS) {
      const ctx = await browser.newContext({ viewport });
      const p = await ctx.newPage();
      await signIn(p);
      if (report(`${label}px · the Analysis tab drew`, await openAnalysis(p, found), "pressed")) await walk(p, label, viewport.width);
      await ctx.close();
    }
  } finally {
    for (const [deckId, restore] of held) {
      await restore().catch((e) => report(`put back ${deckId}'s analysis`, false, e.message));
    }
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
