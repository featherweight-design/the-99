// probe:social-optimistic: Waiting on you's friend-request presses answer at the press, not when the server does
// (walkthrough group E, the optimistic-press tenet). Pressed for real at 390 (touch) and 1300, with the server's reply held 2 s:
//  - Accept draws the FRIENDS receipt within a frame or two of the press, while the action is still in flight;
//  - Decline draws the DECLINED receipt at once, with its Put back, and a Put back pressed right away restores the row
//    (it waits for the in-flight decline to land first, so it never beats it);
//  - a forced refusal (the request was withdrawn under the reader) rolls the receipt back to the buttons and shows the
//    failed toast.
// On main every one of these waits the 2 s, so the "within one frame" legs fail there.
//
// FIXTURE: its own per-run accounts (a waiting request to the signed-in account from each), purged in a `finally`.
// Writes only those rows, through the dev server's database: local-dev or a scratch branch, never staging or production.
//   PROBE_BASE=http://localhost:3611 E2E_AUDIT_USER_EMAIL=...+clerk_test@... pnpm probe:social-optimistic
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { PRODUCTION_BRANCH, STAGING_BRANCH } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const DELAY_MS = 2000;
// A reply drawn this soon after the press, with the server held 2 s, is the optimistic state (a frame is ~16 ms; a slow
// CI-free laptop gets a generous 400 ms before the 2 s hold would show through).
const FAST_MS = 400;
const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];
let passes = 0;
const failures: string[] = [];
const check = (w: string, label: string, ok: boolean, note = "") => {
  if (ok) passes++;
  else failures.push(`[${w}] ${label}`);
  console.log(`${ok ? "PASS" : "FAIL"} [${w}] ${label}${note ? ` (${note})` : ""}`);
};

const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const branch = (await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`)).rows[0]?.b;
if (!branch || branch === PRODUCTION_BRANCH || branch === STAGING_BRANCH) {
  throw new Error(`refusing to write fixtures: DATABASE_URL names ${branch ?? "an unknown branch"}. Use local-dev or a scratch branch.`);
}
const { requestOnSignUpIn } = await import("../src/lib/social/friend-requests");
const { purgeAccount } = await import("../src/lib/account/purge");

const run = Date.now().toString(36);
const created: string[] = [];
let overrideUser: string | null = null;
async function seedRequest(ownerId: string, name: string) {
  const id = `probe-so-${name.toLowerCase()}-${run}-${created.length}`;
  created.push(id);
  await db.transaction((tx) => requestOnSignUpIn(tx, ownerId, id, name));
  return { id, name };
}

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as any).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async ([email, password]) => {
    try {
      const signIn = (window as any).Clerk.client.signIn;
      let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await (window as any).Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, [EMAIL, PASSWORD ?? ""]);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => (window as any).Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId as string;
}

/** Hold every server action POST on the page for `DELAY_MS` (a counter reports how many were held). */
async function holdActions(page: Page) {
  const state = { held: 0, on: true };
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (state.on && req.method() === "POST" && req.headers()["next-action"]) {
      state.held++;
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
    await route.continue();
  });
  return state;
}

const rowFor = (page: Page, name: string) => page.locator('[data-testid="waiting-row"][data-kind="friend-request"]', { hasText: name });
const receiptFor = (page: Page, name: string) => page.locator('[data-testid="waiting-receipt"][data-kind="friend-request"]', { hasText: name });

await clerkSetup();
const browser = await chromium.launch();
try {
  const boot = await browser.newContext({ viewport: WIDTHS[1] });
  const userId = await signIn(await boot.newPage());
  await boot.close();
  // Friend links are off on local-dev (no override rows): a per-user override for this account only, removed in the `finally`.
  await db.execute(sql`insert into flag_overrides ("switch", scope, user_id, value, note, updated_by)
    select 'FRIEND_LINKS_ENABLED', 'user', ${userId}, 'on', 'probe:social-optimistic', 'probe'
    where not exists (select 1 from flag_overrides where "switch" = 'FRIEND_LINKS_ENABLED' and scope = 'user' and user_id = ${userId})`);
  overrideUser = userId;
  // SO_PURGE_ONLY=1 removes what a SO_SEED_ONLY run kept: every probe-so-* account (and the override, in the `finally`).
  if (process.env.SO_PURGE_ONLY) {
    const { rows } = await db.execute<{ user_id: string }>(sql`select user_id from social_profiles where user_id like 'probe-so-%'`);
    created.push(...rows.map((r) => r.user_id));
    console.log(`purging ${rows.length} probe-so-* account(s)`);
  } else if (process.env.SO_SEED_ONLY) {
    // SO_SEED_ONLY=1 seeds four waiting requests (Sheetone to Sheetfour) for the contact sheet and keeps them.
    for (const n of ["Sheetone", "Sheettwo", "Sheetthree", "Sheetfour"]) await seedRequest(userId, n);
    console.log("seeded four waiting requests; they stay (purge accounts probe-so-*)");
    created.length = 0;
    process.exit(0);
  }

  for (const w of process.env.SO_PURGE_ONLY ? [] : WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone });
    const page = await context.newPage();
    await signIn(page);
    const acc = await seedRequest(userId, `Acc${w.name}`);
    const dec = await seedRequest(userId, `Dec${w.name}`);
    const ref = await seedRequest(userId, `Ref${w.name}`);
    // The flag snapshot is cached for a little: reload until the override (and the seeded request) shows.
    for (let i = 0; i < 12; i++) {
      await page.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded" });
      if (await rowFor(page, acc.name).waitFor({ timeout: 8_000 }).then(() => true, () => false)) break;
    }
    await rowFor(page, acc.name).waitFor({ timeout: 5_000 });
    const hold = await holdActions(page);

    // Accept: the receipt shows inside FAST_MS while the action is still held.
    let t = Date.now();
    await rowFor(page, acc.name).getByRole("button", { name: /^Accept/ }).click();
    await receiptFor(page, acc.name).waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
    let took = Date.now() - t;
    check(w.name, "Accept draws the receipt at the press, server still held", took < FAST_MS && hold.held >= 1, `${took} ms, ${hold.held} held`);
    check(w.name, "the Accept receipt reads as a friendship", (await receiptFor(page, acc.name).getAttribute("data-answer")) === "accept");

    // Decline: the DECLINED receipt at once, with Put back; Put back pressed straight away restores the row.
    t = Date.now();
    await rowFor(page, dec.name).getByRole("button", { name: /^Decline/ }).click();
    await receiptFor(page, dec.name).waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
    took = Date.now() - t;
    check(w.name, "Decline draws the receipt at the press, server still held", took < FAST_MS, `${took} ms`);
    const putBack = page.getByRole("button", { name: /^Put back/ }).first();
    check(w.name, "the Decline receipt carries Put back at once", await putBack.isVisible());
    await putBack.click();
    await rowFor(page, dec.name).waitFor({ timeout: DELAY_MS * 3 + 5000 });
    check(w.name, "Put back restores the request row once the writes settle (never beats the decline)", await rowFor(page, dec.name).isVisible());
    const state = (await db.execute<{ s: string }>(sql`select state as s from friend_requests where requester_user_id = ${dec.id} and owner_user_id = ${userId}`)).rows[0]?.s;
    check(w.name, "the database holds the request waiting again", state === "waiting", String(state));

    // Forced refusal: the request is withdrawn under the reader, so the action refuses; the receipt rolls back and a toast shows.
    const upd = await db.execute(sql`update friend_requests set state = 'withdrawn' where requester_user_id = ${ref.id} and owner_user_id = ${userId}`);
    console.log("withdrew", upd.rowCount, "request(s) for", ref.name);
    await rowFor(page, ref.name).getByRole("button", { name: /^Accept/ }).click();
    await receiptFor(page, ref.name).waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
    check(w.name, "a refused Accept still draws the receipt at the press", await receiptFor(page, ref.name).isVisible());
    await rowFor(page, ref.name).waitFor({ timeout: 30_000 }).catch(async (e) => {
      console.log("after refusal:", (await page.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 600));
      throw e;
    });
    check(w.name, "the refusal rolls the receipt back to the buttons", await rowFor(page, ref.name).isVisible() && !(await receiptFor(page, ref.name).isVisible()));
    check(w.name, "the refusal shows the failed toast", await page.locator('[role="alert"]').first().isVisible());
    await context.close();
  }
} finally {
  if (overrideUser) {
    await db.execute(sql`delete from flag_overrides where "switch" = 'FRIEND_LINKS_ENABLED' and scope = 'user' and user_id = ${overrideUser} and note = 'probe:social-optimistic'`)
      .catch((e: Error) => console.error("override cleanup failed", e.message));
  }
  for (const id of created) await purgeAccount(id).catch((e: Error) => console.error("cleanup failed", id, e.message));
  await browser.close();
}
console.log(`\n${passes} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`  FAIL ${f}`);
  process.exit(1);
}
process.exit(0);
