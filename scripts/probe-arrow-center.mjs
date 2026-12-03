// probe:arrow-center — every forward arrow (ArrowLabel / ARROW_CLASS) is vertically centred on its label, at 390 and 1300.
//
// The arrow is drawn 1.25em beside its label (ARROW_CLASS, src/components/ui/chevron.tsx). Its INK centre (where the
// shaft sits, read from the font that draws it) must land within 1px of the centre of the label's own text box, read
// off the last label character's Range rect. Hugh (2026-11-30): "Continue to import →" read bottom-aligned; the old
// ARROW_CLASS nudged the glyph down 0.08em, which put its ink ~2px under the label's centre. The sweep covers both
// layouts the arrow lives in: inline after text (ArrowLabel), and a flex item in an `inline-flex items-center` row
// (the About tool cards), where `vertical-align` does nothing.
//
// Two walks:
// Each walk runs at 375, 390 and 1300.
//   1. IMPORT, as its OWN dev-instance user (IMPORT_EMAIL, default issues-polish-probe+clerk_test@the99.app): uploads
//      a ~200-name CSV on Home and measures "Continue to import →" on the review screen. It writes only rows keyed to
//      that user's id (csv_uploads, collection_items), removed in a `finally`, and refuses production and staging by
//      neon.branch_id. Point it at local-dev.
//   2. SWEEP, read-only, as the local-dev audit user (SWEEP_EMAIL, default alpha-test+clerk_test@the99.app): ROUTES,
//      plus the first deck linked from /decks. Each must show at least one forward arrow,
//      or the probe is measuring nothing. Every arrow must also sit on its label's line: an arrow that wrapped onto
//      a line of its own fails (Hugh, 2026-11-30), and at 375 and 390 the deck's role counter "… consider →" must measure,
//      which is the cell where it wrapped.
//
//   PROBE_BASE=http://localhost:3341 pnpm probe:arrow-center
//   PROBE_SHOTS=<dir> also photographs "Continue to import" at each width.
//
// MUTATION: restore `text-[1.25em] leading-none align-[-0.08em]` as ARROW_CLASS; every arrow measures 2 to 3px low.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";

const { DATABASE_URL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);
const SWEEP_EMAIL = process.env.SWEEP_EMAIL ?? "alpha-test+clerk_test@the99.app";
const IMPORT_EMAIL = process.env.IMPORT_EMAIL ?? "issues-polish-probe+clerk_test@the99.app";
// cleanup() deletes the import user's whole collection: only a probe-owned address may be pointed at.
if (!IMPORT_EMAIL.startsWith("issues-polish-probe")) {
  console.error("IMPORT_EMAIL must start with issues-polish-probe: this probe clears that user's collection.");
  process.exit(2);
}
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
// A folder: each width also photographs the Continue button (the contact sheet cannot reach it without an upload).
const SHOTS = process.env.PROBE_SHOTS;
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
const sql = neon(DATABASE_URL);
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
const TOLERANCE = 1;

const VIEWPORTS = [
  // 375 is the narrowest phone the deck's role counters must fit, arrow and all.
  { tag: "375", width: 375, height: 812 },
  { tag: "390", width: 390, height: 844 },
  { tag: "1300", width: 1300, height: 900 },
];
const ROUTES = (process.env.ROUTES ?? "/decks/new,/decks/import,/about,/about/decks,/about/collection").split(",");
// [list page, link pattern, name]: the first matching link on the list page is swept too.
const LINKED = [
  ["/decks", /^\/decks\/[0-9a-f-]{36}$/, "/decks/<first deck>"],
];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " PASS " : " FAIL "} ${name}${detail ? `  (${detail})` : ""}`);
}

async function signIn(page, email) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const result = await page.evaluate(async (address) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: address });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return { error: `sign-in status: ${attempt.status}` };
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return { userId: window.Clerk.user?.id };
    } catch (error) {
      return { error: error?.errors?.[0]?.longMessage ?? String(error) };
    }
  }, email);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

/**
 * Every visible forward arrow drawn as its own glyph inside a link or button: the arrow's ink centre against the
 * centre of the label text just before it. `scope` limits the walk to one element when given.
 */
function measureArrows(scope) {
  const ctx = document.createElement("canvas").getContext("2d");
  const metrics = (el, text) => {
    const cs = getComputedStyle(el);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    return ctx.measureText(text);
  };
  const root = scope ?? document.body;
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if ((node.textContent ?? "").trim() !== "→") continue;
    const el = node.parentElement;
    const control = el?.closest("a,button");
    if (!control || el.getClientRects().length === 0 || getComputedStyle(el).visibility === "hidden") continue;
    // The label: the last non-empty text node before the arrow inside the control.
    const inner = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    let t;
    let label = null;
    while ((t = inner.nextNode()) && t !== node) if (/\S/.test(t.textContent ?? "")) label = t;
    if (!label) continue;
    // Text boxes, read off Range rects: a text run's rect is its font's content area (ascent over descent), whatever
    // box the element around it draws (a flex item's span is as tall as its line-height, not its glyphs).
    const charRect = (text, at) => {
      const range = document.createRange();
      range.setStart(text, at);
      range.setEnd(text, at + 1);
      return range.getBoundingClientRect();
    };
    const lastChar = (label.textContent ?? "").trimEnd().length - 1;
    // Inline, the arrow sits on its label's last line, so it centres on the last character. A flex-item arrow
    // (blockified, `items-center`) centres on the whole label block, which may run to two lines.
    const inline = getComputedStyle(el).display === "inline";
    const whole = document.createRange();
    whole.selectNodeContents(label);
    const lr = inline ? charRect(label, lastChar) : whole.getBoundingClientRect();
    const ar = charRect(node, (node.textContent ?? "").indexOf("→"));
    if (lr.height === 0 || ar.height === 0) continue;
    // An arrow that wrapped onto its own line has no label beside it to centre on: a failure, not a measurement.
    const text = (control.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    const arrowMid = (ar.top + ar.bottom) / 2;
    if (arrowMid < lr.top || arrowMid > lr.bottom) {
      out.push({ text, wrapped: true });
      continue;
    }
    const m = metrics(el, "→");
    const baseline = ar.top + m.fontBoundingBoxAscent;
    const ink = baseline - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    // The label's VISUAL centre, not its text box's: a mixed-case label's mass sits on the x-height, so the midline of
    // the lowercase body (baseline minus half the x-height) is where the eye centres the arrow. The text box's centre
    // sits above it by (ascent - descent) / 2 - xHeight / 2, which read as "too high" on Help me choose and Browse
    // precons (Hugh, third report, 2026-12-03).
    const lm = metrics(label.parentElement, "x");
    const boxCentre = (lr.top + lr.bottom) / 2;
    const labelCentre = boxCentre + ((lm.fontBoundingBoxAscent - lm.fontBoundingBoxDescent) / 2 - lm.actualBoundingBoxAscent / 2);
    out.push({
      text,
      font: getComputedStyle(el).fontFamily.split(",")[0].replace(/"/g, ""),
      display: getComputedStyle(el).display,
      px: parseFloat(getComputedStyle(el).fontSize),
      delta: ink - labelCentre,
      // Kept on its word's line, the arrow must still fit its control: a nowrap run can push past a narrow cell.
      // Ink, not the advance, against the inside of the control's border.
      spill: ar.left + m.actualBoundingBoxRight
        - (control.getBoundingClientRect().right - parseFloat(getComputedStyle(control).borderRightWidth)),
    });
  }
  return out;
}

/**
 * The arrow never wraps alone, however narrow its control: squeeze each control holding an inline arrow to 1px wide,
 * so its label breaks at every opportunity it has, and read whether the arrow still shares a line with the character
 * before it. A layout check at the page's own width cannot see this where the label happens to fit.
 */
function squeezeArrows() {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const arrows = [];
  let node;
  while ((node = walker.nextNode())) if ((node.textContent ?? "").trim() === "→") arrows.push(node);
  const rect = (text, at) => {
    const range = document.createRange();
    range.setStart(text, at);
    range.setEnd(text, at + 1);
    return range.getBoundingClientRect();
  };
  for (const arrow of arrows) {
    const el = arrow.parentElement;
    const control = el?.closest("a,button");
    if (!control || el.getClientRects().length === 0 || getComputedStyle(el).display !== "inline") continue;
    const inner = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    let t;
    let label = null;
    while ((t = inner.nextNode()) && t !== arrow) if (/\S/.test(t.textContent ?? "") && t.parentElement?.getClientRects().length) label = t;
    if (!label) continue;
    const saved = control.getAttribute("style");
    control.style.width = "1px";
    control.style.minWidth = "0";
    control.style.maxWidth = "1px";
    const lr = rect(label, (label.textContent ?? "").trimEnd().length - 1);
    const ar = rect(arrow, (arrow.textContent ?? "").indexOf("→"));
    const mid = (ar.top + ar.bottom) / 2;
    out.push({ text: (control.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40), alone: mid < lr.top || mid > lr.bottom });
    if (saved === null) control.removeAttribute("style");
    else control.setAttribute("style", saved);
  }
  return out;
}

function check(arrows, where, expect = 1) {
  // Only an arrow beside its label counts: a route whose every arrow wrapped would otherwise pass unmeasured.
  const measured = arrows.filter((a) => !a.wrapped).length;
  report(measured >= expect, `${where}: shows a forward arrow`, `${measured} measured, ${arrows.length - measured} wrapped`);
  for (const a of arrows) {
    if (a.wrapped) {
      report(false, `${where}: "${a.text}" arrow stays on its label's line`, "wrapped onto a line of its own");
      continue;
    }
    report(a.spill <= 0, `${where}: "${a.text}" arrow stays inside its control`, `${a.spill > 0 ? "+" : ""}${a.spill.toFixed(2)}px past its right edge`);
    report(Math.abs(a.delta) <= TOLERANCE, `${where}: "${a.text}" arrow centred on its label`, `ink centre ${a.delta >= 0 ? "+" : ""}${a.delta.toFixed(2)}px, ${a.font} ${a.px}px ${a.display}`);
  }
}

async function settle(page) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(1500);
}

async function sweep(browser, vp) {
  console.log(`\n── sweep @${vp.tag}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 500, reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    await signIn(page, SWEEP_EMAIL);
    // Surfaces reached through a list: the first link of each kind, found on the page so no id is pinned here.
    const linked = [];
    for (const [list, pattern, name] of LINKED) {
      await page.goto(`${BASE}${list}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      const href = await page.evaluate(
        (source) => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).find((h) => new RegExp(source).test(h)),
        pattern.source,
      );
      if (href) linked.push([href, name]);
      else report(false, `${name} @${vp.tag}: found a link to it on ${list}`);
    }
    const routes = [...ROUTES.map((path) => [path, path]), ...linked];
    for (const [path, name] of routes) {
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      await settle(page);
      const arrows = await page.evaluate(measureArrows, null);
      check(arrows, `${name} @${vp.tag}`);
      for (const a of await page.evaluate(squeezeArrows)) {
        report(!a.alone, `${name} @${vp.tag}: "${a.text}" arrow keeps its word when squeezed`, a.alone ? "wrapped onto a line of its own" : "");
      }
      if (vp.width < 768 && name === "/decks/<first deck>") {
        // The cell Hugh saw wrap: the role counter's "consider →" at phone width.
        const consider = arrows.filter((a) => /consider/i.test(a.text));
        report(consider.length > 0 && consider.every((a) => !a.wrapped), `${name} @${vp.tag}: "consider" and its arrow share a line`, `${consider.length} found, ${consider.filter((a) => a.wrapped).length} wrapped`);
      }
    }
  } finally {
    await context.close();
  }
}

function csvFixture(names) {
  const quote = (s) => `"${s.replaceAll('"', '""')}"`;
  const lines = ["Name,Quantity", ...names.map((name) => `${quote(name)},1`)];
  const file = join(mkdtempSync(join(tmpdir(), "probe-arrow-center-")), "collection.csv");
  writeFileSync(file, lines.join("\n"));
  return file;
}

async function cleanup(userId) {
  if (!userId) return;
  await sql`delete from collection_items where user_id = ${userId}`;
  await sql`delete from csv_uploads where user_id = ${userId}`;
}

async function importWalk(browser, vp, csvPath) {
  console.log(`\n── import @${vp.tag}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 500, reducedMotion: "reduce" });
  const page = await context.newPage();
  let userId;
  try {
    userId = await signIn(page, IMPORT_EMAIL);
    await cleanup(userId);
    await clearAboutSheet(page, userId);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await onPageRole(page, "button", "Upload a CSV").waitFor();
    await onPage(page, "input[aria-label='Upload collection CSV']").setInputFiles(csvPath);
    const button = onPageRole(page, "button", /^Continue to import/);
    await button.waitFor({ timeout: 60_000 });
    await settle(page);
    check(await button.evaluate(measureArrows), `review screen "Continue to import" @${vp.tag}`);
    if (SHOTS) {
      await page.keyboard.press("Escape");
      await button.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: join(SHOTS, `continue-to-import-${vp.tag}.png`) });
      await button.screenshot({ path: join(SHOTS, `continue-to-import-${vp.tag}-button.png`) });
    }
  } finally {
    await cleanup(userId);
    await context.close();
  }
}

async function main() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
    throw new Error(`probe:arrow-center refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev.`);
  }
  const names = (await sql`select name from cards where name not like '%//%' order by name limit 200`).map((r) => r.name);
  const csvPath = csvFixture(names);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) {
      await importWalk(browser, vp, csvPath);
      await sweep(browser, vp);
    }
  } finally {
    await browser.close();
  }
  console.log(failures ? `\narrow-center probe: ${failures} check(s) failed.` : "\narrow-center probe: all checks passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
