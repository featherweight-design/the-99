// Probe: the "Where credits work" modal (`useCreditsModal`) keeps two promises, at phone and desktop width.
//   1. Its "A deck's Analysis tab" Try it lands on the Analysis pane: after the press the pane stands in the top half of
//      the screen (it used to sit at the foot of the deck page, mostly or wholly below the fold).
//   2. "What uses credits?" pressed inside Find a deck for it opens the modal and the picker stays under it (the modal used
//      to register as a sheet under the card, the card dropped its picker, and the opener holding the modal went with it).
// Needs the dev server (PROBE_BASE) and the audit user. Writes only marker rows of its own on local-dev: one welcome grant
// (external_id 'probe-credits-modal') and one spent free-run model_calls row, both deleted in `finally`. Presses nothing
// model-backed. Exits 1 on any failed check.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertNotSharedBranch } from "./lib/scratch-branch.mjs";
const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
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
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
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

await clerkSetup();
const b = await chromium.launch();
const sql = neon(DATABASE_URL);
// The probe writes marker rows: never staging or production, whatever .env points at.
assertNotSharedBranch((await sql`select current_setting('neon.branch_id', true) as b`)[0]?.b, "probe-credits-modal");
const failures = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures.push(what); };
const out = process.env.OUT;
let uid = null;
let callId = null;
try {
  for (const [label, width, height] of [["phone", 390, 844], ["desktop", 1300, 900]]) {
    const page = await (await b.newContext({ viewport: { width, height } })).newPage();
    await signIn(page);
    uid = await page.evaluate(() => window.Clerk.user.id);
    await sql`delete from credit_grants where external_id = 'probe-credits-modal'`;
    await sql`insert into credit_grants (user_id, source, units, expires_at, external_id) values (${uid}, 'welcome', 5, now() + interval '20 days', 'probe-credits-modal')`;

    // 1. The Analysis Try it.
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /where they work/i }).first().click();
    await page.locator("[data-credits-try=overview]").first().click();
    await page.waitForSelector("#panel-analysis", { timeout: 20000 });
    check(new URL(page.url()).searchParams.get("tab") === "analysis", `${label}: Try it reached ?tab=analysis (${page.url()})`);
    await page.waitForTimeout(3000);
    const pane = await page.evaluate(() => ({ top: Math.round(document.querySelector("#panel-analysis").getBoundingClientRect().top), vh: innerHeight }));
    check(pane.top < pane.vh / 2, `${label}: Analysis pane in the top half after Try it (top ${pane.top} of ${pane.vh})`);
    if (out) await page.screenshot({ path: `${out}/${label}-analysis.png` });
    await sql`delete from credit_grants where external_id = 'probe-credits-modal'`;

    // 2. What uses credits? inside Find a deck for it (the free daily run spent, so the credit line carries the phrase).
    if (callId === null) [{ id: callId }] = await sql`insert into model_calls (user_id, feature, origin, status, units) values (${uid}, 'fits_read', 'player', 'spent', 1) returning id`;
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    await page.getByText("Aang's Journey").first().click();
    await page.waitForSelector("[role=dialog]", { timeout: 15000 });
    await page.waitForTimeout(1500);
    if (out) await page.screenshot({ path: `${out}/${label}-card.png` });
    const more = page.getByRole("button", { name: /All details/ }).first();
    if (await more.isVisible().catch(() => false)) { await more.click(); await page.waitForTimeout(1000); }
    if (out) await page.screenshot({ path: `${out}/${label}-details.png` });
    await page.locator("[data-testid=fits-door]:visible").first().click();
    if (out) await page.screenshot({ path: `${out}/${label}-picker.png` });
    const phrase = page.getByRole("button", { name: "What uses credits?" }).first();
    await phrase.waitFor({ timeout: 15000 });
    await phrase.click();
    const shown = await page.waitForSelector("[data-credits-modal]", { timeout: 6000 }).then(() => true, () => false);
    check(shown, `${label}: the credits modal opens from Find a deck for it`);
    await page.waitForTimeout(1000);
    const still = await page.evaluate(() => ({ modal: !!document.querySelector("[data-credits-modal]"), picker: document.body.textContent.includes("Find a deck for it") }));
    check(still.modal && still.picker, `${label}: the modal and the picker both stand a second later`);
    if (out) await page.screenshot({ path: `${out}/${label}-credits-over-picker.png` });
    // Escape closes the modal alone: the picker under it stays.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({ modal: !!document.querySelector("[data-credits-modal]"), picker: document.body.textContent.includes("Find a deck for it") }));
    check(!after.modal && after.picker, `${label}: Escape closes the credits modal and leaves the picker`);
    await page.close();
  }
} finally {
  await sql`delete from credit_grants where external_id = 'probe-credits-modal'`;
  if (callId !== null) await sql`delete from model_calls where id = ${callId}`;
  await b.close();
}
if (failures.length) { console.log(`${failures.length} check(s) failed`); process.exit(1); }
console.log("all checks passed");
