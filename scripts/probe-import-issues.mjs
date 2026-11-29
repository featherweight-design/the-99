// probe:import-issues — the CSV review screen's issues entry and its "Continue to import" arrow, on a phone and desktop.
//
//   - pressing "View N issues" opens the inspector WITHOUT focusing its filter input (a focused input raises the
//     keyboard over the list on a phone), and the keyboard-raising element is not the active element;
//   - the trailing arrow on "Continue to import" is inked at least 1.2x the label size (it read small on a phone).
//
// FIXTURE. Signs in as its OWN dev-instance user (PROBE_EMAIL, default issues-polish-probe+clerk_test@the99.app, made
// by hand in Clerk's DEVELOPMENT instance) and uploads a CSV of ~200 real catalog names plus a few unknown names and
// one malformed row. It writes only rows keyed to that user's id (csv_uploads, collection_items), removed in a
// `finally`, and refuses production and staging by neon.branch_id. Point it at local-dev.
//
//   PROBE_BASE=http://localhost:3341 pnpm probe:import-issues
//   PROBE_SHOTS=<dir> also photographs each state.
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
const EMAIL = process.env.PROBE_EMAIL ?? "issues-polish-probe+clerk_test@the99.app";
// cleanup() deletes this user's whole collection: only a probe-owned address may be pointed at.
if (!EMAIL.startsWith("issues-polish-probe")) {
  console.error("PROBE_EMAIL must start with issues-polish-probe: this probe clears that user's collection.");
  process.exit(2);
}
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const sql = neon(DATABASE_URL);
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";

const VIEWPORTS = [
  { label: "phone 390x844", width: 390, height: 844, tag: "390" },
  { label: "desktop 1300x900", width: 1300, height: 900, tag: "1300" },
];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " PASS " : " FAIL "} ${name}${detail ? `  (${detail})` : ""}`);
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const result = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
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
  }, EMAIL);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

function csvFixture(names) {
  const quote = (s) => `"${s.replaceAll('"', '""')}"`;
  const lines = ["Name,Quantity"];
  for (const name of names) lines.push(`${quote(name)},1`);
  for (let i = 0; i < 2; i += 1) lines.push(`${quote(`Probe Nonexistent Card ${i}`)},1`);
  lines.push(`${quote(names[0])},x`);
  const file = join(mkdtempSync(join(tmpdir(), "probe-import-issues-")), "collection.csv");
  writeFileSync(file, lines.join("\n"));
  return file;
}

async function cleanup(userId) {
  if (!userId) return;
  await sql`delete from collection_items where user_id = ${userId}`;
  await sql`delete from csv_uploads where user_id = ${userId}`;
}

/** The trailing glyph of the primary button, read off the laid-out text: its box, and the button's own label size. */
async function arrowFacts(button) {
  return button.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    let last = null;
    while ((node = walker.nextNode())) if (node.textContent?.trim()) last = node;
    if (!last) return null;
    const text = last.textContent;
    const at = text.lastIndexOf("→");
    if (at < 0) return { glyph: false };
    const range = document.createRange();
    range.setStart(last, at);
    range.setEnd(last, at + 1);
    const box = range.getBoundingClientRect();
    const style = getComputedStyle(last.parentElement);
    // INK, not the advance: the glyph's painted width from the font that actually draws it.
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = ctx.measureText("→");
    const ink = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const label = getComputedStyle(el).fontSize;
    return { glyph: true, width: box.width, ink, labelPx: parseFloat(label), fontSize: style.fontSize };
  });
}

async function walk(browser, vp, csvPath) {
  console.log(`\n── ${vp.label}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 500 });
  const page = await context.newPage();
  const userId = await signIn(page);
  try {
    await cleanup(userId);
    await clearAboutSheet(page, userId);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await onPageRole(page, "button", "Upload a CSV").waitFor();
    await onPage(page, "input[aria-label='Upload collection CSV']").setInputFiles(csvPath);
    const view = onPageRole(page, "button", /^View [\d,]+ issues?$/);
    await view.waitFor({ timeout: 60_000 });
    // The first-run tour scrim sits over the page; Escape skips it.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `import-issues-${vp.tag}-entry.png`) });

    const button = onPageRole(page, "button", /^Continue to (import|replace)/);
    await button.waitFor();
    const arrow = await arrowFacts(button);
    console.log(`  arrow facts: ${JSON.stringify(arrow)}`);
    report(arrow?.glyph === true && arrow.ink >= arrow.labelPx * 1.2, "the Continue arrow is inked at least 1.2x the label size", arrow ? `${arrow.ink?.toFixed(1)}px ink vs ${arrow.labelPx}px label` : "no arrow");
    if (SHOTS) await button.screenshot({ path: join(SHOTS, `import-issues-${vp.tag}-continue.png`) });

    await view.click();
    const dialog = onPageRole(page, "dialog", "Import issues");
    await dialog.waitFor();
    await page.waitForTimeout(400);
    const active = await page.evaluate(() => {
      const el = document.activeElement;
      return { tag: el?.tagName ?? "", type: el?.getAttribute?.("type") ?? "", inDialog: !!el?.closest?.("[role='dialog']") };
    });
    report(active.tag !== "INPUT" && active.tag !== "TEXTAREA", "opening the issues list does not focus the filter", `${active.tag}${active.type ? `[${active.type}]` : ""}`);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `import-issues-${vp.tag}-open.png`) });

    // Keyboard still reachable by choice: a tap on the filter focuses it.
    await dialog.getByRole("textbox").first().click();
    const after = await page.evaluate(() => document.activeElement?.tagName ?? "");
    report(after === "INPUT", "the filter takes focus when the player taps it", after);
  } finally {
    await cleanup(userId);
    await context.close();
  }
}

async function main() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
    throw new Error(`probe:import-issues refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev.`);
  }
  const names = (await sql`select name from cards where name not like '%//%' order by name limit 200`).map((r) => r.name);
  const csvPath = csvFixture(names);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) await walk(browser, vp, csvPath);
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
