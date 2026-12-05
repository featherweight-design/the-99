// probe:csv-flash — the first upload on a new account, pressed on a phone and a desktop.
//
// Walk 2026-11-29 (Hugh, first run on a phone): after picking the CSV there was no loading state, then the "Add your
// collection" step showed briefly and went away, and the file had to be picked again.
//
// What it measures, over the whole wait between the pick and the review:
//   - the step card is the SAME node from the pick to the review (a remount would replace it);
//   - the card is never seen without its upload controls once the file is picked, unless the review replaced them;
//   - a loading state is drawn from the moment the file is picked (the card holds an `aria-busy` group, and the upload button names
//     what it is doing), not only a dimmed button;
//   - the review opens and holds (`data-reviewing`), and the tour overlay does not take the card down.
//
// FIXTURE. The dedicated empty account on Clerk's development instance (`onboard-probe+clerk_test@the99.app`) with
// its tour unspent, as a brand-new account has it. It writes only that account's own rows (csv_uploads, collection_items,
// commander_scores, the tour stamp, About state), cleaned in a `finally`; it refuses staging and production.
//
//   PROBE_BASE=http://localhost:3347 PROBE_SHOTS=<dir> node scripts/probe-csv-flash.mjs
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertDisposableAccount, ONBOARD_PROBE_EMAIL } from "./lib/probe-account.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { DATABASE_URL } = requireEnv(["DATABASE_URL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const sql = neon(DATABASE_URL);
const REFUSED = new Set(["br-polished-pond-a6e63y0b", "br-noisy-violet-a6vw4ess"]);
const VIEWPORTS = [
  { label: "phone 390x844", width: 390, height: 844, phone: true },
  { label: "desktop 1300x900", width: 1300, height: 900, phone: false },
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
  }, ONBOARD_PROBE_EMAIL);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
  return result.userId;
}

function csvFixture(names) {
  const quote = (s) => `"${s.replaceAll('"', '""')}"`;
  const lines = ["Name,Quantity", ...names.map((n) => `${quote(n)},1`)];
  const file = join(tmpdir(), `probe-csv-flash-${process.pid}.csv`);
  writeFileSync(file, lines.join("\n"));
  return file;
}

async function cleanup(userId) {
  await assertDisposableAccount(sql, { email: ONBOARD_PROBE_EMAIL, userId, what: "probe:csv-flash" });
  await sql`delete from collection_items where user_id = ${userId}`;
  await sql`delete from csv_uploads where user_id = ${userId}`;
  await sql`delete from commander_scores where user_id = ${userId}`;
}

/** In the page: samples the step card every 40ms into `window.__flash`, and stamps the first node it sees. */
function installSampler() {
  window.__flash = { samples: [], t0: performance.now() };
  let first = null;
  setInterval(() => {
    const card = document.querySelector("[data-step1-card]");
    if (card && !first) first = card;
    const input = document.querySelector("input[aria-label='Upload collection CSV']");
    const upload = [...document.querySelectorAll("button")].find((b) => /upload|reading|uploading/i.test(b.textContent ?? ""));
    window.__flash.samples.push({
      t: Math.round(performance.now() - window.__flash.t0),
      card: card ? (card === first ? "same" : "other") : "none",
      reviewing: card ? card.hasAttribute("data-reviewing") : false,
      busy: card ? Boolean(card.querySelector("[aria-busy=true]")) : false,
      input: Boolean(input),
      upload: upload ? (upload.textContent ?? "").trim().slice(0, 40) : null,
      dialog: Boolean(document.querySelector("[role=dialog], [data-tour-run]")),
      title: Boolean([...document.querySelectorAll("h1,h2,h3")].some((h) => /Add your collection/i.test(h.textContent ?? ""))),
      unmatched: Boolean(document.body.innerText.match(/Unmatched|Continue to import/)),
    });
  }, 40);
}

async function walk(browser, vp, csvPath) {
  console.log(`\n── ${vp.label}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.phone, isMobile: vp.phone });
  const page = await context.newPage();
  const userId = await signIn(page);
  try {
    await cleanup(userId);
    await sql`update user_prefs set tour_seen_at = null where user_id = ${userId}`;
    await clearAboutSheet(page, userId);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    if (process.env.PROBE_DELAY_MS) {
      await page.route("**/*", async (route) => {
        if (route.request().method() === "POST" && route.request().headers()["next-action"]) await new Promise((r) => setTimeout(r, Number(process.env.PROBE_DELAY_MS)));
        await route.continue();
      });
    }
    let loads = 0;
    page.on("load", () => (loads += 1));
    if (process.env.PROBE_SKEW) {
      // A deploy landed while the tab sat open: /api/live now answers another id, and the tab is past the check gap and past Skew Protection's window (12h), where a mismatch reloads at detection.
      await page.route("**/api/live", (route) => route.fulfill({ json: { status: "ok", deploymentId: "dpl_probe_b" } }));
      await page.evaluate(() => {
        const real = Date.now.bind(Date);
        window.__off = 12 * 60 * 60_000;
        Date.now = () => real() + window.__off;
      });
    }
    await page.evaluate(installSampler);
    await page.waitForTimeout(Number(process.env.PROBE_WAIT_MS ?? 0));
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `csv-flash-${vp.phone ? "390" : "1300"}-rest.png`) });
    const input = page.locator("input[aria-label='Upload collection CSV']").first();
    await input.waitFor({ state: "attached" });
    // A phone's picker hides the page while it is open: press the real button that opens it, then hide the page.
    const chooser = page.waitForEvent("filechooser");
    await page.locator("[data-step1-upload]").first().click();
    const picker = await chooser;
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(300);
    await picker.setFiles(csvPath);
    // A frame of grace for React to commit the pending flag after the change event; any later sample must show it.
    await page.evaluate(() => (window.__flash.pickAt = Math.round(performance.now() - window.__flash.t0) + 50));
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Early look: is anything drawn that says the upload is running?
    await page.waitForTimeout(200);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `csv-flash-${vp.phone ? "390" : "1300"}-picked.png`) });
    await page.waitForFunction(() => window.__flash.samples.some((s) => s.reviewing), null, { timeout: 60_000 }).catch(() => {});
    await page.waitForTimeout(1500);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `csv-flash-${vp.phone ? "390" : "1300"}-review.png`) });
    console.log(`  page loads after the first: ${loads}`);
    report(loads === 0, "the page is not reloaded between the pick and the review", `${loads} reload(s)`);
    // Only what happens from the moment the file is chosen counts; the picker's own wait is the page at rest.
    const samples = await page.evaluate(() => (window.__flash?.samples ?? []).filter((s) => s.t >= window.__flash.pickAt));
    if (process.env.PROBE_TRACE) {
      let last = "";
      for (const s of samples) {
        const key = JSON.stringify({ ...s, t: 0 });
        if (key !== last) console.log("   ", JSON.stringify(s));
        last = key;
      }
    }
    const afterPick = samples;
    const firstReview = afterPick.findIndex((s) => s.reviewing);
    const before = firstReview === -1 ? afterPick : afterPick.slice(0, firstReview);
    const after = firstReview === -1 ? [] : afterPick.slice(firstReview);
    report(firstReview !== -1, "the review opens after the pick");
    report(before.every((s) => s.card === "same"), "the step card is the same node from the pick to the review", `${new Set(before.map((s) => s.card))}`);
    report(before.every((s) => s.busy), "a loading state is drawn on the card from the pick (aria-busy)", `${before.filter((s) => !s.busy).length} of ${before.length} samples without it`);
    report(
      before.every((s) => s.upload === null || !/^upload a csv$/i.test(s.upload)),
      "the upload button no longer reads as idle while the file is read",
      `${[...new Set(before.map((s) => s.upload))].join(" | ")}`,
    );
    report(after.length > 0 && after.every((s) => s.reviewing && s.card === "same"), "the review holds and the card stays the same node", `${after.filter((s) => !s.reviewing).length} of ${after.length} samples lost it`);
  } finally {
    try {
      await cleanup(userId);
    } finally {
      await context.close();
    }
  }
}

/** The deck import entry (`/decks/import`): the same phone picker, the same stale tab. A reload would drop the page. */
async function walkImport(browser, vp, csvPath) {
  console.log(`\n── import entry, ${vp.label}`);
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.phone, isMobile: vp.phone });
  const page = await context.newPage();
  await signIn(page);
  try {
    await page.goto(`${BASE}/decks/import`, { waitUntil: "networkidle" });
    let loads = 0;
    page.on("load", () => (loads += 1));
    await page.route("**/api/live", (route) => route.fulfill({ json: { status: "ok", deploymentId: "dpl_probe_b" } }));
    await page.evaluate(() => {
      const real = Date.now.bind(Date);
      Date.now = () => real() + 12 * 60 * 60_000;
      window.__marker = "same-document";
    });
    await page.getByRole("tab", { name: /file/i }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.locator("#import-file + button").click();
    const picker = await chooser;
    const setVisibility = (hidden) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
        Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setVisibility(true);
    await page.waitForTimeout(300);
    await picker.setFiles(csvPath);
    await setVisibility(false);
    await page.waitForTimeout(2500);
    const marker = await page.evaluate(() => window.__marker ?? null).catch(() => null);
    report(loads === 0 && marker === "same-document", "the import entry is not reloaded while the file is picked", `${loads} reload(s)`);
  } finally {
    await context.close();
  }
}

async function main() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || REFUSED.has(branch)) throw new Error(`probe:csv-flash refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev or a scratch branch.`);
  const names = (await sql`select name from cards where name not like '%//%' order by name limit 600`).map((r) => r.name);
  const csvPath = csvFixture(names);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) await walk(browser, vp, csvPath);
    if (process.env.PROBE_SKEW) for (const vp of VIEWPORTS) await walkImport(browser, vp, csvPath);
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} failure(s)` : "\nall passed");
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
