// A printing picked in a deck's card details shows at once, without waiting for the pick's server write.
//
// Walked in a real browser at 1300x900 and 390x844: open a deck card that the account holds in two or
// more printings, hold the `setDeckPrinting` action for HOLD_MS, press a printing tile that is not the
// checked one, close the details and reopen them INSIDE the hold, and check (1) the tile is checked at
// the press, (2) the reopened details still show the pick, and (3) the write then stores it. Nothing
// reloads the page. It does not assert the deck rows' art (rows draw no img; see the PR).
//
// It finds its own fixture BY QUERY (a card the signed-in account holds in two or more printings with
// art) and FAILS when there is none. It writes one deck under that account and deletes it in a `finally`.
// Point it at `local-dev`, never production or staging.
//
// Run: `node scripts/probe-deck-print-pick-sticks.mjs`. PROBE_BASE picks the server.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL, DATABASE_URL } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "CLERK_SECRET_KEY",
  "DATABASE_URL",
]);
const EMAIL = process.env.PROBE_USER_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const sql = neon(DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const HOLD_MS = 6000;
const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}: ${detail}`);
  if (!ok) failures += 1;
  return ok;
}

let restorePrefs = null;
let deckId = null;

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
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
    [EMAIL, process.env.E2E_AUDIT_USER_PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user.id);
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  const prior = await captureAboutSeen(userId);
  restorePrefs = () => restoreAboutSeen(prior);
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}

/** A card the account holds in two or more printings that each have art. */
async function findFixture(userId) {
  const [row] = await sql`
    select c.oracle_id, c.name
    from collection_items ci
    join cards c using (oracle_id)
    join printings p on p.oracle_id = ci.oracle_id
      and lower(p.set_code) = lower(ci.set_code) and p.collector_number = ci.collector_number
    where ci.user_id = ${userId} and ci.quantity > 0 and p.image_uri is not null
      and c.name not like '%//%' and c.commander_legal
    group by c.oracle_id, c.name
    having count(distinct (lower(ci.set_code), ci.collector_number)) >= 2
    order by c.name limit 1`;
  return row ?? null;
}

async function main() {
  const [{ id: branch }] = await sql`select current_setting('neon.branch_id', true) as id`;
  if (!branch || branch === PRODUCTION || branch === STAGING || process.env.VERCEL_ENV === "production") {
    throw new Error(`refusing to write a fixture to ${branch ?? "(unknown)"}: point DATABASE_URL at local-dev`);
  }
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const userId = await signIn(page);
    const card = await findFixture(userId);
    if (!report("fixture", card !== null, card ? card.name : "no card held in two printings here, NOT a pass")) return;
    const [lead] = await sql`
      select oracle_id from cards where commander_legal and type_line ilike 'Legendary Creature%'
      order by oracle_id limit 1`;
    const [deck] = await sql`
      insert into decks (user_id, name, commander_oracle_id)
      values (${userId}, 'probe:deck-print-pick-sticks', ${lead.oracle_id}) returning id`;
    deckId = deck.id;
    await sql`insert into deck_cards (deck_id, oracle_id, quantity) values (${deckId}, ${card.oracle_id}, 1)`;

    for (const width of WIDTHS) {
      const tag = `@${width.label}`;
      await sql`delete from deck_printings where deck_id = ${deckId}`;
      await page.setViewportSize(width.viewport);
      await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
      const trigger = () => onPage(page, `[aria-label^="View details for ${card.name}"]`).filter({ visible: true }).first();
      await trigger().waitFor({ state: "visible", timeout: 30_000 });
      await trigger().click();
      const modal = page.locator('[role="dialog"][aria-labelledby="card-modal-title"]');
      await modal.waitFor({ state: "visible", timeout: 30_000 });
      // The printings region is behind the Set line's trigger, one instance per meta block.
      const toggle = modal.getByRole("button", { name: /Choose which one this deck uses/ }).filter({ visible: true }).first();
      if (width.label === 390 && !(await toggle.isVisible().catch(() => false))) {
        // The phone sheet keeps the Set line behind its expand control.
        await modal.getByRole("button", { name: /^(Show all details|All details)/ }).filter({ visible: true }).first().click();
      }
      await toggle.waitFor({ state: "visible", timeout: 15_000 }).catch(async (e) => {
        console.log(await modal.locator("button, [role=button]").evaluateAll((els) => els.filter((b) => b.offsetParent).map((b) => `${b.getAttribute("aria-label") ?? b.textContent?.trim().slice(0, 40)}|exp=${b.getAttribute("aria-expanded")}|ctl=${b.getAttribute("aria-controls")}`)));
        throw e;
      });
      await toggle.click();
      const group = modal.getByRole("radiogroup").filter({ visible: true }).first();
      await group.waitFor({ state: "visible", timeout: 30_000 });
      const tiles = group.getByRole("radio");
      const n = await tiles.count();
      const unchecked = [];
      for (let i = 0; i < n; i++) if ((await tiles.nth(i).getAttribute("aria-checked")) !== "true") unchecked.push(i);
      if (!report(`a second printing to pick ${tag}`, unchecked.length > 0, `${n} tiles`)) continue;
      const target = tiles.nth(unchecked[0]);
      // The label's state words change with the pick; the printing's name and number do not.
      const label = ((await target.getAttribute("aria-label")) ?? "").split(", ").slice(0, 2).join(", ");
      // Hold the pick's server action so the answer cannot be what draws the pick: whatever shows inside the
      // hold was drawn by the page itself, at the press.
      await page.route("**/*", async (route) => {
        if (route.request().method() === "POST" && route.request().headers()["next-action"] && (route.request().postData() ?? "").includes(deckId)) {
          await new Promise((r) => setTimeout(r, HOLD_MS));
        }
        await route.continue();
      });
      const pressedAt = Date.now();
      await target.click();
      const pickedChecked = await group.getByRole("radio", { name: label }).first().getAttribute("aria-checked");
      report(`the picked tile is checked at once ${tag}`, pickedChecked === "true", `aria-checked=${pickedChecked}`);
      console.log(`    t+${Date.now() - pressedAt}ms checked`);
      await modal.getByRole("button", { name: "Close card details" }).filter({ visible: true }).first().click();
      await modal.waitFor({ state: "hidden" });
      console.log(`    t+${Date.now() - pressedAt}ms closed`);
      await trigger().click();
      await modal.waitFor({ state: "visible", timeout: 30_000 });
      if (width.label === 390 && !(await modal.getByRole("button", { name: /Choose which one this deck uses/ }).filter({ visible: true }).first().isVisible().catch(() => false))) {
        await modal.getByRole("button", { name: /^(Show all details|All details)/ }).filter({ visible: true }).first().click();
      }
      await modal.getByRole("button", { name: /Choose which one this deck uses/ }).filter({ visible: true }).first().click();
      console.log(`    t+${Date.now() - pressedAt}ms reopened`);
      if (process.env.PROBE_DEBUG) console.log("    tiles", JSON.stringify(await modal.getByRole("radiogroup").filter({ visible: true }).first().getByRole("radio").evaluateAll((els) => els.map((e) => `${e.getAttribute("aria-checked")}:${e.getAttribute("aria-label")}`))), "want", label);
      const reopened = await modal.getByRole("radiogroup").filter({ visible: true }).first().getByRole("radio", { name: label }).first().getAttribute("aria-checked");
      report(`reopened details show the pick inside the hold ${tag}`, reopened === "true", `aria-checked=${reopened}`);
      const inFlight = Date.now() - pressedAt;
      report(`the read finished inside the hold ${tag}`, inFlight < HOLD_MS, `${inFlight}ms of ${HOLD_MS}ms`);
      await page.waitForTimeout(HOLD_MS + 2000);
      await page.unroute("**/*");
      const [stored] = await sql`select set_code, collector_number from deck_printings where deck_id = ${deckId} and oracle_id = ${card.oracle_id}`;
      report(`the pick is stored ${tag}`, Boolean(stored), JSON.stringify(stored ?? null));
      await modal.getByRole("button", { name: "Close card details" }).filter({ visible: true }).first().click();
      await modal.waitFor({ state: "hidden" });
    }
  } finally {
    if (deckId) await sql`delete from decks where id = ${deckId}`.catch((e) => { failures += 1; console.error(e); });
    if (restorePrefs) await restorePrefs().catch((e) => { failures += 1; console.error(e); });
    await browser.close();
  }
}

main()
  .catch((error) => {
    failures += 1;
    console.error(error);
  })
  .finally(() => {
    console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
