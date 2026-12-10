// probe:token-chip: a token's tile says TOKEN in the caption's chip slot above the name (token chip addendum R3).
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on /collection?quick=token with one fixture token:
//  - the `[data-token-tag]` chip sits on the tile's META line, above the name (chip bottom <= name top), inside the
//    meta line's box (nothing clipped) and drawn as an outline, not a border (the shared slot box);
//  - the sub-line (`tile-sub`) holds the set code alone: no chip, text equals the set code;
//  - the chip reads `token` (the copy key lowercased) and the tile's accessible text carries it;
//  - no availability marker on the tile (a token never claims one).
// Mutation that fails it: put the TOKEN tag back in the tile's sub-line (`nameSub`) and drop the chip from the meta line.
//
// Fixture: one token, one printing and a hand count of 3 for the signed-in account; deleted in a `finally`. Needs a
// server on local-dev or a scratch branch. Refuses staging and production by `neon.branch_id`.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:token-chip
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`refusing branch ${branch ?? "(unknown)"}`);

const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }];
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
async function signIn(page) {
  await clerkSetup();
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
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
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const id = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!id) throw new Error("Clerk sign-in finished with no user id");
  return id;
}

const made = { token: null };
let userId = null;
const NAME = "Probe Chip Treasure";

async function seed() {
  const id = randomUUID();
  made.token = id;
  const [art] = await sql`select image_uri from cards where image_uri is not null limit 1`;
  await sql`insert into tokens (oracle_id, name, type_line, colors, power, toughness, layout) values (${id}, ${NAME}, ${"Token Artifact — Treasure"}, ${[]}, ${null}, ${null}, ${"token"})`;
  await sql`insert into token_printings (scryfall_id, token_oracle_id, set_code, collector_number, image_uri, image_uri_small, finishes) values (${randomUUID()}, ${id}, ${"tpch"}, ${"1"}, ${art.image_uri}, ${art.image_uri}, ${["nonfoil"]})`;
  await sql`insert into token_hand_counts (user_id, token_oracle_id, quantity) values (${userId}, ${id}, ${3})`;
}

async function cleanup() {
  if (!made.token) return;
  const id = made.token;
  for (const [label, run] of [
    ["hand printings", () => sql`delete from token_hand_printings where token_printing_id in (select scryfall_id from token_printings where token_oracle_id = ${id})`],
    ["hand counts", () => sql`delete from token_hand_counts where token_oracle_id = ${id}`],
    ["ownership", () => sql`delete from token_ownership where token_oracle_id = ${id}`],
    ["printings", () => sql`delete from token_printings where token_oracle_id = ${id}`],
    ["token", () => sql`delete from tokens where oracle_id = ${id}`],
  ]) {
    try { await run(); } catch (error) { report(`cleanup: ${label}`, false, String(error?.message ?? error)); }
  }
}


const frame = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function shot(page, label) {
  if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/token-chip-${label}.png` });
}

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.goto(`${BASE}/collection?quick=token&view=grid`, { waitUntil: "domcontentloaded" });
    await page.getByText(NAME).first().waitFor({ timeout: 60_000 });
    await frame(page);
    const m = await page.evaluate((name) => {
      const tile = [...document.querySelectorAll("button")].filter((b) => b.offsetParent !== null).find((b) => b.textContent?.includes(name));
      if (!tile) return { found: false };
      const chip = tile.querySelector("[data-token-tag]");
      const sub = tile.querySelector('[data-testid="tile-sub"]');
      const r = (el) => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height }; };
      const nameEl = [...tile.querySelectorAll("span")].find((s) => s.textContent === name);
      const metaLine = chip?.parentElement ?? null;
      const cs = chip ? getComputedStyle(chip) : null;
      return {
        found: true,
        chip: chip ? { ...r(chip), text: chip.textContent, ariaHidden: chip.closest("[aria-hidden=true]") !== null, border: cs.borderTopWidth, outline: cs.outlineStyle } : null,
        meta: metaLine ? r(metaLine) : null,
        name: nameEl ? r(nameEl) : null,
        sub: sub ? { text: sub.textContent, hasChip: sub.querySelector("[data-token-tag]") !== null } : null,
        tileText: tile.textContent,
        availability: tile.querySelectorAll("[data-availability]").length,
      };
    }, NAME);
    await shot(page, `grid-${size.width}`);
    report(`${tag} token tile found`, m.found, JSON.stringify({ found: m.found }));
    if (!m.found) return;
    report(`${tag} chip on the meta line, in the tile`, !!m.chip && !!m.meta && !m.sub?.hasChip, JSON.stringify({ chip: !!m.chip, inSub: m.sub?.hasChip }));
    if (!m.chip) return;
    report(`${tag} chip above the name`, !!m.name && m.chip.bottom <= m.name.top + 0.5, `chip.bottom ${m.chip.bottom} name.top ${m.name?.top}`);
    report(`${tag} chip inside the meta line's box (not clipped)`, m.chip.top >= m.meta.top - 0.5 && m.chip.bottom <= m.meta.bottom + 0.5, `chip ${m.chip.top}-${m.chip.bottom} meta ${m.meta.top}-${m.meta.bottom}`);
    report(`${tag} chip is an outline, not a border`, m.chip.border === "0px" && m.chip.outline === "solid", `border ${m.chip.border} outline ${m.chip.outline}`);
    report(`${tag} chip reads token and is not hidden from assistive tech`, m.chip.text === "token" && !m.chip.ariaHidden && /token/.test(m.tileText ?? ""), JSON.stringify({ text: m.chip.text, hidden: m.chip.ariaHidden }));
    report(`${tag} sub-line is the set code alone`, !!m.sub && m.sub.text?.trim().toLowerCase() === "tpch", JSON.stringify(m.sub));
    report(`${tag} no availability marker on the tile`, m.availability === 0, `markers ${m.availability}`);
    // C3: the list row keeps its tag after the name (unchanged by R3).
    await page.goto(`${BASE}/collection?quick=token&view=rows`, { waitUntil: "domcontentloaded" });
    await page.getByText(NAME).first().waitFor({ timeout: 60_000 });
    await frame(page);
    const row = await page.evaluate((name) => {
      const tag = [...document.querySelectorAll("[data-token-tag]")].find((t) => t.offsetParent !== null);
      if (!tag) return null;
      return { text: tag.textContent, border: getComputedStyle(tag).borderTopWidth, rowText: tag.closest("li, [role=row], a, button, div")?.textContent ?? "" };
    }, NAME);
    report(`${tag} list row keeps its TOKEN tag (unchanged)`, !!row && row.text === "Token" && row.border === "1px", JSON.stringify(row && { text: row.text, border: row.border }));
    await shot(page, `rows-${size.width}`);
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch();
try {
  const ctx0 = await browser.newContext();
  const page0 = await ctx0.newPage();
  userId = await signIn(page0);
  await ctx0.close();
  await seed();
  for (const size of WIDTHS) await leg(browser, size);
} finally {
  try {
    await browser.close();
  } finally {
    await cleanup();
  }
}
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
