// probe:among-overlap — Decks > Stats, "This deck among yours": the rank and median never run over the strip (R1, handoff
// design_handoff_the99_among_card_overlap).
//
// Real browser, signed in as the audit account, at 390 and 1300, choosing every deck in the card's select in turn
// (the audit account has 21, so the tied ranks "tied 5th of 21" and "tied 20th of 21" and the two-line "median $1,389"
// all occur). Claims, per strip row of every deck:
//  (1) at 390 the rank and median lines stay inside their column: no line's left edge is left of the column's;
//  (2) no rank or median line overlaps the strip's chosen-value label or its two end figures;
//  (3) at 390 every row is at most 54 px tall (a wrapped row is ~53 px against the 52 px minimum);
//  (4) at 1300 nothing wraps (each line is one line tall) and every row stays at its 52 px minimum: desktop is unchanged.
//
// Mutation it fails: in src/components/decks/lineup/among-card.tsx put `whitespace-nowrap` back in place of `text-right` on
// the rank span: claims (1) and (2) fail at 390.
//
// Read-only. Needs the 21-deck audit account, which is local-dev as it stands: no scratch branch.
//
//   PROBE_BASE=http://localhost:3181 pnpm probe:among-overlap
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:among-overlap signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const WIDTHS = [
  { label: "phone 390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, phone: true },
  { label: "desktop 1300", viewport: { width: 1300, height: 900 }, phone: false },
];

let failures = 0;
function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " ok " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  await page.evaluate(async (email) => {
    const s = window.Clerk.client.signIn;
    let a = await s.create({ identifier: email });
    if (a.status !== "complete") {
      const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
      await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
      a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
    }
    if (a.status !== "complete") throw new Error(`sign-in status ${a.status}`);
    await window.Clerk.setActive({ session: a.createdSessionId });
  }, EMAIL);
  const state = await context.storageState();
  await context.close();
  return state;
}

// One measurement of every strip row on the card as drawn now: [{ key, h, lineH, outside, hits }].
const measure = (page) =>
  page.evaluate(() => {
    const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    return [...document.querySelectorAll('[data-stats-card="among"] [data-stats-strip]')].map((row) => {
      if (row.children.length !== 3) throw new Error(`strip row has ${row.children.length} children, expected label, strip, rank column`);
      const [, strip, col] = row.children;
      const colBox = col.getBoundingClientRect();
      const lines = [...col.children].filter((c) => !c.classList.contains("sr-only")).map((c) => ({ box: c.getBoundingClientRect(), text: c.textContent }));
      const marks = [...strip.querySelectorAll("span.font-mono")].map((s) => s.getBoundingClientRect());
      return {
        key: row.dataset.statsStrip,
        tied: lines.some((l) => /^tied/.test(l.text)),
        h: Math.round(row.getBoundingClientRect().height * 10) / 10,
        lineH: Math.max(...lines.map((l) => l.box.height)),
        outside: lines.filter((l) => l.box.left < colBox.left - 0.5).map((l) => l.text),
        hits: lines.filter((l) => marks.some((m) => hit(l.box, m))).map((l) => l.text),
      };
    });
  });

async function run(browser, state, w) {
  const context = await browser.newContext({ storageState: state, viewport: w.viewport, isMobile: w.isMobile, hasTouch: w.hasTouch });
  const page = await context.newPage();
  console.log(`\n${w.label}`);
  await page.goto(`${BASE}/decks?view=stats`, { waitUntil: "domcontentloaded" });
  const select = page.locator('[data-stats-card="among"] select');
  await select.waitFor({ timeout: 120_000 });
  const ids = await select.locator("option").evaluateAll((o) => o.map((x) => x.value));
  const bad = { outside: [], hits: [], tall: [], wrapped: [] };
  let rows = 0;
  let maxH = 0;
  let tied = 0;
  let tall = 0;
  for (const id of ids) {
    await select.selectOption(id);
    // The card has redrawn for this deck once the select shows it and two frames have painted.
    await page.waitForFunction((v) => document.querySelector('[data-stats-card="among"] select')?.value === v, id);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    for (const r of await measure(page)) {
      rows += 1;
      maxH = Math.max(maxH, r.h);
      if (r.tied) tied += 1;
      if (r.h > 52.5) tall += 1;
      const at = `${id.slice(0, 6)}/${r.key}`;
      if (r.outside.length) bad.outside.push(`${at} "${r.outside[0]}"`);
      if (r.hits.length) bad.hits.push(`${at} "${r.hits[0]}"`);
      if (w.phone && r.h > 54) bad.tall.push(`${at} ${r.h}`);
      if (!w.phone && (r.h > 52.5 || r.lineH > 20)) bad.wrapped.push(`${at} h${r.h} line${r.lineH}`);
    }
  }
  report(rows > 0, `${ids.length} decks, ${rows} strip rows measured`);
  if (w.phone) {
    // Without these the checks below could pass on a fixture that never drew the worst case.
    report(tied > 0 && tall > 0, "the fixture drew tied ranks and wrapped rows", `${tied} tied rows, ${tall} rows over 52 px`);
    report(bad.outside.length === 0, "every rank and median line stays inside its column", bad.outside.slice(0, 3).join("; ") || "none outside");
    report(bad.hits.length === 0, "no rank or median line overlaps a strip label or end figure", bad.hits.slice(0, 3).join("; ") || "no overlap");
    report(bad.tall.length === 0, "every row is at most 54 px tall", bad.tall.slice(0, 3).join("; ") || `tallest ${maxH}`);
  } else {
    report(bad.wrapped.length === 0 && bad.hits.length === 0, "desktop is unchanged: no wrap, rows at the 52 px minimum, no overlap", [...bad.wrapped, ...bad.hits].slice(0, 3).join("; ") || `tallest ${maxH}`);
  }
  await context.close();
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const state = await signIn(browser);
  for (const w of WIDTHS) await run(browser, state, w);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
