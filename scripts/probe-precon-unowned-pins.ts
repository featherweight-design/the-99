// AN UNOWNED PRECON START DRAWS ONE PRINTING EVERYWHERE (walkthrough 7.5). A precon started without
// "I own this precon" pins the box's printing for every card and holds none of them. The deck tiles read the
// commander's art through `resolveCommanderPrintingsByDeck` (the pin), the deck page used the owned-only
// reader (so an unowned card fell to the oracle printing), and the box's foil never reached a card the
// player did not hold. Proved against a real Postgres by calling the real `startPreconDeck`, `getDeckDetail`
// and the tile reader.
//
// Cases, for Goblin Storm and Wretched Ranks started unowned:
//   a  the deck page's commander art and printing equal the tile reader's, and name the box's printing
//   b  every list card the deck pins draws the pinned printing's art, never the oracle printing's
//   c  the commander's film is the box's (Wretched Ranks' commander is foil in the box, Goblin Storm's is not)
// And for Limit Break's Collector's Edition (every copy foil in the box), started unowned:
//   d  (Limit Break's Collector's Edition, every copy foil in the box) a card the box prints foil carries the film on the deck page
//
//   e  `printingPicks`, the payload card details open on, names the pinned printing for the commander and every pinned
//      list card (it held only owned cards' picks, so card details reverted to the default printing and foil)
//
// Red on main: a and b fail (the page draws the oracle printing), c fails (no film), e fails (no pick).
//
// It writes decks under a per-run `user_id` and purges that account in a `finally`, after the branch guard:
// `PRECON_PINS_PROBE_BRANCH` must name the branch the URL reports; staging, production and local-dev are refused by id.
//
//   PRECON_PINS_PROBE_URL=<scratch branch URL> PRECON_PINS_PROBE_BRANCH=br-… pnpm probe:precon-unowned-pins
import { sql } from "drizzle-orm";
import { requireEnv } from "./lib/env.mjs";

const PROTECTED = new Set(["br-polished-pond-a6e63y0b", "br-noisy-violet-a6vw4ess", "br-patient-hall-a6nbonvo"]);
const { PRECON_PINS_PROBE_BRANCH: BRANCH, PRECON_PINS_PROBE_URL: url } = requireEnv(["PRECON_PINS_PROBE_BRANCH", "PRECON_PINS_PROBE_URL"]);
if (PROTECTED.has(BRANCH)) throw new Error(`probe:precon-unowned-pins: ${BRANCH} is staging, production or local-dev; it writes`);
process.env.DATABASE_URL = url;

const USER = `probe-precon-unowned-pins-${Date.now()}`;
let failures = 0;
let guarded = false;
// Loaded after DATABASE_URL is set: the db module reads it at import.
let fixture: typeof import("../src/db").db;
let start: typeof import("../src/lib/precons/start").startPreconDeck;
let getDeckDetail: typeof import("../src/lib/decks/read").getDeckDetail;
let resolveCommanderPrintingsByDeck: typeof import("../src/lib/decks/printings").resolveCommanderPrintingsByDeck;

function check(label: string, actual: unknown, expected: unknown): boolean {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
  if (!ok) failures += 1;
  return ok;
}
async function rows<T>(q: ReturnType<typeof sql>): Promise<T[]> {
  return (await fixture.execute(q)).rows as T[];
}

/** Each deck's pinned printing's art for a card, straight from the catalog. */
async function pinnedImage(deckId: string, oracleId: string): Promise<string | null> {
  const [r] = await rows<{ image: string | null }>(sql`
    select p.image_uri image from deck_printings dp
    join printings p on p.oracle_id = dp.oracle_id and p.set_code = dp.set_code and p.collector_number = dp.collector_number
    where dp.deck_id = ${deckId}::uuid and dp.oracle_id = ${oracleId}::uuid`);
  return r?.image ?? null;
}

async function plain(file: string, label: string, boxFoil: boolean) {
  const deckId = await start(USER, file, `Probe ${label}`);
  const detail = await getDeckDetail(deckId, USER, undefined);
  if (!detail) throw new Error(`${label}: deck page read nothing`);
  const [{ commander_oracle_id: cmd }] = await rows<{ commander_oracle_id: string }>(sql`select commander_oracle_id from decks where id = ${deckId}::uuid`);
  const tile = (await resolveCommanderPrintingsByDeck(USER, [{ deckId, commanderOracleId: cmd }])).get(deckId);
  const want = await pinnedImage(deckId, cmd);
  check(`a · ${label}: the page's commander art is the pin's`, detail.commander.imageUri, want);
  check(`a · ${label}: and the tile reader's`, tile?.imageUri, want);
  check(`a · ${label}: and the printing the tile names`, [detail.commander.printedSetCode?.toUpperCase(), detail.commander.printedCollectorNumber], [tile?.setCode, tile?.collectorNumber]);
  check(`c · ${label}: the commander's film is the box's on the page`, detail.commander.foil, boxFoil ? "foil" : undefined);
  check(`c · ${label}: and on the tile reader`, tile?.foil, boxFoil ? "foil" : undefined);
  let wrong = 0;
  for (const c of detail.cards) {
    const pin = await pinnedImage(deckId, c.oracleId);
    if (pin && c.imageUri !== pin) wrong += 1;
  }
  check(`b · ${label}: every pinned list card draws its pinned printing`, wrong, 0);
  const pins = await rows<{ oracle_id: string; set_code: string; collector_number: string }>(sql`
    select oracle_id, set_code, collector_number from deck_printings where deck_id = ${deckId}::uuid`);
  const missed = pins.filter((p) => {
    const pick = detail.printingPicks?.[p.oracle_id];
    return !pick || pick.setCode.toLowerCase() !== p.set_code.toLowerCase() || pick.collectorNumber !== p.collector_number;
  }).length;
  check(`e · ${label}: printingPicks (what card details open on) names the pin for all ${pins.length} pinned cards`, missed, 0);
}

async function run() {
  ({ db: fixture } = await import("../src/db"));
  ({ startPreconDeck: start } = await import("../src/lib/precons/start"));
  ({ getDeckDetail } = await import("../src/lib/decks/read"));
  ({ resolveCommanderPrintingsByDeck } = await import("../src/lib/decks/printings"));
  const [{ branch }] = await rows<{ branch: string | null }>(sql`select current_setting('neon.branch_id', true) as branch`);
  if (!branch || branch !== BRANCH || PROTECTED.has(branch)) {
    throw new Error(`refusing to run against ${branch}: this probe writes decks. PRECON_PINS_PROBE_BRANCH must name the scratch branch the URL reports.`);
  }
  console.log(`branch ${branch}`);
  guarded = true;

  await plain("GoblinStorm_SLD", "Goblin Storm", false);
  await plain("WretchedRanks_FDC", "Wretched Ranks", true);

  const ce = await start(USER, "LimitBreakCollectorSEditionFinalFantasyVii_FIC", "Probe Limit Break CE");
  const detail = await getDeckDetail(ce, USER, undefined);
  if (!detail) throw new Error("CE: deck page read nothing");
  const [boxFoil] = await rows<{ oracle_id: string }>(sql`
    select pc.oracle_id from precon_cards pc where pc.file_name = 'LimitBreakCollectorSEditionFinalFantasyVii_FIC'
      and pc.foil_quantity >= pc.quantity and pc.foil_quantity > 0 and pc.oracle_id <> ${detail.commander.oracleId}::uuid limit 1`);
  const row = detail.cards.find((c) => c.oracleId === boxFoil?.oracle_id);
  check("d · a card the box prints foil carries the film on the deck page", row?.foil, "foil");
}

run()
  .catch((err) => { failures += 1; console.error(err); })
  .finally(async () => {
    if (guarded) await (await import("../src/lib/account/purge")).purgeAccount(USER).catch((err) => { failures += 1; console.error("purge failed", err); });
    console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} failure(s).`);
    process.exit(failures === 0 ? 0 : 1);
  });
