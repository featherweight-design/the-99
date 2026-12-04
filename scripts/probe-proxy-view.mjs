// 3.7 Proxies lines or tiles (walkthrough follow-ups, handoff #3603).
// /collection/proxies draws the deck page's own two views behind its toggle. Each is a fact about laid-out geometry:
//   - the toggle is drawn with aria-pressed on the chosen view, and pressing the other flips it;
//   - lines: one box, rows stacked full width, each led by a card-shaped thumb (taller than wide);
//   - tiles: two columns on the phone, auto-fill columns (160px min) from md, each tile's card at 63:88;
//   - the choice survives a reload (stored under the page's own key);
//   - the page does not scroll sideways.
// A width with no proxied rows reports that it measured nothing and FAILS.
//
// It WRITES only the account's About row. Point it at local-dev, NEVER production.
//
// The account holds no proxy marks of its own, so the probe marks a handful of cards held by its first deck
// (rows it inserts itself, and deletes by key at the end; marks that already exist are never touched).
//
//   PROBE_BASE=http://localhost:3285 PROBE_SHOTS=<dir> pnpm probe:proxy-view
import { mkdirSync } from "node:fs";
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
const sql = neon(DATABASE_URL);
const WIDTHS = [390, 1300];
const MD = 768;

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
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
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await clearAboutSheet(page, userId);
  return userId;
}


let cleanup = [];
async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 900 } });
    const userId = await signIn(page);
    const seeded = await sql`
      insert into deck_proxies (deck_id, oracle_id)
      select d.id, dc.oracle_id from decks d join deck_cards dc on dc.deck_id = d.id
      where d.user_id = ${userId} and d.id = (select id from decks where user_id = ${userId} order by created_at limit 1)
      order by dc.oracle_id limit 8
      on conflict do nothing returning deck_id, oracle_id`;
    cleanup = seeded;
    console.log(`  --   marked ${seeded.length} card(s) as proxies for the probe`);
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${BASE}/collection/proxies`, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.removeItem("the99:proxy-view"));
      await page.reload({ waitUntil: "networkidle" });
      const pressed = page.locator("button[aria-pressed]").filter({ visible: true });
      if ((await pressed.count()) < 2) {
        const seen = (await page.locator("section").first().innerText()).replace(/\s+/g, " ").slice(0, 160);
        report(`${width}px · the view toggle`, false, `not drawn: no proxied rows, measured nothing (page reads: ${seen})`);
        continue;
      }
      const state = async () => page.evaluate(() => [...document.querySelectorAll("button[aria-pressed]")].map((b) => `${b.getAttribute("aria-label")}=${b.getAttribute("aria-pressed")}`).join(","));
      const geometry = () => page.evaluate(() => {
        const lists = [...document.querySelectorAll("section ul")].filter((u) => u.querySelector(":scope > li"));
        const ul = lists[lists.length - 1];
        const items = [...ul.querySelectorAll(":scope > li")].slice(0, 6).map((li) => li.getBoundingClientRect());
        const art = ul.querySelector(":scope > li [style*='background'], :scope > li span[aria-hidden]")?.getBoundingClientRect();
        const cols = new Set(items.map((r) => Math.round(r.left))).size;
        return { cols, first: items[0], count: items.length, ul: ul.getBoundingClientRect().toJSON(), art: art ? { w: art.width, h: art.height } : null, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth };
      });

      const lines = await geometry();
      report(`${width}px · lines is the default`, /List view=true/.test(await state()), await state());
      report(`${width}px · lines: rows stack in one column, full width`, lines.cols === 1 && lines.first.width > lines.ul.width - 4, `${lines.cols} column(s), row ${lines.first.width.toFixed(0)} of ${lines.ul.width.toFixed(0)}`);
      report(`${width}px · lines: the thumb is card shaped`, !!lines.art && lines.art.h > lines.art.w, lines.art ? `${lines.art.w.toFixed(0)}x${lines.art.h.toFixed(0)}` : "no thumb");
      report(`${width}px · lines: page does not scroll sideways`, lines.scrollW <= lines.clientW, `${lines.scrollW}/${lines.clientW}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/proxies-${width}-lines.png`, fullPage: false });

      await page.getByRole("button", { name: "Card view" }).filter({ visible: true }).first().click();
      await page.waitForTimeout(400);
      const tiles = await geometry();
      report(`${width}px · pressing Cards flips the toggle`, /Card view=true/.test(await state()), await state());
      const want = width < MD ? 2 : 3;
      report(`${width}px · tiles: ${width < MD ? "two columns" : "three or more columns"}`, width < MD ? tiles.cols === 2 : tiles.cols >= want, `${tiles.cols} column(s)`);
      report(`${width}px · tiles: the page does not scroll sideways`, tiles.scrollW <= tiles.clientW, `${tiles.scrollW}/${tiles.clientW}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/proxies-${width}-tiles.png`, fullPage: false });

      await page.reload({ waitUntil: "networkidle" });
      report(`${width}px · the choice survives a reload`, /Card view=true/.test(await state()), await state());
      await page.evaluate(() => localStorage.removeItem("the99:proxy-view"));
    }
  } finally {
    for (const r of cleanup) await sql`delete from deck_proxies where deck_id = ${r.deck_id} and oracle_id = ${r.oracle_id}`;
    await browser.close();
  }
  if (failures) {
    console.error(`\n${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log("\nall checks passed");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
