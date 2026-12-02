import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const sql = neon(DATABASE_URL);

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

// probe:walkthrough-b5 — walkthrough B5 (3.4), at 390x844 and 1300x900, against a real Postgres.
//   The combo sheet opened from the Collection draws the printing the reader OWNS for EVERY piece, not only the
//   opened card. The fixture is Vito, Thorn of the Dusk Rose + Exquisite Blood (the walkthrough's case) when the
//   catalog holds the pair, else the first two-card combo whose pieces each have a printing other than the
//   catalog default: the account holds BOTH pieces in that non-default printing, the Two-card combos view lists
//   the pair, and the sheet it opens must draw each plate with the owned printing's art. Red on main: the
//   opened card follows its own row, the partner follows the catalog (`cards.image_uri`).
// WRITES (the account's holding of the two pieces, put back in `finally`): scratch branch only
// (`assertScratchBranch` reads the connection's `neon.branch_id`).
//   PROBE_BASE=http://localhost:3213 node scripts/probe-walkthrough-b5.mjs
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
assertScratchBranch(branch, "probe:walkthrough-b5");

async function pickFixture() {
  const pair = (rows) => {
    const by = new Map();
    for (const r of rows) by.set(r.variant_id, [...(by.get(r.variant_id) ?? []), r]);
    return [...by.values()].find((g) => g.length === 2) ?? null;
  };
  const query = (named) => sql`
    select v.variant_id, c.oracle_id, c.name, c.image_uri as default_uri,
           p.scryfall_id, p.set_code, p.collector_number, p.image_uri as owned_uri
    from spellbook_variants v
    join spellbook_variant_cards vc on vc.variant_id = v.variant_id
    join cards c on c.oracle_id = vc.oracle_id
    join lateral (select p.* from printings p where p.oracle_id = c.oracle_id and p.image_uri is not null
                  and p.image_uri <> coalesce(c.image_uri, '') order by p.scryfall_id limit 1) p on true
    where v.card_count = 2 and cardinality(v.requires_template_ids) = 0
      and (${named} = false or v.variant_id in (
        select v2.variant_id from spellbook_variants v2
        join spellbook_variant_cards a on a.variant_id = v2.variant_id join cards ca on ca.oracle_id = a.oracle_id
        join spellbook_variant_cards b on b.variant_id = v2.variant_id join cards cb on cb.oracle_id = b.oracle_id
        where ca.name like 'Vito, Thorn of the Dusk Rose%' and cb.name = 'Exquisite Blood'))
    order by v.variant_id, c.name limit 400`;
  return pair(await query(true)) ?? pair(await query(false));
}

const visible = (locator) => locator.filter({ visible: true }).first();

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  const saved = [];
  let ids = [];
  let userId = null;
  try {
    const context = await browser.newContext({ viewport: WIDTHS[0].viewport });
    const page = await context.newPage();
    userId = await signIn(page);
    const fx = await pickFixture();
    if (!fx) throw new Error("No two-card combo with a non-default printing on each piece in this catalog.");
    ids = fx.map((r) => r.oracle_id);
    console.log(`fixture: ${fx.map((r) => r.name).join(" + ")}`);
    // The account's own holding of the two pieces is set aside and replaced by one non-default copy of each.
    for (const r of fx) saved.push(...(await sql`select * from collection_items where user_id = ${userId} and oracle_id = ${r.oracle_id}`));
    await sql`delete from collection_items where user_id = ${userId} and oracle_id = any(${ids})`;
    for (const r of fx) {
      await sql`insert into collection_items (user_id, oracle_id, quantity, set_code, scryfall_id, collector_number, finish)
                values (${userId}, ${r.oracle_id}, 1, ${r.set_code}, ${r.scryfall_id}, ${r.collector_number}, 'nonfoil')`;
    }

    for (const { label, viewport } of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.goto(`${BASE}/collection?combos=both`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("[data-combos-view]", { timeout: 30_000 });
      await page.waitForSelector("[data-combo-pair]", { timeout: 20_000 }).catch(() => null);
      const pairCard = page.locator("[data-combo-pair]").filter({ hasText: fx[0].name }).filter({ hasText: fx[1].name }).first();
      const found = (await pairCard.count()) > 0;
      report(`${label}px · the Two-card combos view lists ${fx[0].name} + ${fx[1].name}`, found, found ? "listed" : `pair not drawn; ${await page.locator("[data-combo-pair]").count()} pairs, first: ${(await page.locator("[data-combo-pair]").first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 120)}`);
      if (!found) continue;
      if (label === 1300) await visible(pairCard.getByRole("button", { name: "How it works" })).click();
      else await pairCard.click();
      await page.waitForSelector("[data-plates]", { timeout: 20_000 }).catch(() => null);
      const plates = await page.evaluate(() =>
        [...document.querySelectorAll("[data-plate]")].map((plate) => {
          const urls = [...plate.querySelectorAll("*")].map((el) => getComputedStyle(el).backgroundImage).filter((b) => b && b !== "none");
          const imgs = [...plate.querySelectorAll("img")].map((i) => i.currentSrc || i.src);
          return { text: plate.textContent ?? "", art: [...urls, ...imgs].join(" | ") };
        }),
      );
      report(`${label}px · the sheet draws two plates`, plates.length === 2, `${plates.length} plates`);
      for (const r of fx) {
        const plate = plates.find((p) => p.text.includes(r.name));
        const owned = (r.owned_uri ?? "").split("?")[0];
        const ok = !!plate && owned !== "" && plate.art.includes(owned);
        report(`${label}px · ${r.name} draws the owned printing`, ok, plate ? `owned ${r.set_code} ${r.collector_number}; drawn ${plate.art.slice(0, 140) || "(none)"}` : "no plate");
      }
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/b5-combo-sheet-${label}.png` });
      await page.keyboard.press("Escape");
    }
  } finally {
    try {
      if (userId && ids.length) {
        await sql`delete from collection_items where user_id = ${userId} and oracle_id = any(${ids})`;
        for (const row of saved) {
          await sql`insert into collection_items (user_id, oracle_id, quantity, set_code, scryfall_id, collector_number, finish, condition)
                    values (${row.user_id}, ${row.oracle_id}, ${row.quantity}, ${row.set_code}, ${row.scryfall_id}, ${row.collector_number}, ${row.finish}, ${row.condition})`;
        }
      }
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
