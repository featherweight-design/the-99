// probe:deck-menu-sheet — the deck ⋯ menu is a bottom sheet on a phone, and every row in it can be reached.
//
// Decks addendum `addendum-phone-menu-sheet` (C1–C10): below 768px the tile's ⋯ and the deck page header's ⋯ open a
// modal bottom sheet, named by the deck, instead of the anchored dropdown. The dropdown it replaces hung from a ⋯ in
// the tile's corner and, at 360×740, ran its last rows (See it among your decks, Delete) past the fold or under the
// tab bar. At 768px and up the dropdown stays, in the same three groups (Q4).
//
// For each width (360×740, 390×844, 1300×900) and each surface (the first /decks tile, the deck page header):
//   - presses the ⋯ and finds what it opened;
//   - phone: a role=dialog with aria-modal, labelled by the deck's name, whose box meets the bottom of the window;
//     desktop: no dialog, the anchored panel the ⋯'s aria-controls names;
//   - reaches every row: scrolls it into view inside its scroller and asks what is painted at its centre, which must
//     be the row itself (not the tab bar, a fade or the page), with its centre inside the window;
//   - checks the groups' rules: one fewer than the groups drawn;
//   - on the tile, requires the See it among your decks and Delete rows, and on a phone width that Delete is the
//     last row;
//   - closes with Escape and checks focus is back on the ⋯.
// A run that reaches no rows FAILS, because it measured nothing.
//
// With the sheet reverted, every phone check fails: the ⋯ opens no dialog.
//
// Its one write is the About row `clearAboutSheet` sets for the account (every entry marked seen), which it leaves
// set. It presses no row. Point it at a dev server on `local-dev`, whose fixture account holds decks.
//
//   PROBE_BASE=http://localhost:3047 node scripts/probe-deck-menu-sheet.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const WIDTHS = [
  { label: "360", width: 360, height: 740, phone: true },
  { label: "390", width: 390, height: 844, phone: true },
  { label: "1300", width: 1300, height: 900, phone: false },
];
// `decksStatsCopy.menu.among` and `refreshCopy.decks.menu.delete`.
const AMONG = "See it among your decks";
const DELETE = "Delete";

let failures = 0;
let reached = 0;
function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " ok " : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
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
      } catch (e) {
        return String(e?.errors?.[0]?.longMessage ?? e);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(failure);
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}

/**
 * What the pressed ⋯ opened, read in the page: the element its aria-controls names, whether that is a modal dialog
 * and what labels it, its box, and every row in it with whether the row itself is painted at its centre once
 * scrolled into view. Rows are the menu's buttons and links, plus the Hidden by your rules block.
 */
const readMenu = (page, triggerName) =>
  page.evaluate(async (name) => {
    const trigger = [...document.querySelectorAll("button[aria-controls]")].find((b) => b.getAttribute("aria-label") === name);
    const id = trigger?.getAttribute("aria-controls");
    const box = id ? document.getElementById(id) : null;
    if (!box) return null;
    const labelId = box.getAttribute("aria-labelledby");
    const r = box.getBoundingClientRect();
    const rows = [...box.querySelectorAll("[data-menu-group] > *")];
    const out = [];
    for (const row of rows) {
      row.scrollIntoView({ block: "nearest" });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const t = row.getBoundingClientRect();
      const x = t.left + t.width / 2;
      const y = t.top + t.height / 2;
      const inWindow = x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;
      const hit = inWindow ? document.elementFromPoint(x, y) : null;
      out.push({ text: (row.textContent ?? "").trim().slice(0, 40), onTop: !!hit && row.contains(hit), inWindow });
    }
    return {
      role: box.getAttribute("role"),
      modal: box.getAttribute("aria-modal"),
      label: labelId ? document.getElementById(labelId)?.textContent?.trim() ?? null : null,
      bottom: Math.round(r.bottom),
      innerHeight: window.innerHeight,
      groups: box.querySelectorAll("[data-menu-group]").length,
      rules: box.querySelectorAll('[role="separator"]').length,
      rows: out,
    };
  }, triggerName);

async function check(page, w, surface, trigger, deckName, { tile }) {
  const name = await trigger.getAttribute("aria-label");
  await trigger.click();
  await page.waitForTimeout(400);
  const menu = await readMenu(page, name);
  const at = `${w.label} ${surface}`;
  if (!menu) {
    report(false, `${at}: the ⋯ opens what its aria-controls names`);
    return;
  }
  if (w.phone) {
    report(menu.role === "dialog" && menu.modal === "true", `${at}: a modal dialog`, `role=${menu.role} aria-modal=${menu.modal}`);
    report(menu.label === deckName, `${at}: named by the deck`, `label=${JSON.stringify(menu.label)}`);
    report(Math.abs(menu.bottom - menu.innerHeight) <= 1, `${at}: meets the window's bottom`, `bottom ${menu.bottom} of ${menu.innerHeight}`);
  } else {
    report(menu.role !== "dialog", `${at}: the anchored dropdown, not the sheet`, `role=${menu.role}`);
  }
  report(menu.groups > 0 && menu.rules === menu.groups - 1, `${at}: one rule between each group`, `${menu.groups} groups, ${menu.rules} rules`);
  const missed = menu.rows.filter((r) => !r.onTop || !r.inWindow);
  reached += menu.rows.length - missed.length;
  report(menu.rows.length > 0 && missed.length === 0, `${at}: every row reached`, `${menu.rows.length} rows${missed.length ? `; not reached: ${missed.map((m) => m.text).join(", ")}` : ""}`);
  const texts = menu.rows.map((r) => r.text);
  if (tile) report(texts.includes(AMONG), `${at}: ${AMONG} is a row`);
  report(texts.at(-1) === DELETE, `${at}: Delete is the last row`, `last: ${texts.at(-1)}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const back = await page.evaluate((n) => document.activeElement?.getAttribute("aria-label") === n, name);
  report(back, `${at}: Escape closes and focus is on the ⋯`);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const userId = await signIn(page);
  await clearAboutSheet(page, userId);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w.width, height: w.height });
    await page.goto(`${BASE}/decks?view=tiles`, { waitUntil: "networkidle" });
    const tileTrigger = page.locator('main li button[aria-label^="Actions for "]').first();
    await tileTrigger.waitFor({ state: "visible", timeout: 15_000 });
    const deckName = (await tileTrigger.getAttribute("aria-label")).replace(/^Actions for /, "");
    const href = await tileTrigger.evaluate((b) => b.closest("li")?.querySelector('a[href^="/decks/"]')?.getAttribute("href") ?? null);
    await check(page, w, "/decks tile", tileTrigger, deckName, { tile: true });

    const deckPath = href?.match(/^\/decks\/[^/?#]+/)?.[0];
    if (!deckPath) {
      report(false, `${w.label}: the first tile links to its deck`);
      continue;
    }
    await page.goto(`${BASE}${deckPath}`, { waitUntil: "networkidle" });
    const headerTrigger = page.locator(`button[aria-label="Actions for ${deckName}"]:visible`).first();
    await headerTrigger.waitFor({ state: "visible", timeout: 15_000 });
    await check(page, w, "deck header", headerTrigger, deckName, { tile: false });
  }
  report(reached > 0, "at least one row was reached", `${reached} reached`);
} catch (e) {
  failures += 1;
  console.log(`FAIL  run aborted — ${e?.stack ?? e}`);
} finally {
  await browser.close();
}
console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
