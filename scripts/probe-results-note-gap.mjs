// probe:results-note-gap — on a past run's results page (Help me choose opened from History), the dashed
// "A past run, read-only" note sits as far from the order line below it as it sits from the "Your answers"
// card above it. The note and the results are siblings in the dim wrapper, which once drew no gap, so the
// note touched the heading. Measured in a real browser at 1300x900 and 390x844 against the DOM boxes.
//
// It runs one read on the stub model (the spend guard refuses a real one) to make a settled run, opens it
// as a past run, and deletes the read it made. It writes to the server's database, so that must be
// local-dev or a scratch branch.
//
//   PROBE_TARGET_URL=<local-dev> PROBE_BASE=http://localhost:3187 node scripts/probe-results-note-gap.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertModelStandIn, pageGet } from "./lib/model-stand-in.mjs";
import { PAGE } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_TARGET_URL: TARGET } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_TARGET_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!EMAIL.includes("+clerk_test")) throw new Error("Use the +clerk_test fixture user.");
const sql = neon(TARGET);
const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
/** Sub-pixel layout rounds; the two gaps are one token, so they match to well under a pixel. */
const TOLERANCE_PX = 1;

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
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
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

/** The two gaps, from the boxes: answers card bottom to note top, and note bottom to the order line's top. */
function measure() {
  const root = document.querySelector("main") ?? document.body;
  const card = root.querySelector("section[aria-labelledby='read-as-label']")?.getBoundingClientRect();
  const note = root.querySelector("[data-testid='past-run-note']")?.getBoundingClientRect();
  const line = root.querySelector("[data-testid='order-line']")?.getBoundingClientRect();
  if (!card || !note || !line) return { missing: { card: !card, note: !note, line: !line } };
  return { above: note.top - card.bottom, below: line.top - note.bottom };
}

const readIds = new Set();
const startedAt = new Date();

async function run() {
  const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
  if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
    throw new Error(`probe:results-note-gap refuses branch ${branch ?? "(unknown)"}; point PROBE_TARGET_URL at local-dev or a scratch branch.`);
  }
  await clerkSetup();
  const browser = await chromium.launch();
  let userId = null;
  try {
    // One read, made once: the account's free daily run is the only one the stub account has, so the
    // second width opens the same run rather than making its own.
    let pastUrl = null;
    for (const width of [1300, 390]) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
      const page = await context.newPage();
      await signIn(page);
      userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
      if (!userId) throw new Error("no signed-in user id");
      if (!pastUrl) {
        // THE SPEND GUARD, before the press that begins the read.
        await assertModelStandIn(BASE, ["intake"], { get: pageGet(page) });
        await page.goto(`${BASE}/commanders/choose`, { waitUntil: "networkidle" });
        await page.locator(`${PAGE} textarea`).fill(`note gap goblins ${Date.now()}`);
        await page.getByRole("button", { name: /Find commanders/ }).first().click();
        await page.waitForURL(/[?&]r=/, { timeout: 30_000 });
        readIds.add(new URL(page.url()).searchParams.get("r").toLowerCase());
        await page.locator(`${PAGE} [data-testid='read-panel']:not([data-phase='reading'])`).waitFor({ timeout: 60_000 });
        // Opened from History: the same address with the past-run mark.
        const past = new URL(page.url());
        past.searchParams.set("h", "1");
        pastUrl = past.toString();
      }
      await page.goto(pastUrl, { waitUntil: "networkidle" });
      await page.locator(`${PAGE} [data-testid='past-run-note']`).waitFor({ timeout: 30_000 });
      await page.locator(`${PAGE} [data-testid='order-line']`).waitFor({ timeout: 30_000 });
      const m = await page.evaluate(measure);
      const at = (s) => `${s} @ ${width}`;
      report(at("the card, the note and the order line are all drawn"), !m.missing, m.missing ? JSON.stringify(m.missing) : "present");
      if (!m.missing) {
        report(at("the note sits off the order line below it"), m.below > 0, `${m.below.toFixed(1)}px`);
        report(at("the gap below the note equals the gap above it"), Math.abs(m.above - m.below) <= TOLERANCE_PX,
          `above ${m.above.toFixed(1)}px, below ${m.below.toFixed(1)}px`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    // A press whose URL never took the read id still wrote a row: sweep this user's reads made since the probe began.
    if (userId) {
      for (const x of await sql`select id from intake_reads where user_id = ${userId} and created_at >= ${startedAt.toISOString()}`) readIds.add(x.id);
    }
    const ids = [...readIds];
    if (userId && ids.length > 0) {
      const calls = (await sql`select model_call_id from intake_reads where user_id = ${userId} and id = any(${ids}::uuid[])`).map((x) => x.model_call_id);
      await sql`delete from intake_reads where user_id = ${userId} and id = any(${ids}::uuid[])`;
      if (calls.length > 0) await sql`delete from model_calls where user_id = ${userId} and id = any(${calls}::uuid[])`;
      console.log(`  cleaned up ${ids.length} read(s)`);
    }
  }
}

await run();
if (failures > 0) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
