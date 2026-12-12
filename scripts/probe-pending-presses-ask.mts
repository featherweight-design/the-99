// probe:pending-presses-ask: Ask, Ask instead and Offer on a friend's spares answer at the press (pending-presses handoff,
// PR 1). Pressed for real at 390 (touch) and 1300, with every server action's reply held 2 s:
//  - the pressed button draws the busy edge (`[data-busy-edge]`) and `aria-busy` within FAST_MS, keeps its label, and is not
//    `disabled`; nothing else in the sheet is disabled or dimmed below opacity 1;
//  - a second press on the same button sends nothing;
//  - a press on ANOTHER row stays live and queues behind the first on the card's lane: it sends only after the first answers,
//    and as Ask instead (it withdraws the ask the first one made);
//  - a refusal (the friend stopped sharing under the reader) stops the edge and says the failed line under that row, in the
//    sheet, with no toast over it;
//  - Offer (a friend's wishlist wants a card the signed-in account can spare) draws the same edge and keeps its label.
// On main the pressed button is `disabled` with no edge, a refusal is a toast, and a press on another row sends at once, so every
// one of these legs fails there.
//
// FIXTURE: its own per-run friends (a collection row each, a direct spare share to the signed-in account), purged in a `finally`.
// The Offer leg only READS the signed-in account's collection (skipped with a note when it offers no spare card); the one write
// on that account is a per-user FRIEND_LINKS_ENABLED override, removed in the `finally`. Writes only those rows, through the dev
// server's database: local-dev or a scratch branch, never staging or production.
//   PROBE_BASE=http://localhost:3611 E2E_AUDIT_USER_EMAIL=...+clerk_test@... pnpm probe:pending-presses-ask
import { randomUUID } from "node:crypto";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { nativeDisabled } from "./lib/native-disabled.mjs";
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
const FAST_MS = 400;
const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];
const DIALOG = '[role="dialog"]';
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
const friends = await import("../src/lib/social/friends");
const { shareSparesWithFriend, loadOwnOffered } = await import("../src/lib/social/spares");
const { applyCollectionChange } = await import("../src/lib/collection/write");
const { purgeAccount } = await import("../src/lib/account/purge");

const run = Date.now().toString(36);
const created: string[] = [];
let overrideUser: string | null = null;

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

/** Hold every server action POST on the page for `DELAY_MS`; `held` counts the ones that left the page. */
async function holdActions(page: Page) {
  const state = { held: 0 };
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) {
      state.held++;
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
    await route.continue();
  });
  return state;
}

/** A page tour (first visit to a friend's page) covers the page: Esc ends it, as its close does. */
async function endTour(page: Page) {
  for (let i = 0; i < 3; i++) {
    if (!(await page.locator("[data-tour-card]").first().waitFor({ state: "visible", timeout: 2500 }).then(() => true, () => false))) return;
    await page.keyboard.press("Escape");
    await page.locator("[data-tour-card]").first().waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  }
}

/** A friend (per-run) who shares spares with the viewer directly and holds one copy of `card`. */
async function seedFriend(viewerId: string, viewerPublic: string, name: string, card: string) {
  const id = `probe-pp-${name.toLowerCase()}-${run}`;
  created.push(id);
  const profile = await friends.ensureProfile(id, name);
  const { rows: pr } = await db.execute<{ set_code: string; collector_number: string; scryfall_id: string }>(sql`
    select set_code, collector_number, scryfall_id from printings where oracle_id = ${card} order by scryfall_id limit 1`);
  const { befriendIn } = friends;
  await db.transaction((tx) => befriendIn(tx, viewerId, id));
  if (!(await shareSparesWithFriend(id, viewerPublic, true))) throw new Error(`shareSparesWithFriend refused (${name})`);
  const res = await applyCollectionChange(id, {
    kind: "add",
    items: [{ oracleId: card, setCode: pr[0].set_code, collectorNumber: pr[0].collector_number, scryfallId: pr[0].scryfall_id, finish: "nonfoil" as const, condition: null, quantity: 1 }],
  }, { id: randomUUID() });
  if (res.status !== "applied") throw new Error(`collection add refused: ${res.status}`);
  return { id, name, publicId: profile.publicId };
}

await clerkSetup();
const browser = await chromium.launch();
try {
  const boot = await browser.newContext({ viewport: WIDTHS[1] });
  const userId = await signIn(await boot.newPage());
  await boot.close();
  await db.execute(sql`insert into flag_overrides ("switch", scope, user_id, value, note, updated_by)
    select 'FRIEND_LINKS_ENABLED', 'user', ${userId}, 'on', 'probe:pending-presses-ask', 'probe'
    where not exists (select 1 from flag_overrides where "switch" = 'FRIEND_LINKS_ENABLED' and scope = 'user' and user_id = ${userId})`);
  overrideUser = userId;
  const me = await friends.ensureProfile(userId, "Probe");

  // A card the signed-in account does not own, with a printing: the friends' shared spare.
  const { rows: pick } = await db.execute<{ oracle_id: string }>(sql`
    select c.oracle_id from cards c where exists (select 1 from printings p where p.oracle_id = c.oracle_id)
      and not exists (select 1 from collection_items ci where ci.user_id = ${userId} and ci.oracle_id = c.oracle_id) order by c.oracle_id limit 1`);
  const card = pick[0].oracle_id;

  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone });
    const page = await context.newPage();
    await signIn(page);
    await db.execute(sql`delete from spare_requests where asker_user_id = ${userId} and holder_user_id like 'probe-pp-%'`);
    const first = await seedFriend(userId, me.publicId, `Aa${w.name}`, card);
    const second = await seedFriend(userId, me.publicId, `Bb${w.name}`, card);
    const third = await seedFriend(userId, me.publicId, `Cc${w.name}`, card);
    const sheetRow = (pid: string) => page.locator(`${DIALOG} li[data-friend="${pid}"]`);
    const askIn = (pid: string) => sheetRow(pid).locator('[data-testid="friend-spare-ask"]');

    // The flag snapshot is cached for a little: reload until the tile shows.
    for (let i = 0; i < 12; i++) {
      await page.goto(`${BASE}/friends/${first.publicId}/spares`, { waitUntil: "domcontentloaded" });
      if (await page.locator('[data-testid="spare-tile-press"]').first().waitFor({ timeout: 8_000 }).then(() => true, () => false)) break;
    }
    await page.waitForTimeout(1500); // hydration: a press before it is lost
    await endTour(page);
    await page.locator('[data-testid="spare-tile-press"]').first().click();
    await askIn(first.publicId).waitFor({ state: "visible", timeout: 20_000 });
    await page.waitForTimeout(700); // the sheet's own entrance
    const hold = await holdActions(page);

    // 1. The press: busy edge and aria-busy at once, label kept, nothing locked or dimmed.
    const button = askIn(first.publicId);
    const label = ((await button.textContent()) ?? "").trim();
    const t = Date.now();
    await button.click();
    await button.locator("[data-busy-edge]").waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
    const took = Date.now() - t;
    check(w.name, "Ask draws the busy edge at the press, server still held", took < FAST_MS && hold.held === 1, `${took} ms, ${hold.held} held`);
    check(w.name, "the pressed button is aria-busy", (await button.getAttribute("aria-busy")) === "true");
    check(w.name, "the pressed button keeps its label", ((await button.textContent()) ?? "").trim() === label, label);
    const locked = await page.evaluate((sel) => {
      const dialog = document.querySelector(sel);
      if (!dialog) return { disabled: -1, dim: -1 };
      const disabled = [...dialog.querySelectorAll("button")].filter((b) => (b as HTMLButtonElement).disabled).length;
      const dim = [...dialog.querySelectorAll("button, li")].filter((el) => Number(getComputedStyle(el).opacity) < 1).length;
      return { disabled, dim };
    }, DIALOG);
    check(w.name, "no control in the sheet is disabled", locked.disabled === 0, `${locked.disabled} disabled`);
    check(w.name, "nothing in the sheet is dimmed below opacity 1", locked.dim === 0, `${locked.dim} dimmed`);

    // 2. A second press on the same button sends nothing.
    await button.click({ force: true });
    await page.waitForTimeout(300);
    check(w.name, "a second press sends nothing", hold.held === 1, `${hold.held} held`);

    // 3. Another row stays pressable; its press sends only after the first answers.
    await askIn(second.publicId).click();
    await page.waitForTimeout(500);
    check(w.name, "another row's press waits behind the first on the card's lane", hold.held === 1, `${hold.held} held`);
    await page.waitForFunction(() => document.querySelectorAll('[role="dialog"] [data-busy-edge]').length === 0 || true, null, { timeout: 100 }).catch(() => {});
    await page.waitForTimeout(DELAY_MS + 800);
    check(w.name, "it sends once the first answers", hold.held === 2, `${hold.held} held`);
    await page.waitForTimeout(DELAY_MS + 800);
    const askedIds = (await db.execute<{ asker: string; status: string }>(sql`
      select holder_user_id as asker, status from spare_requests where asker_user_id = ${userId} and oracle_id = ${card} order by created_at`)).rows;
    console.log("row two says:", ((await sheetRow(second.publicId).innerText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 200));
    const openNow = askedIds.filter((r) => r.status === "open");
    check(w.name, "the second press moved the ask: one open ask, to the second friend", openNow.length === 1 && openNow[0].asker === second.id, JSON.stringify(openNow));

    // 4. A refusal: the third friend stops sharing under the reader. The edge stops, the line shows under the row, no toast.
    await shareSparesWithFriend(third.id, me.publicId, false);
    await askIn(third.publicId).click();
    await askIn(third.publicId).locator("[data-busy-edge]").waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
    check(w.name, "a press that will be refused still draws the edge at the press", (await askIn(third.publicId).locator("[data-busy-edge]").count()) === 1);
    await page.waitForTimeout(DELAY_MS * 2 + 1500);
    const rowAlert = sheetRow(third.publicId).locator('[role="alert"]');
    check(w.name, "the refusal says its line under the row", (await rowAlert.count()) === 1, (await rowAlert.first().textContent().catch(() => "")) ?? "");
    check(w.name, "the edge has stopped", (await askIn(third.publicId).locator("[data-busy-edge]").count()) === 0);
    const outside = await page.evaluate((sel) => [...document.querySelectorAll('[role="alert"]')].filter((a) => !a.closest(sel)).length, DIALOG);
    check(w.name, "no toast over the sheet", outside === 0, `${outside} alert(s) outside the sheet`);
    await page.screenshot({ path: `${process.env.PROBE_SHOTS ?? "/tmp"}/pending-presses-ask-${w.name}.png` }).catch(() => {});

    // 5. Offer: a friend whose wishlist wants a card the signed-in account can spare (read only).
    const { rows: held } = await db.execute<{ oracle_id: string }>(sql`select distinct oracle_id from collection_items where user_id = ${userId} and quantity >= 2 limit 400`);
    const offered = held.length ? [...(await loadOwnOffered(userId, held.map((h) => h.oracle_id))).keys()] : [];
    if (!offered.length) {
      console.log(`SKIP [${w.name}] Offer: the signed-in account offers no spare card`);
    } else {
      const wanter = `probe-pp-wanter${w.name}-${run}`;
      created.push(wanter);
      const wp = await friends.ensureProfile(wanter, `Dd${w.name}`);
      await db.transaction((tx) => friends.befriendIn(tx, userId, wanter));
      await db.execute(sql`insert into wishlist_items (user_id, oracle_id, quantity) values (${wanter}, ${offered[0]}, 1)`);
      await page.keyboard.press("Escape");
      // A navigation the app's own address write cut short (net::ERR_ABORTED) is tried once more.
      for (let i = 0; i < 2; i++) {
        try { await page.goto(`${BASE}/friends/${wp.publicId}/wishlist`, { waitUntil: "domcontentloaded" }); break; }
        catch (e) { if (i || !String((e as Error).message).includes("ERR_ABORTED")) throw e; }
      }
      await page.locator('[data-testid="have-press"]').first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      await endTour(page);
      await page.locator('[data-testid="have-press"]').first().click();
      const offer = page.locator('[data-testid="have-offer"]').first();
      await offer.waitFor({ state: "visible", timeout: 15_000 });
      await page.waitForTimeout(700);
      const olabel = ((await offer.textContent()) ?? "").trim();
      const before = hold.held;
      const t2 = Date.now();
      await offer.click();
      await offer.locator("[data-busy-edge]").waitFor({ timeout: FAST_MS + 1500 }).catch(() => {});
      const edgeMs = Date.now() - t2;
      await page.waitForTimeout(900); // the held request reaches the route a beat after the edge draws; the 2 s hold has not run out
      check(w.name, "Offer draws the busy edge at the press, server still held", edgeMs < FAST_MS && (await offer.locator("[data-busy-edge]").count()) === 1 && (await page.locator('[data-testid="have-offered"]').count()) === 0, `${edgeMs} ms, ${hold.held - before} held`);
      check(w.name, "Offer is aria-busy, keeps its label and is not disabled", (await offer.getAttribute("aria-busy")) === "true" && ((await offer.textContent()) ?? "").trim() === olabel && !(await nativeDisabled(offer)), olabel);
      await page.locator('[data-testid="have-offered"]').first().waitFor({ timeout: DELAY_MS + 15_000 }).catch(() => {});
      check(w.name, "the Offered mark replaces the button once the server answers", (await page.locator('[data-testid="have-offered"]').count()) === 1);
    }
    await context.close();
  }
} finally {
  if (overrideUser) {
    await db.execute(sql`delete from flag_overrides where "switch" = 'FRIEND_LINKS_ENABLED' and scope = 'user' and user_id = ${overrideUser} and note = 'probe:pending-presses-ask'`)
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
