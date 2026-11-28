// pnpm probe:tuning-intro (run: tsx scripts/probe-tuning-intro.mts): the Tuning intro (handoff
// `design_handoff_the99_tuning_hub/addendum-intro`, R5c), in a real browser against a real database. At 390 and 1300,
// with the reader's `user_prefs.tuning_intro_seen_at` reset to null first, on one of the reader's decks (`PROBE_DECK`,
// else the first by name) at `?tab=tuning`:
//   1. the landing draws the intro open, above the deck's strategy, with four steps and at most one Next;
//   2. `Choose ↓` / `Change ↓` lands focus on the strategy heading, in view and clear of the phone's tab bar;
//   3. `Tools ↓` lands focus on the tools heading the same way (skipped when a run makes it `History ›`);
//   4. Hide folds it to one line naming a step and writes the mark; a tab round trip and a reload keep it folded; the
//      folded press opens it;
//   5. `Log a game ›` opens the Games tab with its log form open;
//   6. no horizontal overflow. Shots per width.
// Writes: the reader's own `tuning_intro_seen_at` (reset to null before each width and in a finally). SCRATCH BRANCH
// ONLY: refused on production, staging and local-dev by `neon.branch_id`. Fails on main, where no intro draws.
//   TUNING_INTRO_PROBE_URL=<scratch branch URL> TUNING_INTRO_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3258 \
//     E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_SHOTS=<dir> tsx scripts/probe-tuning-intro.mts
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Locator, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { onPage } from "./lib/surface.mjs";
import { mkdirSync } from "node:fs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? "/private/tmp/claude-501/tuning-intro";
const BRANCH = process.env.TUNING_INTRO_PROBE_BRANCH;
const url = process.env.TUNING_INTRO_PROBE_URL;
if (!url || !BRANCH) throw new Error("probe:tuning-intro: set TUNING_INTRO_PROBE_URL and TUNING_INTRO_PROBE_BRANCH");
assertScratchBranch(BRANCH, "probe:tuning-intro");
process.env.DATABASE_URL = url; // `src/db` reads it at import time, after `env.mjs` loaded `.env`.
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = [
  { label: "390", width: 390, height: 844, phone: true },
  { label: "1300", width: 1300, height: 900, phone: false },
] as const;

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page: Page): Promise<string> {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as any).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = (window as any).Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await (window as any).Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const id = await page.evaluate(() => (window as any).Clerk.user?.id as string | undefined);
  if (!id) throw new Error("no Clerk user id after sign-in");
  return id;
}

/** One real press at the element's centre: a tap on the phone, a click on desktop. */
async function press(page: Page, target: Locator, phone: boolean) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("press: no box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (phone) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

/** Where an element sits against the viewport, less any fixed bar along the bottom (the phone's tab bar). */
async function landing(page: Page, id: string) {
  return page.evaluate((target) => {
    const el = document.getElementById(target);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    let floor = window.innerHeight;
    for (const n of document.querySelectorAll("body *")) {
      const s = getComputedStyle(n);
      if (s.position !== "fixed" || s.display === "none" || s.visibility === "hidden") continue;
      const b = n.getBoundingClientRect();
      if (b.height > 0 && b.height < window.innerHeight / 3 && b.bottom >= window.innerHeight - 1 && b.width > window.innerWidth / 2) {
        floor = Math.min(floor, b.top);
      }
    }
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), floor: Math.round(floor), focused: document.activeElement === el };
  }, id);
}

async function main() {
  const { db } = await import("../src/db");
  const { sql } = await import("drizzle-orm");
  const { rows: who } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
  if (who[0]?.b !== BRANCH) throw new Error(`database reports ${who[0]?.b}, not ${BRANCH}; nothing written`);
  const reset = (id: string) => db.execute(sql`update user_prefs set tuning_intro_seen_at = null where user_id = ${id}`);
  const mark = async (id: string) => {
    const { rows } = await db.execute<{ at: string | null }>(sql`select tuning_intro_seen_at as at from user_prefs where user_id = ${id}`);
    return rows[0]?.at ?? null;
  };

  const browser = await chromium.launch();
  let viewer: string | null = null;
  try {
    await clerkSetup();
    for (const vp of VIEWPORTS) {
      console.log(`\n== ${vp.label}`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.phone,
        hasTouch: vp.phone,
        serviceWorkers: "block",
      });
      const page = await context.newPage();
      viewer = await signIn(page);
      const deck =
        process.env.PROBE_DECK ??
        (await db.execute<{ id: string }>(sql`select id from decks where user_id = ${viewer} order by name limit 1`)).rows[0]?.id;
      if (!deck) throw new Error("the reader has no deck");
      await reset(viewer);

      await page.goto(`${BASE}/decks/${deck}?tab=tuning`, { waitUntil: "domcontentloaded" });
      const open = onPage(page, '[data-tuning-intro="open"]').first();
      await open.waitFor({ state: "visible", timeout: 60_000 });
      await page.waitForLoadState("load");
      await page.waitForTimeout(2500);
      check(`${vp.label} no mark: the intro draws open`, await open.isVisible());
      const steps = await open.evaluate((el: Element) =>
        [...el.querySelectorAll("[data-intro-step]")].map((s) => s.getAttribute("data-intro-state")),
      );
      check(`${vp.label} four steps, at most one Next`, steps.length === 4 && steps.filter((s: string | null) => s === "next").length <= 1, steps.join(","));
      const above = await page.evaluate(() => {
        const a = document.querySelector("main [data-tuning-intro]")?.getBoundingClientRect();
        const b = document.getElementById("deck-strategy-heading")?.getBoundingClientRect();
        return a ? (b ? a.top < b.top : "no strategy") : false;
      });
      check(`${vp.label} the intro sits above the strategy`, above !== false, String(above));
      await page.screenshot({ path: `${SHOTS}/open-${vp.label}.png`, fullPage: true });

      const jumps: [RegExp, string][] = [
        [/^(Choose|Change) ↓$/, "deck-strategy-heading"],
        [/^Tools ↓$/, "tuning-tools-head"],
      ];
      for (const [name, target] of jumps) {
        const jump = open.getByRole("button", { name });
        if ((await jump.count()) === 0) {
          console.log(`skip ${vp.label} ${name}: not drawn on this deck`);
          continue;
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        const box = await jump.boundingBox();
        check(`${vp.label} ${name} is at least 44px tall`, (box?.height ?? 0) >= 44, `${box?.height}`);
        await press(page, jump, vp.phone);
        await page.waitForTimeout(800);
        const at = await landing(page, target);
        check(`${vp.label} ${name} focuses #${target}`, at?.focused === true, JSON.stringify(at));
        check(`${vp.label} ${name} lands in view, clear of any bottom bar`, !!at && at.top >= 0 && at.bottom <= at.floor, JSON.stringify(at));
      }

      const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      check(`${vp.label} no horizontal overflow`, sw[0] <= sw[1], `${sw[0]} vs ${sw[1]}`);

      await page.evaluate(() => window.scrollTo(0, 0));
      await press(page, open.getByRole("button", { name: /^Hide$/ }), vp.phone);
      const folded = onPage(page, '[data-tuning-intro="folded"]').first();
      await folded.waitFor({ state: "visible", timeout: 5_000 });
      const fbox = await folded.boundingBox();
      check(`${vp.label} Hide folds it to one line, at least 44px tall`, (fbox?.height ?? 0) >= 44, `${fbox?.height}`);
      const line = (await folded.innerText()).replace(/\s+/g, " ");
      check(`${vp.label} the folded line names a step or all four`, /Step [1-4] of 4:|All 4 steps done/.test(line), line);
      await page.waitForTimeout(1500);
      check(`${vp.label} Hide writes the mark`, (await mark(viewer)) != null);
      await page.screenshot({ path: `${SHOTS}/folded-${vp.label}.png` });

      // The hub remounts on a tab change; the fold is held by the shell, so a round trip keeps it.
      const tab = (view: string) => page.locator(`#tab-${view}`).first();
      await press(page, tab("deck"), vp.phone);
      await onPage(page, "[data-tuning-intro]").first().waitFor({ state: "detached", timeout: 10_000 });
      await press(page, tab("tuning"), vp.phone);
      await onPage(page, "[data-tuning-intro]").first().waitFor({ state: "visible", timeout: 10_000 });
      const back = await onPage(page, "[data-tuning-intro]").first().getAttribute("data-tuning-intro");
      check(`${vp.label} a tab round trip keeps it folded`, back === "folded", `state=${back}`);
      // Fold it again so the reload below starts from the folded state either way.
      if (back === "open") await press(page, open.getByRole("button", { name: /^Hide$/ }), vp.phone);
      await folded.waitFor({ state: "visible", timeout: 5_000 });

      await page.reload({ waitUntil: "domcontentloaded" });
      await folded.waitFor({ state: "visible", timeout: 60_000 });
      check(`${vp.label} a reload draws it folded`, (await onPage(page, '[data-tuning-intro="open"]').count()) === 0);
      // The folded line is server-drawn; wait for hydration before pressing it.
      await page.waitForLoadState("load");
      await page.waitForTimeout(1500);
      await press(page, folded, vp.phone);
      await open.waitFor({ state: "visible", timeout: 5_000 });
      check(`${vp.label} the folded press opens it again`, await open.isVisible());
      check(`${vp.label} opening it again leaves the mark set`, (await mark(viewer)) != null);

      await press(page, open.getByRole("button", { name: /^Log a game ›$/ }), vp.phone);
      const form = onPage(page, "[data-game-log-form]").first();
      const shown = await form.waitFor({ state: "visible", timeout: 10_000 }).then(
        () => true,
        () => false,
      );
      const gamesTab = await page.evaluate(
        () => [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map((t) => t.textContent?.trim() ?? "").join("|"),
      );
      check(`${vp.label} Log a game opens the Games tab with its log form open`, shown && /Games/.test(gamesTab), `form=${shown} tab=${gamesTab}`);
      await page.screenshot({ path: `${SHOTS}/log-${vp.label}.png` });
      await context.close();
    }
  } finally {
    if (viewer) await reset(viewer).catch((err) => console.error("cleanup: reset failed", err));
    await browser.close();
  }
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
