// probe:welcome-strip — Home's welcome-credits strip, its `Where credits work` sheet and the /credits Welcome cell,
// pressed in a real browser at 390x844 and 1300x900 (welcome credits D2, plan `2026-10-21-welcome-credits.md`, PR 2;
// handoff `design_handoff_the99_welcome_credits`, R2).
//
// What jsdom cannot see, and the unit tests therefore do not prove:
//   - The strip is in the page, above the fold at both widths, on the first-run Home and on the dashboard.
//   - `Where they work` opens the sheet in the shipped SocialModal, by deck state: before a collection the lock line and
//     no Try it; cards and no deck, Help me choose first with Try it and the reason line once. The teaser draws from Home.
//   - The /credits Welcome cell names the date and opens the same sheet WITHOUT the teaser.
//   - No ✕ while credits are left. Once they are used up, ✕ hides the strip, writes `user_prefs.welcome_strip_dismissed_at`, and a reload draws none. That the cell still
//     opens the sheet after a dismissal is not pressed here: `Balance` takes no dismissal at all, so nothing it
//     draws can depend on one.
//
// FIXTURES: a fresh Clerk test user on the DEVELOPMENT instance, made for the run, with a welcome lot (15 credits,
// expiring in 30 days) inserted for it, then a handful of collection rows for the dashboard states. Nothing of any other
// account is read or written. Everything the run wrote for its user, and the user itself, is removed in a `finally`,
// unless WELCOME_PROBE_KEEP=1, which leaves the user for a contact sheet and prints its address
// (WELCOME_PROBE_STAGE=first-run stops before the collection rows). `WELCOME_PROBE_CLEAN=<address>` removes a kept one.
//
// The database is the worktree's `.env` DATABASE_URL: local-dev or a scratch branch of it, never staging or production
// (checked by `neon.branch_id`). The server: a dev or `next start` of this worktree, with the sheet's rows switched on:
//   PAYMENTS_ENABLED and PRECON_UPGRADE_ENABLED on (flag_overrides rows; the sheet lists seven rows with the second: Upgrade this precon and the Guided build)
//
//   PROBE_BASE=http://localhost:3311 pnpm probe:welcome-strip
import { mkdir } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";
import { waitOutSwitchMemo } from "./lib/switch-memo.mjs";

const { CLERK_SECRET_KEY, DATABASE_URL } = requireEnv(["CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "" || u.pathname !== "/") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback server with a port only (http://localhost:3311)`);
  }
}
if (!CLERK_SECRET_KEY.startsWith("sk_test_")) throw new Error("refusing: CLERK_SECRET_KEY is not a development instance's");
const sql = neon(DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const KEEP = process.env.WELCOME_PROBE_KEEP === "1";
const STAGE = process.env.WELCOME_PROBE_STAGE ?? "all";

const STRIP = "section[aria-label='Welcome credits']";
const DIALOG = "[role=dialog][aria-modal=true]";
const DAY = 86_400_000;
const WIDTHS = [
  { name: "390", width: 390, height: 844 },
  { name: "1300", width: 1300, height: 900 },
];

let failures = 0;
const check = (ok, label, saw) => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}  (${saw})`);
};

async function clerk(method, path, body) {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${CLERK_SECRET_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Clerk ${method} ${path}: ${res.status}`);
  return res.json();
}

async function signIn(page, email) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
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

/** Every row the run's user holds, then the user. Only ever this run's own account. */
async function removeUser(userId) {
  const found = await sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'`;
  // `user_data_stamps` goes last: each delete commits on its own, and a delete from a stamped table fires
  // `user_data_touch` at commit, which would put the stamp row back if it had already gone.
  const tables = [...found.filter((r) => r.table_name !== "user_data_stamps"), ...found.filter((r) => r.table_name === "user_data_stamps")];
  const left = [];
  for (const { table_name: t } of tables) {
    const [{ n }] = await sql.query(`select count(*)::int as n from "${t}" where user_id = $1`, [userId]);
    if (n > 0) {
      await sql.query(`delete from "${t}" where user_id = $1`, [userId]);
      left.push(`${t} ${n}`);
    }
  }
  console.log(`INFO  removed the probe account's rows: ${left.join(", ") || "none"}`);
  await clerk("DELETE", `/users/${userId}`);
}

async function homeStrip(page, w, label) {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const strip = onPage(page, STRIP);
  await strip.waitFor({ timeout: 60_000 });
  // The date is drawn after hydration; the line is invisible until then.
  await page.waitForFunction((sel) => {
    const p = document.querySelector(`main ${sel} p`);
    return p && getComputedStyle(p).visibility === "visible";
  }, STRIP, { timeout: 30_000 });
  const box = await strip.boundingBox();
  check(box !== null && box.y + box.height <= w.height, `${w.name} ${label}: the strip is above the fold`, box ? `bottom ${Math.round(box.y + box.height)} of ${w.height}` : "no box");
  return strip;
}

// WELCOME_PROBE_SHOTS=<dir> photographs each open modal there (`<label>-<width>.png`) for the PR's contact sheet.
const SHOTS = process.env.WELCOME_PROBE_SHOTS;
async function openSheetFrom(page, scope, label) {
  // With a runnable spend the strip names it and the sheet's opener reads "more" (addendum-guided-wait N2).
  await scope.getByRole("button", { name: /^(Where they work|more)$/ }).click();
  // The modal is portaled to <body> (its openers sit in a <p>), so it is found on the page, not inside <main>.
  const dialog = page.locator(DIALOG);
  await dialog.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(250);
  if (SHOTS && label) {
    await mkdir(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/${label}-${page.viewportSize()?.width}.png` });
  }
  return dialog;
}

let memoWaited = false;
async function firstRun(browser, w, email) {
  const ctx = await browser.newContext({ viewport: { width: w.width, height: w.height } });
  const page = await ctx.newPage();
  try {
    await signIn(page, email);
    // The user rows were written straight to the database: the server's switch snapshot has to refresh before they count.
    if (!memoWaited) { memoWaited = true; await waitOutSwitchMemo(page, BASE); }
    const strip = await homeStrip(page, w, "first-run Home");
    const text = (await strip.textContent()) ?? "";
    check(/15 welcome credits to use by [A-Z][a-z]{2}\u00a0\d/.test(text), `${w.name} first-run: the held line`, text.slice(0, 80));
    const dialog = await openSheetFrom(page, strip, "first-run");
    check((await dialog.getAttribute("aria-labelledby")) !== null && (await dialog.textContent()).includes("Where credits work"), `${w.name} first-run: Where they work opens the sheet`, "dialog");
    check(await dialog.locator("[data-credits-line=lock]").count() === 1, `${w.name} first-run: the lock line once`, `${await dialog.locator("[data-credits-line]").count()} line(s)`);
    check(await dialog.locator("[data-credits-try]").count() === 0, `${w.name} first-run: no Try it before a collection`, `${await dialog.locator("[data-credits-try]").count()}`);
    check(await dialog.locator("[data-credits-more] a[href='/credits']").count() === 1, `${w.name} first-run: Get more credits at the foot`, "foot");
    check(await dialog.locator("[data-credits-free]").count() === 1, `${w.name} first-run: the Free, always group once`, "free group");
    check((await dialog.textContent()).includes("See packs and the monthly plan") === false, `${w.name} first-run: the old teaser is gone`, "no teaser");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached", timeout: 5_000 });
    check(true, `${w.name} first-run: Escape closes the sheet`, "closed");
  } finally {
    await ctx.close();
  }
}

async function dashboard(browser, w, email) {
  const ctx = await browser.newContext({ viewport: { width: w.width, height: w.height } });
  const page = await ctx.newPage();
  try {
    await signIn(page, email);
    const strip = await homeStrip(page, w, "dashboard");
    const greeting = await onPage(page, "h1").first().boundingBox();
    const box = await strip.boundingBox();
    check(Boolean(greeting && box && box.y > greeting.y), `${w.name} dashboard: the strip sits under the page head`, `${Math.round(box?.y ?? -1)} > ${Math.round(greeting?.y ?? -1)}`);
    const dialog = await openSheetFrom(page, strip, "dashboard-no-deck");
    const first = await dialog.locator("[data-credits-try]").first().getAttribute("data-credits-try");
    check(first === "help-me-choose", `${w.name} dashboard, no deck: Help me choose leads`, String(first));
    check(await dialog.locator("[data-credits-try=help-me-choose]").count() === 1, `${w.name} dashboard, no deck: Help me choose has Try it`, "try");
    check((await dialog.locator("[data-credits-try=upgrade]").getAttribute("href")) === "/decks/precons", `${w.name} dashboard, no deck: Upgrade this precon has Try it to the precon list`, "upgrade");
    check(await dialog.locator("[data-credits-line=reason]").count() === 1, `${w.name} dashboard, no deck: the reason line once`, "reason");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached", timeout: 5_000 });
    // The dialog pushed a history entry to close on Back, and steps back over it as it closes: let that land first.
    await page.waitForTimeout(800);

    // /credits: the cell's date, and the same sheet without the teaser.
    await page.goto(`${BASE}/credits`, { waitUntil: "domcontentloaded" });
    const cell = onPage(page, "[data-cell=welcome]");
    await cell.waitFor({ timeout: 60_000 });
    await page.waitForFunction(() => {
      const e = document.querySelector("main [data-cell=welcome] [data-welcome-expires]");
      return e && getComputedStyle(e).visibility === "visible";
    }, null, { timeout: 30_000 });
    const line = (await cell.locator("[data-welcome-expires]").textContent()) ?? "";
    check(/^expire [A-Z][a-z]{2} \d{1,2}$/.test(line), `${w.name} /credits: the Welcome cell names the date`, line);
    const fromCell = await openSheetFrom(page, cell, "credits-cell");
    check(await fromCell.locator("[data-credits-more]").count() === 0, `${w.name} /credits: the modal has no Get more credits foot`, "no foot");
    await page.keyboard.press("Escape");
    await fromCell.waitFor({ state: "detached", timeout: 5_000 });
    await page.waitForTimeout(800);

    // No ✕ while credits are left. Used up (the whole lot taken back, put right by the caller), ✕ is hidden on the press,
    // written, and gone after a reload.
    check(await (await homeStrip(page, w, "dashboard, credits left")).getByRole("button", { name: "Dismiss" }).count() === 0, `${w.name} no ✕ while credits are left`, "none");
    await sql`update credit_grants set revoked_units = units where user_id = ${await userIdOf(email)} and source = 'welcome'`;
    const again = await homeStrip(page, w, "dashboard, used up");
    await again.getByRole("button", { name: "Dismiss" }).click();
    await onPage(page, STRIP).waitFor({ state: "detached", timeout: 5_000 });
    check(true, `${w.name} ✕ hides the strip`, "hidden");
    let at = null;
    for (let i = 0; i < 20 && !at; i += 1) {
      [{ at } = { at: null }] = await sql`select welcome_strip_dismissed_at as at from user_prefs where user_id = ${await userIdOf(email)}`;
      if (!at) await page.waitForTimeout(250);
    }
    check(at !== null, `${w.name} ✕ writes the dismissal`, String(at));
    await page.reload({ waitUntil: "domcontentloaded" });
    // Home must have rendered before the absence below means anything: an error page or a pending loader also draws no strip.
    await onPageRole(page, "heading", /Welcome back|Your collection|Home/).first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    check(await onPage(page, STRIP).count() === 0, `${w.name} a reload draws no strip`, `${await onPage(page, STRIP).count()}`);
  } finally {
    await ctx.close();
  }
}

/** A deck of the reader's own: Try it on every row, pressed, and where each lands. */
async function withDeck(browser, w, email, deckId) {
  const ctx = await browser.newContext({ viewport: { width: w.width, height: w.height } });
  const page = await ctx.newPage();
  try {
    await signIn(page, email);
    const strip = await homeStrip(page, w, "with a deck");
    const dialog = await openSheetFrom(page, strip, "with-deck");
    const tries = await dialog.locator("[data-credits-try]").evaluateAll((els) => els.map((e) => e.getAttribute("data-credits-try")));
    check(["overview", "find-a-deck-read", "consider", "find-a-deck"].every((id) => tries.includes(id)), `${w.name} with a deck: Try it on Overview, Which deck needs it most?, Consider and Find a deck`, tries.join(","));
    const hrefOf = (id) => dialog.locator(`[data-credits-try=${id}]`).getAttribute("href");
    check((await hrefOf("overview")) === `/decks/${deckId}?tab=analysis`, `${w.name} with a deck: Overview opens the deck's Analysis tab`, String(await hrefOf("overview")));
    check((await hrefOf("find-a-deck")) === "/collection?avail=free", `${w.name} with a deck: Find a deck opens the Free cards`, String(await hrefOf("find-a-deck")));
    for (const [id, want] of [["find-a-deck-read", /\/collection\?avail=free/], ["consider", new RegExp(`/decks/${deckId}`)]]) {
      await dialog.locator(`[data-credits-try=${id}]`).click();
      await page.waitForURL(want, { timeout: 30_000 });
      check(true, `${w.name} with a deck: pressing Try it on ${id} navigates`, page.url().replace(BASE, ""));
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      const again = await homeStrip(page, w, "with a deck, again");
      await openSheetFrom(page, again);
    }
  } finally {
    await ctx.close();
  }
}

const ids = new Map();
async function userIdOf(email) {
  if (!ids.has(email)) {
    const [user] = await clerk("GET", `/users?email_address=${encodeURIComponent(email)}`);
    ids.set(email, user.id);
  }
  return ids.get(email);
}

const [{ id: branch }] = await sql`select current_setting('neon.branch_id', true) as id`;
if (!branch || branch === PRODUCTION || branch === STAGING) {
  throw new Error(`refusing to write fixtures to ${branch ?? "(unknown)"}: point DATABASE_URL at local-dev or a scratch branch of it`);
}

if (process.env.WELCOME_PROBE_CLEAN) {
  const email = process.env.WELCOME_PROBE_CLEAN;
  if (!/^welcome-strip-\d+\+clerk_test@the99\.app$/.test(email)) throw new Error(`refusing to clean ${email}: not a probe account`);
  await removeUser(await userIdOf(email));
  process.exit(0);
}

await clerkSetup();
const browser = await chromium.launch();
const email = `welcome-strip-${Date.now()}+clerk_test@the99.app`;
const userId = (await clerk("POST", "/users", { email_address: [email], skip_password_requirement: true })).id;
ids.set(email, userId);
try {
  // The lot as `grantWelcome` writes it: 15 credits, expiring 30 days out. Clerk's webhook does not reach a local server.
  await sql`insert into credit_grants (user_id, source, units, expires_at) values (${userId}, 'welcome', 15, ${new Date(Date.now() + 30 * DAY)})`;
  // Buying and the Upgrade row are per-reader switches: on for this run's account only (its rows go with `removeUser`).
  for (const sw of ["PAYMENTS_ENABLED", "PRECON_UPGRADE_ENABLED"]) {
    await sql`insert into flag_overrides ("switch", scope, user_id, value, updated_by) values (${sw}, 'user', ${userId}, 'on', 'probe:welcome-strip')`;
  }
  for (const w of WIDTHS) await firstRun(browser, w, email);
  if (STAGE !== "first-run") {
    // Cards in, no deck: the dashboard. Twelve catalog cards with a printing, owned once each.
    await sql`insert into collection_items (user_id, oracle_id, quantity, set_code, collector_number)
              select ${userId}, p.oracle_id, 1, p.set_code, p.collector_number
              from (select distinct on (oracle_id) oracle_id, set_code, collector_number from printings order by oracle_id, set_code) p
              limit 12`;
    for (const w of WIDTHS) {
      await dashboard(browser, w, email);
      // Back to undismissed, with its credits, for the next width (and for a kept account's contact sheet).
      await sql`update credit_grants set revoked_units = 0 where user_id = ${userId} and source = 'welcome'`;
      await sql`update user_prefs set welcome_strip_dismissed_at = null where user_id = ${userId}`;
    }
    // A deck in: every row can open.
    const [{ id: deckId }] = await sql`insert into decks (user_id, name, commander_oracle_id)
      select ${userId}, 'Probe deck', oracle_id from cards where type_line like 'Legendary Creature%' limit 1 returning id`;
    for (const w of WIDTHS) {
      await withDeck(browser, w, email, deckId);
      await sql`update user_prefs set welcome_strip_dismissed_at = null where user_id = ${userId}`;
    }
  }
} finally {
  await browser.close();
  if (KEEP) console.log(`INFO  kept ${email} (${userId}); remove it with WELCOME_PROBE_CLEAN=${email}`);
  else await removeUser(userId);
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
