// Keyboard focus brings the phone's pinned deck-tabs bar back (walkthrough close-out D18), at 390x844 and 1300x900.
//
// WHY A BROWSER. On a phone the bar slides away while the reader scrolls down (`data-scrolled-away`); a keyboard user who
// then Tabs into it must not be focused on a control that sits off screen. That is focus plus scroll plus a transform,
// none of which jsdom has.
//
// IT WRITES: only the sign-in's About-gate clear (`user_prefs.about_version_seen`, raised never lowered); it reads a deck page. Point it at `local-dev`, never production.
//
//   PROBE_BASE=http://localhost:3713 node scripts/probe-builder-tabs-focus.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { PAGE } from "./lib/surface.mjs";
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
let where = "deck";
function report(label, ok, detail) {
  label = label.replace("px · ", `px ${where} · `);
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



async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const { label, viewport } of WIDTHS) {
      const ctx = await browser.newContext({ viewport });
      const page = await ctx.newPage();
      await signIn(page);
      const hrefs = await deckHrefs(page);
      let done = false;
      for (const href of hrefs.slice(0, 6)) {
        await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
        const bar = page.locator("[data-deck-tabs-bar]").first();
        await bar.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
        if ((await bar.count()) === 0) continue;
        // Scroll down in steps until the bar steps away (phone) or the page runs out.
        let away = false;
        // Past the bar's own place in the page, where it is stuck to the top: only there does "away" take it off screen.
        for (let i = 0; i < 24; i++) {
          await page.mouse.wheel(0, 420);
          await page.waitForTimeout(120);
          away = (await bar.getAttribute("data-scrolled-away")) !== null;
          if (away && (await bar.evaluate((el) => el.getBoundingClientRect().bottom)) <= 4) break;
          if (i > 3 && !away) break;
        }
        if (label === 1300) {
          // The hook runs at every width; `md:translate-y-0` is what keeps the desktop bar on screen.
          const y = await bar.evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
          report(`${label}px · the desktop bar stays pinned after scrolling down`, y > 4, `bar bottom at ${y}px`);
          done = true;
          break;
        }
        if (!away) continue;
        await page.waitForTimeout(450);
        const top = async () => bar.evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
        const hiddenBottom = await top();
        report(`${label}px · scrolling down slides the bar away`, hiddenBottom <= 4, `bar bottom at ${hiddenBottom}px`);
        // Tab until focus lands in the bar, as a keyboard user reaches it.
        await page.evaluate(() => { document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges(); });
        let inBar = false;
        for (let i = 0; i < 60 && !inBar; i++) {
          await page.keyboard.press("Tab");
          inBar = await bar.evaluate((el) => el.contains(document.activeElement));
        }
        await page.waitForTimeout(400);
        const shown = (await bar.getAttribute("data-scrolled-away")) === null;
        const bottom = await top();
        report(`${label}px · focus reached a control in the bar`, inBar, inBar ? "focused" : "never reached");
        report(`${label}px · focus brings the bar back`, inBar && shown && bottom > 4, `scrolled-away ${shown ? "cleared" : "still set"}, bar bottom at ${bottom}px`);
        done = true;
        break;
      }
      report(`${label}px · a deck with the tabs bar`, done, done ? "walked" : "none of the first 6 decks slid its bar away");
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
