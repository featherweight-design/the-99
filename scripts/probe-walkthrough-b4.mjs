import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { onPage, onPageRole } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const TEMPLATE = process.env.PROBE_TEMPLATE_DECK ?? "a1111111-1111-1111-1111-111111111111";
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const sql = neon(DATABASE_URL);
const REFUSED = /refused: "([^"]+)"/.exec(readFileSync(new URL("../src/lib/copy/locked-cards.ts", import.meta.url), "utf8").split("remove: {")[1] ?? "")?.[1] ?? null;

const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
  return ok;
}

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
  // The About gate, cleared as `probe:verdict-block` clears it, with `greatest` so a checkout
  // pinned behind the database never lowers the stored value.
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await sql`
    insert into user_prefs (user_id, about_version_seen) values (${userId}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, userId);
  return userId;
}


// probe:walkthrough-b4 — walkthrough B4, at 390x844 and 1300x900, against a real Postgres.
//   8.3  A locked card cannot be removed from the deck list: pressing its ✕ draws the refusal under the row, the
//        card stays in `deck_cards`, its lock stays live; an unlocked card still removes. The server refuses too:
//        `removeCardFromDeck` is not reachable from the page for a locked card, so the guard is held by the
//        unit tests; this probe holds the button.
//   7.5  A precon started WITHOUT "I own this precon" draws the box printing for its pinned commander: a deck
//        led by Goblin Storm's Zada, pinned to the box's printing the way `writeImportedDeck` pins it, whose
//        commander the account holds no copy of, draws that printing's art on its /decks tile.
// WRITES (its own decks, deleted in `finally`; the account's holding of the commander is removed for the run):
// scratch branch only (`assertScratchBranch` reads the connection's `neon.branch_id`).
//   PROBE_BASE=http://localhost:3213 node scripts/probe-walkthrough-b4.mjs
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
assertScratchBranch(branch, "probe:walkthrough-b4");


async function buildLockedDeck(userId, name, made) {
  const [t] = await sql`select commander_oracle_id, partner_oracle_id from decks where id = ${TEMPLATE}`;
  if (!t) throw new Error(`No template deck ${TEMPLATE}.`);
  const [{ id }] = await sql`
    insert into decks (user_id, name, commander_oracle_id, partner_oracle_id, filled)
    values (${userId}, ${name}, ${t.commander_oracle_id}, ${t.partner_oracle_id}, true) returning id`;
  made.push(id);
  await sql`insert into deck_cards (deck_id, oracle_id, quantity, auto)
    select ${id}, oracle_id, quantity, false from deck_cards where deck_id = ${TEMPLATE}`;
  const [locked, free] = await sql`
    select dc.oracle_id, c.name from deck_cards dc join cards c on c.oracle_id = dc.oracle_id
    where dc.deck_id = ${id} and dc.quantity = 1 and c.type_line not like 'Basic Land%'
    order by dc.oracle_id limit 2`;
  await sql`insert into deck_locks (deck_id, oracle_id) values (${id}, ${locked.oracle_id})`;
  return { deckId: id, locked: { oracleId: locked.oracle_id, name: locked.name }, free: { oracleId: free.oracle_id, name: free.name } };
}
const holds = async (deckId, oracleId) =>
  (await sql`select 1 from deck_cards where deck_id = ${deckId} and oracle_id = ${oracleId}`).length > 0;
const lockLive = async (deckId, oracleId) =>
  (await sql`select 1 from deck_locks where deck_id = ${deckId} and oracle_id = ${oracleId} and removed_at is null`).length > 0;
async function until(check, ms = 8_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}
const visible = (locator) => locator.filter({ visible: true }).first();

async function run() {
  if (!REFUSED) throw new Error("Could not read the remove refusal from src/lib/copy/locked-cards.ts.");
  await clerkSetup();
  const browser = await chromium.launch();
  const made = [];
  let boxCrop = null, boxCropWas = null, boxId = null;
  try {
    const context = await browser.newContext({ viewport: WIDTHS[0].viewport });
    const page = await context.newPage();
    const userId = await signIn(page);

    for (const { label, viewport } of WIDTHS) {
      await page.setViewportSize(viewport);
      const tag = `${label}px`;
      const fx = await buildLockedDeck(userId, `Probe · b4 locked ${label}`, made);
      await page.goto(`${BASE}/decks/${fx.deckId}`, { waitUntil: "domcontentloaded" });
      const remove = visible(onPage(page, `[aria-label="Remove ${fx.locked.name}"]`));
      await remove.waitFor({ state: "visible", timeout: 30_000 });
      await remove.click();
      const said = await until(async () => (await onPage(page, `text="${REFUSED}"`).count()) > 0);
      const stillThere = await holds(fx.deckId, fx.locked.oracleId);
      const lockKept = await lockLive(fx.deckId, fx.locked.oracleId);
      report(`${tag} · a locked card's ✕ is refused with the copy`, said, `copy drawn: ${said}`);
      report(`${tag} · the locked card stays in the deck, locked`, stillThere && lockKept, `in deck_cards ${stillThere}, lock live ${lockKept}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/b4-locked-remove-${label}.png` });

      // The control still removes an unlocked card.
      // A one-copy row of an owner's deck removes through its ⋮ card menu (Maybeboard addendum-move); the ✕ elsewhere.
      const end = visible(onPage(page, `[aria-label="Remove ${fx.free.name}"], [aria-label="More for ${fx.free.name}"]`));
      const viaMenu = (await end.getAttribute("aria-label"))?.startsWith("More for ");
      await end.click();
      if (viaMenu) await visible(onPage(page, '[data-card-menu-row="remove"]')).click();
      const gone = await until(async () => !(await holds(fx.deckId, fx.free.oracleId)));
      report(`${tag} · an unlocked card still removes`, gone, `removed ${gone}`);
    }

    // 7.5: the box printing for an unowned precon's commander.
    const [box] = await sql`
      select pcd.oracle_id, c.name, pr.set_code, pr.collector_number, pr.scryfall_id, pr.image_uri, pr.art_crop_uri
      from precon_cards pcd join cards c on c.oracle_id = pcd.oracle_id
      join printings pr on pr.scryfall_id = pcd.scryfall_id
      where pcd.file_name = 'GoblinStorm_SLD' and pcd.is_commander limit 1`;
    if (!box) throw new Error("The catalog holds no Goblin Storm commander printing.");
    await sql`delete from collection_items where user_id = ${userId} and oracle_id = ${box.oracle_id}`;
    // The local catalog stores no crop for this box printing, so the tile would fall back to the oracle crop
    // whatever the code does. Give the printing the crop its own image implies (scratch only, put back in `finally`).
    boxId = box.scryfall_id;
    boxCropWas = box.art_crop_uri;
    boxCrop = box.image_uri.replace("/normal/", "/art_crop/");
    await sql`update printings set art_crop_uri = ${boxCrop} where scryfall_id = ${box.scryfall_id}`;
    const [{ id: deckId }] = await sql`
      insert into decks (user_id, name, commander_oracle_id, filled)
      values (${userId}, 'Probe · b4 box commander', ${box.oracle_id}, true) returning id`;
    made.push(deckId);
    await sql`insert into deck_printings (deck_id, oracle_id, set_code, collector_number)
      values (${deckId}, ${box.oracle_id}, ${box.set_code}, ${box.collector_number})`;
    for (const { label, viewport } of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
      const srcs = await (async () => {
        const link = page.locator(`a[href="/decks/${deckId}"]`).first();
        await link.waitFor({ state: "attached", timeout: 30_000 });
        await link.scrollIntoViewIfNeeded();
        await page.waitForTimeout(2500);
        // The art may be an <img> or a CSS background; read both from the tile that holds this deck's link.
        return link.evaluate((a) => {
          const tile = a.closest("[data-deck-tile]") ?? a.parentElement?.parentElement ?? a;
          const urls = [...tile.querySelectorAll("img")].map((i) => i.currentSrc || i.src);
          for (const el of tile.querySelectorAll("*")) {
            const m = /url\("?([^")]+)"?\)/.exec(getComputedStyle(el).backgroundImage);
            if (m) urls.push(m[1]);
          }
          return urls.map((u) => decodeURIComponent(u));
        });
      })();
      const drawsBox = srcs.some((s) => s.includes(box.scryfall_id));
      report(`${label}px · an unowned precon's commander draws the box printing`, drawsBox, `${box.name} ${box.set_code} ${box.collector_number}; images: ${srcs.map((s) => s.slice(0, 160)).join(" | ")}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/b4-box-commander-${label}.png` });
    }
  } finally {
    try {
      if (boxId) await sql`update printings set art_crop_uri = ${boxCropWas} where scryfall_id = ${boxId}`;
      for (const id of made) await sql`delete from decks where id = ${id}`;
    } catch (err) {
      console.error("cleanup failed:", err);
      failures += 1;
    }
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
