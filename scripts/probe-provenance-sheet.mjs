// The provenance sheet, "How we make these decisions" (walkthrough 8.5, G-E), pressed open at 1300x900 and 390x844.
//
// WHY A BROWSER. The sheet's shape is the property: a head and three groups, each input its own box with a FROM
// kicker, a MIGHT MISS well on every box with a known miss, a foot on the exact one, figures in mono ink, and a
// footer band at the end of the scrolling body. On `main` the sheet is one flat list of rows split by hairlines, so
// every check below that counts boxes, kickers or figure spans fails there and passes with the fix.
//
// IT WRITES ONE ROW: `user_prefs.about_version_seen`, and clears then restores the opened deck's stored reading.
// Point it at `local-dev`, never production. `SHOTS=<dir>` also saves a screenshot of the sheet at rest and scrolled.
//
//   PROBE_BASE=http://localhost:3010 SHOTS=/tmp/prov node scripts/probe-provenance-sheet.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertModelStandIn, pageGet } from "./lib/model-stand-in.mjs";
import { readFileSync, mkdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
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


const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

async function walk(page, label, width) {
  const phone = width < 768;
  await onPage(page, '[data-testid="provenance-opener"]').first().click();
  const modal = page.locator('[data-testid="receipt-modal"]');
  await modal.waitFor({ state: "visible", timeout: 5_000 });
  // The phone sheet slides up: measure it once it has landed.
  await page.waitForTimeout(900);
  const sheet = modal.locator('[data-testid="provenance"]');
  const count = (sel) => sheet.locator(sel).count();
  report(`${label}px · five input boxes`, (await count("[data-row]")) === 5, `${await count("[data-row]")} boxes`);
  const kickers = await sheet.getByText(/^From$/i).count();
  report(`${label}px · a FROM kicker on every box`, kickers === 5, `${kickers}`);
  const misses = await sheet.getByText(/^Might miss$/i).count();
  report(`${label}px · a MIGHT MISS kicker on every box with a known miss`, misses >= 3 && misses <= 4, `${misses}`);
  const gcMiss = await sheet.locator('[data-row="gameChangers"]').getByText(/^Might miss$/i).count();
  report(`${label}px · Game changers has no miss well`, gcMiss === 0, `${gcMiss}`);
  const figs = await count("span.font-mono");
  report(`${label}px · figures drawn in mono ink`, figs >= 4, `${figs} spans`);
  const dashed = await count(".border-dashed");
  report(`${label}px · a dashed well on the worked rows`, dashed >= 3, `${dashed}`);
  const box = await modal.boundingBox();
  const vp = page.viewportSize();
  report(`${label}px · the sheet sits inside the viewport`, box && box.x >= -1 && box.x + box.width <= vp.width + 1 && box.y >= -1 && box.y + box.height <= vp.height + 1, box ? `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}` : "no box");
  if (!phone && box) report(`${label}px · the sheet is 560 wide`, Math.abs(box.width - 560) <= 2, `${Math.round(box.width)}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/provenance-${label}-rest.png` });
  // The footer band is the end of the scrolling body: scroll the body to its end and the closing line shows.
  const why = sheet.locator("p").last();
  await why.scrollIntoViewIfNeeded();
  const w = await why.boundingBox();
  report(`${label}px · the closing line is reachable at the foot`, w && w.y + w.height <= vp.height + 1, w ? `bottom ${Math.round(w.y + w.height)} of ${vp.height}` : "none");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/provenance-${label}-foot.png` });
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
      if (await openAnalysis(scout, candidate)) { found = candidate; break; }
    }
    await first.close();
    if (!report("a deck whose Analysis tab drew", found !== null, found ?? "none of the first 12 decks")) return;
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
