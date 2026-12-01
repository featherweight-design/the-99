// probe:tester-note-first-visit: a card-shop sign-up sees the tester note on its FIRST Home visit, at 390x844 and
// 1300x900, even when the Clerk `user.created` webhook has not run yet.
//
// The claim: a new account whose Clerk invitation names a held flyer claim, signed in before any webhook joined it to the
// flyer's flag group, opens Home and the tester note is on screen. Before the fix the note's due check read no group
// membership on that first visit and the note waited for a later sign-in.
//
// Why it needs an engine: the race is between a real Clerk session's first request and a webhook. Locally no webhook
// reaches the dev server, so every fresh account here is exactly the "webhook not yet run" state.
//
// WRITES, own rows only, on a scratch branch (`assertScratchBranch`): per run, a flag group, a flyer code feeding it, a
// creator id with one held invite, and per width a held claim plus a fresh Clerk DEVELOPMENT user (a `+clerk_test`
// address, so the sign-in code is 424242 and no mail is sent) whose public metadata names the claim. Everything is
// deleted in `finally`, the Clerk users included. The dev server must run on the same scratch branch.
//
//   PROBE_BASE=http://localhost:3361 PROBE_DATABASE_URL=… pnpm probe:tester-note-first-visit
import { randomBytes, randomUUID } from "node:crypto";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { CLERK_SECRET_KEY, PROBE_DATABASE_URL } = requireEnv(["CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const CLERK_KEY = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
if (!CLERK_KEY.startsWith("pk_test_") || !CLERK_SECRET_KEY.startsWith("sk_test_")) {
  throw new Error("refusing: not a Clerk development instance");
}

const sql = neon(PROBE_DATABASE_URL);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
assertScratchBranch(branch, "probe:tester-note-first-visit");

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];

let failures = 0;
let passes = 0;
function check(width, label, ok, detail = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
}

const clerk = (path, init = {}) =>
  fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: { authorization: `Bearer ${CLERK_SECRET_KEY}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });

const run = randomBytes(4).toString("hex");
const creator = `probe_note_creator_${run}`;
// Six characters of the flyer alphabet (no I, O, 0 or 1).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = Array.from(randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join("");
const groupId = randomUUID();
const codeId = randomUUID();
const clerkUsers = [];

async function signIn(page, email) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (identifier) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier });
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
  }, email);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  await sql`insert into flag_groups (id, name, created_by) values (${groupId}, ${`probe tester note ${run}`}, ${creator})`;
  await sql`insert into flyer_codes (id, code, label, group_id, created_by) values (${codeId}, ${code}, ${`probe ${run}`}, ${groupId}, ${creator})`;
  await sql`insert into invite_balances (user_id, held) values (${creator}, ${WIDTHS.length})`;

  for (const w of WIDTHS) {
    const claimId = randomUUID();
    await sql`insert into flyer_claims (id, code_id, state, holds_until, claim_secret_hash, proven_at)
      values (${claimId}, ${codeId}, 'proven', now() + interval '10 minutes', ${`probe-${run}-${w.name}`}, now())`;
    const email = `probe-note-${run}-${w.name}+clerk_test@the99.app`;
    const made = await clerk("/users", {
      method: "POST",
      body: JSON.stringify({
        email_address: [email],
        first_name: "Probe",
        skip_password_requirement: true,
        public_metadata: { inviteReservation: claimId },
      }),
    });
    if (!made.ok) throw new Error(`Clerk user create failed: HTTP ${made.status}`);
    const user = await made.json();
    clerkUsers.push(user.id);
    const [before] = await sql`select count(*)::int as n from flag_group_members where user_id = ${user.id}`;
    check(w.name, "the new account starts with no flyer group (the webhook has not run)", before.n === 0, `members ${before.n}`);

    const context = await browser.newContext({
      viewport: { width: w.width, height: w.height },
      serviceWorkers: "block",
      isMobile: w.phone,
      hasTouch: w.phone,
    });
    const page = await context.newPage();
    try {
      await signIn(page, email);
      // The first signed-in Home visit: the note must be on THIS visit, with no sign-out and back in.
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      const note = page.locator("[data-tester-note]");
      const shown = await note.first().waitFor({ state: "visible", timeout: 60_000 }).then(() => true, () => false);
      check(w.name, "the tester note shows on the first Home visit", shown, `notes ${await note.count()} url ${new URL(page.url()).pathname}`);
      const box = shown ? await note.first().boundingBox() : null;
      check(w.name, "the note sits within the viewport width", !!box && box.x >= 0 && box.x + box.width <= w.width + 1, box ? `x ${Math.round(box.x)} w ${Math.round(box.width)}` : "no box");
    } catch (error) {
      check(w.name, "the run reached its checks", false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  for (const id of clerkUsers) {
    const gone = await clerk(`/users/${id}`, { method: "DELETE" });
    if (!gone.ok) console.log(`WARN could not delete a probe Clerk user: HTTP ${gone.status}`);
    await sql`delete from user_prefs where user_id = ${id}`;
    await sql`delete from social_profiles where user_id = ${id}`;
    await sql`delete from invite_balances where user_id = ${id}`;
  }
  await sql`delete from flyer_codes where id = ${codeId}`; // its claims go with it
  await sql`delete from flag_groups where id = ${groupId}`; // its members go with it
  await sql`delete from invite_balances where user_id = ${creator}`;
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures > 0 || passes === 0 ? 1 : 0);
