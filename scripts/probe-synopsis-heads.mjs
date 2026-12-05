// probe:synopsis-heads: D5, the precon synopsis modal's head (design/design_handoff_the99_synopsis_modals,
// Precon.dc.html), at 1300x900 and 390x844, pressing the real "View full overview" control on the precon page:
//
// 1. The modal's head carries the commander-art band: 150px tall at 1300, 112px at 390, the image loaded, above the sections.
// 2. The band is the SHOWN EDITION's box commander (catalog printing, never the reader's copy): the plain edition and the
//    Collector's Edition (`?edition=collector`) each draw their own crop.
// 3. The kicker (`synopsis-aside`) is drawn once, in the head and not the body, on one line.
//
// It also presses the Versions tab's `Overview for this version` link on a signed-in user's deck, with marker `deck_synopses` and
// `deck_version_synopses` rows, and checks the same head (band, kicker, band above the record line).
//
// It seeds ONE marker `precon_synopses` row for a precon that has a Collector's Edition twin (local-dev holds none) and deletes
// it in its `finally`. It writes nothing else. Point it at a dev server on local-dev or a scratch branch.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";

const STAGING_BRANCH = "br-polished-pond-a6e63y0b";
const PRODUCTION_BRANCH = "br-noisy-violet-a6vw4ess";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const baseHost = new URL(BASE).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(baseHost)) throw new Error(`probe:synopsis-heads refuses PROBE_BASE ${BASE}; it runs against a local server only.`);
const sql = neon(DATABASE_URL);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === STAGING_BRANCH || branch === PRODUCTION_BRANCH) {
  throw new Error(`probe:synopsis-heads refuses branch ${branch ?? "(unknown)"}; point DATABASE_URL at local-dev or a scratch branch.`);
}

let failures = 0;
function report(label, ok, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` - ${detail}` : ""}`);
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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
  if (!userId) throw new Error("Signed in but Clerk reports no user.");
  return userId;
}

const { loadOpenPrecon } = await import("../src/lib/precons/open-read.ts");
const { linesFingerprint } = await import("../src/lib/public/precon-overview.ts");
const { synopsisPreconContractVersion } = await import("../src/lib/synopsis/limits.ts");

// A precon with a Collector's Edition twin whose two commanders both carry a crop. Each edition is checked against its own
// loaded crop (the twin falls back to the card crop when its printing has none; `assembleCollector`'s unit test pins the twin's own printing).
const twins = await sql`select p.file_name as file, t.file_name as twin from precons p join precons t on t.twin_of = p.file_name where p.twin_of is null order by p.file_name`;
let pick = null;
for (const t of twins) {
  const open = await loadOpenPrecon("probe-synopsis-heads", t.file);
  if (!open || open.kind !== "precon" || !open.collector) continue;
  const crop = (cards) => cards.find((c) => c.isCommander)?.artCropUri ?? null;
  const plain = crop(open.cards);
  const collector = crop(open.collector.cards);
  if (plain && collector) { pick = { file: t.file, open, plain, collector }; break; }
}
if (!pick) throw new Error("no precon with a Collector's Edition whose commanders carry a crop on local-dev");

const content = { verdicts: ["overview", "primer", "keyCards", "weaknesses"].map((section) => ({ section, status: "ok", failed: 0, total: 0 })), overview: "A probe overview for the head band.", primer: null, keyCards: null, weaknesses: null, cards: {} };
const contract = synopsisPreconContractVersion();
await sql`delete from precon_synopses where precon_file = ${pick.file} and contract_version = ${contract} and role_basis = 'labels'`;

// The fingerprint the public (landing) read computes from the raw lines; the signed-in page computes the same.
const fpLines = (await sql`select oracle_id, quantity, is_commander from precon_cards where file_name = ${pick.file} order by position`)
  .map((l) => ({ oracleId: l.oracle_id, quantity: l.quantity, isCommander: l.is_commander }));
const fingerprint = linesFingerprint(fpLines);

await clerkSetup();
const browser = await chromium.launch();
// The signed-out landing draws only with the app-wide PUBLIC_LANDING_ENABLED row on; local-dev has none. The probe adds its own
// marker row (updated_by) when absent and removes only that one.
const hadLanding = (await sql`select 1 from flag_overrides where switch = 'PUBLIC_LANDING_ENABLED' and scope = 'app'`).length > 0;
try {
  if (!hadLanding) await sql`insert into flag_overrides (switch, scope, value, updated_by) values ('PUBLIC_LANDING_ENABLED', 'app', 'on', 'probe-synopsis-heads')`;
  await sql`insert into precon_synopses (precon_file, contract_version, role_basis, list_fingerprint, input_hash, model, content, current)
    values (${pick.file}, ${contract}, 'labels', ${fingerprint}, 'probe-synopsis-heads', 'stub', ${JSON.stringify(content)}::jsonb, true)`;

  for (const vp of [{ label: 1300, width: 1300, height: 900 }, { label: 390, width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
    const page = await context.newPage();
    await signIn(page);
    for (const [edition, expected] of [["plain", pick.plain], ["collector", pick.collector]]) {
      const url = `${BASE}/decks/precons/${encodeURIComponent(pick.file)}${edition === "collector" ? "?edition=collector" : ""}`;
      await page.goto("about:blank");
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const block = page.locator('[data-testid="precon-overview"]');
      await block.waitFor({ state: "visible", timeout: 30_000 });
      // Hydration first: a press before it is dropped.
      await page.waitForTimeout(2500);
      await block.getByRole("button").first().click();
      const modal = page.locator('[data-testid="receipt-modal"]');
      await modal.waitFor({ state: "visible", timeout: 10_000 });
      await page.waitForTimeout(500);
      const m = await modal.evaluate((el) => {
        const kicker = el.querySelector('[data-testid="synopsis-aside"]');
        const band = el.querySelector("img[alt='']");
        const kr = kicker?.getBoundingClientRect();
        const br = band?.parentElement?.getBoundingClientRect();
        return {
          kickers: el.querySelectorAll('[data-testid="synopsis-aside"]').length,
          kickerAboveBand: Boolean(kr && br && kr.bottom <= br.top + 1),
          kickerOneLine: Boolean(kr && kr.height < 24),
          bandHeight: br ? Math.round(br.height) : null,
          bandLoaded: Boolean(band && band.complete && band.naturalWidth > 0),
          bandSrc: band ? band.getAttribute("src") : null,
        };
      });
      const want = vp.label === 1300 ? 150 : 112;
      report(`${vp.label} ${edition}: the head draws the band, ${want}px tall, loaded`, m.bandHeight === want && m.bandLoaded, JSON.stringify(m));
      report(`${vp.label} ${edition}: the band is the shown edition's box commander crop`, m.bandSrc === expected, `${m.bandSrc} vs ${expected}`);
      report(`${vp.label} ${edition}: the kicker is drawn once, above the band, on one line`, m.kickers === 1 && m.kickerAboveBand && m.kickerOneLine, JSON.stringify(m));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/precon-${vp.label}-${edition}.png` });
      await page.keyboard.press("Escape");
    }
    await context.close();
  }

  // ---- The landing page's precon card (public, signed out): the same head through the shared modal (H7). ----
  for (const vp of [{ label: 1300, width: 1300, height: 900 }, { label: 390, width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const card = page.locator('[data-testid="precon-card"]').first();
    // The landing's list of Overviews is cached for an hour (`readPreconsWithOverview`): a dev server that read it before the marker
    // row existed stores it empty. Clear `.next/dev/cache/fetch-cache`, restart it and load no page before this probe.
    await card.waitFor({ state: "attached", timeout: 30_000 }).catch((e) => { throw new Error(`no landing precon card (stale cached list?): ${e.message}`); });
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    await card.click();
    const modal = page.locator('[data-testid="receipt-modal"]');
    await modal.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForTimeout(500);
    const m = await modal.evaluate((el) => {
      const kicker = el.querySelector('[data-testid="synopsis-aside"]');
      const band = el.querySelector("img[alt='']");
      const kr = kicker?.getBoundingClientRect();
      const br = band?.parentElement?.getBoundingClientRect();
      const mr = el.getBoundingClientRect();
      const root = document.documentElement;
      return {
        kickers: el.querySelectorAll('[data-testid="synopsis-aside"]').length,
        kickerAboveBand: Boolean(kr && br && kr.bottom <= br.top + 1),
        kickerOneLine: Boolean(kr && kr.height < 24),
        bandHeight: br ? Math.round(br.height) : null,
        bandLoaded: Boolean(band && band.complete && band.naturalWidth > 0),
        noOverflow: root.scrollWidth <= root.clientWidth && mr.left >= -1 && mr.right <= root.clientWidth + 1,
      };
    });
    const want = vp.label === 1300 ? 150 : 112;
    report(`${vp.label} landing: the modal's head draws the band, ${want}px tall, loaded, kicker once above it on one line`, m.bandHeight === want && m.bandLoaded && m.kickers === 1 && m.kickerAboveBand && m.kickerOneLine, JSON.stringify(m));
    report(`${vp.label} landing: no horizontal overflow, the modal inside the viewport`, m.noOverflow, JSON.stringify(m));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/landing-${vp.label}.png` });
    await modal.getByRole("button", { name: /close/i }).first().click();
    await modal.waitFor({ state: "hidden", timeout: 5000 }).then(
      () => report(`${vp.label} landing: Close dismisses the modal`, true),
      () => report(`${vp.label} landing: Close dismisses the modal`, false, "still visible"),
    );
    await context.close();
  }

  // ---- The Versions modal: the version's synopsis, pressed from its expanded row on the Versions tab. ----
  {
    const vctx0 = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const vpage0 = await vctx0.newPage();
    const userId = await signIn(vpage0);
    await vctx0.close();
    const { resolveCommanderPrintingsByDeck } = await import("../src/lib/decks/printings.ts");
    const cands = await sql`select dv.id as version_id, dv.deck_id, dv.commander_oracle_id as oracle, c.art_crop_uri as catalog_crop
      from deck_versions dv join decks d on d.id = dv.deck_id join cards c on c.oracle_id = dv.commander_oracle_id
      where d.user_id = ${userId} and c.art_crop_uri is not null
        and not exists (select 1 from deck_version_synopses s where s.version_id = dv.id)
      order by dv.committed_at desc limit 1`;
    if (cands.length === 0) {
      report("the Versions modal: a user deck with an unpinned version", false, "none on this branch");
    } else {
      const v = cands[0];
      const own = await resolveCommanderPrintingsByDeck(userId, [{ deckId: v.deck_id, commanderOracleId: v.oracle }]);
      const expected = own.get(v.deck_id)?.artCropUri ?? v.catalog_crop;
      const marker = "probe-synopsis-heads-version";
      const [syn] = await sql`insert into deck_synopses (deck_id, user_id, fingerprint, contract_version, model, precon_file, status, outcome, content)
        values (${v.deck_id}, ${userId}, ${marker}, ${contract}, 'stub', ${marker}, 'done', 'survived', ${JSON.stringify(content)}::jsonb) returning id`;
      try {
        await sql`insert into deck_version_synopses (version_id, synopsis_id) values (${v.version_id}, ${syn.id})`;
        for (const vp of [{ label: 1300, width: 1300, height: 900 }, { label: 390, width: 390, height: 844 }]) {
          const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
          const page = await context.newPage();
          await signIn(page);
          await page.goto("about:blank");
          await page.goto(`${BASE}/decks/${v.deck_id}?tab=versions`, { waitUntil: "domcontentloaded" });
          const rows = page.locator("button[aria-expanded]").filter({ hasText: /^v\d/ });
          await rows.first().waitFor({ state: "visible", timeout: 30_000 });
          await page.waitForTimeout(2500);
          const rowCount = await rows.count();
          let pressed = false;
          for (let i = 0; i < rowCount && !pressed; i += 1) {
            await rows.nth(i).click();
            const link = page.locator('[data-testid="synopsis-version-link"]');
            if (await link.first().waitFor({ state: "visible", timeout: 4000 }).then(() => true, () => false)) {
              await link.first().click();
              pressed = true;
            }
          }
          if (!pressed) { report(`${vp.label} versions: the entry link opens`, false, "no row drew the link"); await context.close(); continue; }
          const modal = page.locator('[data-testid="receipt-modal"]');
          await modal.waitFor({ state: "visible", timeout: 10_000 });
          await page.waitForTimeout(500);
          const m = await modal.evaluate((el) => {
            const kicker = el.querySelector('[data-testid="synopsis-aside"]');
            const band = el.querySelector("img[alt='']");
            const record = el.querySelector('[data-testid="synopsis-version-record"]');
            const kr = kicker?.getBoundingClientRect();
            const br = band?.parentElement?.getBoundingClientRect();
            const rr = record?.getBoundingClientRect();
            return {
              kickers: el.querySelectorAll('[data-testid="synopsis-aside"]').length,
              kickerAboveBand: Boolean(kr && br && kr.bottom <= br.top + 1),
              kickerOneLine: Boolean(kr && kr.height < 24),
              bandAboveRecord: Boolean(br && rr && br.bottom <= rr.top + 1),
              bandHeight: br ? Math.round(br.height) : null,
              bandLoaded: Boolean(band && band.complete && band.naturalWidth > 0),
              bandSrc: band ? band.getAttribute("src") : null,
            };
          });
          const want = vp.label === 1300 ? 150 : 112;
          report(`${vp.label} versions: the head draws the band, ${want}px tall, loaded, above the record line`, m.bandHeight === want && m.bandLoaded && m.bandAboveRecord, JSON.stringify(m));
          report(`${vp.label} versions: the band is the deck header's crop of the version's commander`, m.bandSrc === expected, `${m.bandSrc} vs ${expected}`);
          report(`${vp.label} versions: the kicker is drawn once, above the band, on one line`, m.kickers === 1 && m.kickerAboveBand && m.kickerOneLine, JSON.stringify(m));
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/versions-${vp.label}.png` });
          await page.keyboard.press("Escape");
          await context.close();
        }
      } finally {
        await sql`delete from deck_version_synopses where version_id = ${v.version_id} and synopsis_id = ${syn.id}`.catch((e) => report("unpin the marker", false, String(e)));
        await sql`delete from deck_synopses where id = ${syn.id} and fingerprint = ${marker}`.catch((e) => report("delete the marker synopsis", false, String(e)));
      }
    }
  }
} finally {
  await sql`delete from flag_overrides where switch = 'PUBLIC_LANDING_ENABLED' and scope = 'app' and updated_by = 'probe-synopsis-heads'`
    .catch((e) => report("delete the marker flag row", false, String(e)));
  await sql`delete from precon_synopses where precon_file = ${pick.file} and contract_version = ${contract} and role_basis = 'labels' and input_hash = 'probe-synopsis-heads'`
    .catch((e) => report("delete the marker row", false, String(e)));
  await browser.close();
}
if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
