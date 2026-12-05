// The deck tabs bar stays stuck to the top while the page scrolls, at 390x844 and 1300x900 (Hugh, 2026-12-05).
//
// WHY A BROWSER. The bar used to slide away on a scroll down on a phone (walkthrough 8.1). Before it stuck it drew over the
// header chips, once stuck it left an empty band under the status bar, and a few px of scroll up brought it back. Sticky
// position, a transform and a real wheel scroll are none of them in jsdom. Fails with the hide-on-scroll restored.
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
        // The bar is never hidden, at either width: after every wheel step down it carries no transform, and once the page has
        // scrolled past its own place it sits at the top (under the returned header's room, `--header-offset`) with no gap.
        const state = () =>
          bar.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const offset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-offset")) || 0;
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), offset, transform: getComputedStyle(el).transform, hidden: el.hasAttribute("data-scrolled-away") };
          });
        // Where the bar sits in the page before anything scrolls: it is stuck only once the page has passed that.
        const barY = await bar.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
        let scrolled = false;
        let bad = "";
        for (let i = 0; i < 30; i++) {
          await page.mouse.wheel(0, 260);
          await page.waitForTimeout(450);
          const st = await state();
          const y = await page.evaluate(() => window.scrollY);
          // Never translated or hidden, stuck or not: the old hide drew the unstuck bar up over the header's content.
          if (st.transform !== "none" || st.hidden) bad = `step ${i} at ${y}px: ${JSON.stringify(st)}`;
          else if (y > barY + 40) {
            scrolled = true;
            if (st.bottom <= 4 || st.top > st.offset + 1) bad = `step ${i} at ${y}px: ${JSON.stringify(st)}`;
          }
          if (bad || (scrolled && y > barY + 900)) break;
        }
        if (!scrolled && !bad) continue;
        report(`${label}px · scrolling down keeps the bar stuck to the top, never translated or hidden`, !bad, bad || "stuck at every step");
        // A slight scroll up and down must not move it either (the old 6px slack flipped it on a thumb's jitter).
        for (const dy of [-10, 14, -8, 12]) {
          await page.mouse.wheel(0, dy);
          await page.waitForTimeout(250);
        }
        const jitter = await state();
        report(`${label}px · a few px of scroll up or down leaves the bar in place`, jitter.transform === "none" && jitter.bottom > 4 && jitter.top <= jitter.offset + 1, JSON.stringify(jitter));
        // Tab until focus lands in the bar, as a keyboard user reaches it.
        await page.evaluate(() => { document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges(); });
        let inBar = false;
        for (let i = 0; i < 60 && !inBar; i++) {
          await page.keyboard.press("Tab");
          inBar = await bar.evaluate((el) => el.contains(document.activeElement));
        }
        await page.waitForTimeout(400);
        const focused = await state();
        report(`${label}px · focus reached a control in the bar`, inBar, inBar ? "focused" : "never reached");
        report(`${label}px · the focused bar is on screen`, inBar && focused.bottom > 4, `bar bottom at ${focused.bottom}px`);
        done = true;
        break;
      }
      report(`${label}px · a deck with the tabs bar`, done, done ? "walked" : "none of the first 6 decks scrolled far enough");
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
