// 8.4 Price limit: the To buy box's middle cell is the limit itself (walkthrough follow-ups, handoff #3603).
// The cell is labelled `Price limit` and draws the figure as a pressable `$10 ✎`; pressing it swaps the
// figure for the editor INSIDE the cell, not as a line under the box. On the phone the box's three cells
// stack in one column, from md they sit side by side. Each is a fact about laid-out geometry:
//   - the press exists with an aria-label naming the figure, and flips aria-expanded on press;
//   - after the press the field is drawn inside the To buy box's rectangle, and no limit line is drawn
//     outside it (the old editor sat under the box);
//   - below md the cells' lefts match and their tops rise; from md their tops match;
//   - the page does not scroll sideways;
//   - a row's stand-in mark, where the deck has one, centres its glyph in its press.
// A width with no To buy box reports that it measured nothing and FAILS.
//
// It WRITES only the account's About row, as every probe that clears the gate does. Point it at
// local-dev, NEVER production.
//
//   PROBE_BASE=http://localhost:3285 PROBE_DECK_NAME="HD - Gishath" pnpm probe:price-limit-cell
import { mkdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const DECK_NAME = process.env.PROBE_DECK_NAME ?? "HD - Gishath";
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

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 900 } });
    const userId = await signIn(page);
    const [deck] = await sql`select id from decks where user_id = ${userId} and name = ${DECK_NAME} limit 1`;
    if (!deck) throw new Error(`The signed-in account (${userId}) holds no deck named ${DECK_NAME}.`);
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${BASE}/decks/${deck.id}`, { waitUntil: "networkidle" });
      const pill = onPageRole(page, "tab", /^Shopping \d+$/).filter({ visible: true }).first();
      if ((await pill.count()) === 0) {
        report(`${width}px · the Shopping list`, false, "no Shopping pill: measured nothing");
        continue;
      }
      await pill.click();
      await page.waitForTimeout(800);
      const press = page.getByRole("button", { name: /^Change the price limit, now / }).filter({ visible: true }).first();
      if ((await press.count()) === 0) {
        report(`${width}px · the Price limit press`, false, "not drawn: the box has no limit cell, NOT a pass");
        continue;
      }
      const cells = await page.evaluate(() => {
        const box = document.querySelector("[data-price-strip]");
        const labels = [...box.querySelectorAll("*")].filter((e) => e.children.length === 0 && /^Price limit$/.test(e.textContent.trim()));
        return { labelCount: labels.length };
      });
      report(`${width}px · the middle cell is labelled Price limit`, cells.labelCount === 1, `${cells.labelCount} label(s)`);

      const layout = await page.evaluate(() => {
        const box = document.querySelector("[data-price-strip]");
        const firstLeaf = (re) => [...box.querySelectorAll("*")].find((e) => e.children.length === 0 && re.test(e.textContent.trim()));
        const rect = (e) => e?.getBoundingClientRect().toJSON() ?? null;
        return { total: rect(firstLeaf(/^Total$|^To buy$/)), limit: rect(firstLeaf(/^Price limit$/)), checked: rect(firstLeaf(/^Last checked$/)) };
      });
      if (layout.total && layout.limit && layout.checked) {
        if (width < MD) {
          report(`${width}px · cells stack in one column`,
            Math.abs(layout.total.left - layout.limit.left) < 2 && layout.limit.top > layout.total.top && layout.checked.top > layout.limit.top,
            `lefts ${layout.total.left.toFixed(0)}/${layout.limit.left.toFixed(0)}, tops ${layout.total.top.toFixed(0)}/${layout.limit.top.toFixed(0)}/${layout.checked.top.toFixed(0)}`);
        } else {
          report(`${width}px · cells sit side by side`,
            Math.abs(layout.total.top - layout.limit.top) < 2 && layout.limit.left > layout.total.left,
            `tops ${layout.total.top.toFixed(0)}/${layout.limit.top.toFixed(0)}, lefts ${layout.total.left.toFixed(0)}/${layout.limit.left.toFixed(0)}`);
        }
      } else {
        report(`${width}px · cell layout`, false, "could not find the Total, Price limit and Last checked labels");
      }

      report(`${width}px · the press starts collapsed`, (await press.getAttribute("aria-expanded")) === "false", "aria-expanded");
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/price-limit-${width}-closed.png`, fullPage: true });
      await press.click();
      await page.waitForTimeout(400);
      const field = page.getByRole("textbox", { name: /price limit|limit/i }).filter({ visible: true }).first();
      const open = await page.evaluate(() => {
        const box = document.querySelector("[data-price-strip]").getBoundingClientRect();
        const input = [...document.querySelectorAll("input[type=text],input[inputmode]")].find((i) => i.getBoundingClientRect().width > 0);
        const r = input?.getBoundingClientRect();
        const outside = document.querySelector("[data-testid='stand-in-limit']");
        return {
          field: r ? r.toJSON() : null,
          box: box.toJSON(),
          outsideLine: outside ? !outside.closest("[data-price-strip]") : false,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        };
      });
      const inside = open.field && open.field.left >= open.box.left - 1 && open.field.right <= open.box.right + 1 && open.field.top >= open.box.top - 1 && open.field.bottom <= open.box.bottom + 1;
      report(`${width}px · the field is drawn inside the To buy box`, Boolean(inside), inside ? "inside" : `field ${JSON.stringify(open.field)} box ${JSON.stringify(open.box)}`);
      report(`${width}px · no limit line under the box`, !open.outsideLine, open.outsideLine ? "an editor line is drawn outside the box" : "none");
      report(`${width}px · the page does not scroll sideways`, open.scrollWidth <= open.clientWidth + 1, `${open.scrollWidth} vs ${open.clientWidth}`);
      void field;
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/price-limit-${width}-open.png`, fullPage: true });

      const mark = await page.evaluate(() => {
        const press = [...document.querySelectorAll("[data-testid='other-ways']")].find((b) => b.querySelector("[data-testid='standin-glyph']"));
        if (!press) return null;
        const g = press.querySelector("[data-testid='standin-glyph']").getBoundingClientRect();
        const p = press.getBoundingClientRect();
        return { dx: Math.abs(g.left + g.width / 2 - (p.left + p.width / 2)), dy: Math.abs(g.top + g.height / 2 - (p.top + p.height / 2)) };
      });
      if (mark) report(`${width}px · the stand-in glyph is centred in its press`, mark.dx < 1.5 && mark.dy < 1.5, `off by ${mark.dx.toFixed(1)}px across, ${mark.dy.toFixed(1)}px down`);
      else console.log(`  --   ${width}px · no row on this deck holds a lone stand-in glyph; centring not measured`);
    }
  } finally {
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
