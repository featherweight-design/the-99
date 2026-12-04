// Equal-width chips in the phone Filters drawer, pressed for real at 320, 360 and 390.
//
// Handoff `design/design_handoff_the99_equal_width_chips/` (EW1, EW3, EW4): every chip group in a
// drawer is a two-column grid, every chip in it the same width, a group of one spans the row, and the
// chip stays 44px tall. Each group carries a `data-chip-row` marker, so the probe measures the groups
// the drawer actually drew rather than a selector it guessed.
//
// Surfaces, each reached by pressing its own Filters trigger: Collection (Type, Availability),
// Commanders Discover (Themes, Theme match, Colour match), a Set page (Rarity, Ownership) and Decks
// (Status, Deck state, Last played). The Spares drawer needs a friend with spares, so it is read only
// when PROBE_FRIEND is set to that friend's public id.
//
// Red with the fix reverted, green with it. Read only; point it at `local-dev`:
//   PROBE_BASE=http://localhost:3000 node scripts/probe-equal-chips.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage, settled } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const FRIEND = process.env.PROBE_FRIEND;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const WIDTHS = process.env.PROBE_WIDTHS ? process.env.PROBE_WIDTHS.split(',').map(Number) : [320, 360, 390];
const GAP = 8;
// PROBE_SHOTS=<dir> saves each opened drawer, for the contact sheet.
const SHOTS = process.env.PROBE_SHOTS;
let failures = 0;

function report(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${ok ? "" : `: ${detail}`}`);
  if (!ok) failures += 1;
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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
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
}

// Every `data-chip-row` group inside the dialog, with each chip's box and its label/count parts.
async function readRows(dialog) {
  return dialog.evaluate((root) =>
    [...root.querySelectorAll("[data-chip-row]")].map((row) => {
      const box = row.getBoundingClientRect();
      const chips = [...row.children].map((c) => {
        const r = c.getBoundingClientRect();
        return { left: r.left, width: r.width, height: r.height, text: (c.textContent ?? "").trim() };
      });
      return { name: row.getAttribute("data-chip-row"), left: box.left, width: box.width, chips };
    }),
  );
}

function checkRows(where, rows, expect) {
  for (const name of expect) {
    const row = rows.find((r) => r.name === name);
    if (!row) {
      report(`${where} ${name}: group drawn`, false, "no data-chip-row group in the drawer");
      continue;
    }
    const { chips } = row;
    if (chips.length === 0) {
      report(`${where} ${name}: has chips`, false, "empty");
      continue;
    }
    const lefts = [...new Set(chips.map((c) => Math.round(c.left)))];
    report(`${where} ${name}: at most two columns`, lefts.length <= 2, `lefts ${lefts.join(",")}`);
    const half = (row.width - GAP) / 2;
    const widths = chips.map((c) => Math.round(c.width * 10) / 10);
    // A group of one spans the row; otherwise every chip is half the row, so no chip is wider than another.
    const want = chips.length === 1 ? row.width : half;
    const equal = widths.every((w) => Math.abs(w - want) <= 1) || (chips.length % 2 === 1 && lastSpans(widths, half, row.width));
    report(`${where} ${name}: equal widths`, equal, `widths ${widths.join(",")}, want ${Math.round(want * 10) / 10}`);
    report(`${where} ${name}: 44px tall`, chips.every((c) => c.height >= 43.5), `heights ${chips.map((c) => Math.round(c.height)).join(",")}`);
  }
}

// An odd group may let its last chip span the row; every other chip is still half.
function lastSpans(widths, half, full) {
  const head = widths.slice(0, -1);
  const last = widths[widths.length - 1];
  return head.every((w) => Math.abs(w - half) <= 1) && (Math.abs(last - half) <= 1 || Math.abs(last - full) <= 1);
}

// The page's own Filters trigger, by its label: a page also carries Add cards, Folder and Sort
// triggers with the same `aria-haspopup`, and the first of them is not the drawer under test.
async function openFilters(page) {
  const trigger = onPage(page, 'button[aria-haspopup="dialog"]:visible').filter({ hasText: /^Filter|Filters/i }).first();
  const labelled = onPage(page, 'button[aria-haspopup="dialog"][aria-label^="Filter"]:visible').first();
  const button = (await labelled.count()) > 0 ? labelled : trigger;
  if ((await button.count()) === 0) return null;
  await button.click();
  const dialog = onPage(page, '[role="dialog"]').last();
  await dialog.waitFor({ state: "visible", timeout: 5_000 });
  return settled(dialog);
}

async function drawer(page, path, expect, where, prepare) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  if (prepare) await prepare(page);
  await page.waitForTimeout(800);
  const dialog = await openFilters(page);
  if (!dialog) {
    report(`${where}: Filters trigger found`, false, "no sheet trigger");
    return null;
  }
  await page.waitForTimeout(300);
  checkRows(where, await readRows(dialog), expect);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${where.replaceAll(" ", "-")}.png` });
  return dialog;
}

await clerkSetup();
const browser = await chromium.launch();
for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: 844 } });
  const page = await context.newPage();
  await signIn(page);
  console.log(`\n########## ${width}`);

  await drawer(page, "/collection", ["col-type", "col-avail"], `${width} Collection`);
  await drawer(page, "/commanders/discover", ["themes", "theme-match", "colour-match"], `${width} Discover`);
  await drawer(page, "/decks", ["deck-status", "deck-state", "deck-played"], `${width} Decks`);

  await page.goto(`${BASE}/collection/sets`, { waitUntil: "networkidle" });
  const href = await page.evaluate(() => document.querySelector('main a[href^="/collection/sets/"]')?.getAttribute("href") ?? null);
  if (!href) report(`${width} Set page: a set to open`, false, "no set link on /collection/sets");
  else await drawer(page, href, ["set-rarity", "set-own"], `${width} Set page`);

  if (FRIEND) await drawer(page, `/friends/${FRIEND}/spares`, ["spares-wanted", "spares-type"], `${width} Spares`);
  await context.close();
}
await browser.close();
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAIL`);
process.exit(failures === 0 ? 0 : 1);
