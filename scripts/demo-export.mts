// demo:export: the landing demo's committed data (plan 2026-11-08-public-landing-demo.md, PR 6). It runs the signed-in
// pages' own reads against the fictional fixture (Chandra Nalaar, `docs/agents/fictional-fixture.md`) and writes what the
// drawing halves take as props into `src/lib/demo/projected.generated.ts`, a committed file the demo reads instead of any
// table. Steps here: 1 collection, 2 commanders, 3 Help me choose (the stored read), 4 the three decks (Ashling, Giada,
// Zimone), 5 Analysis (the stored reading) and the Overview (the stored synopsis), 6 Suggested changes (the stored v2 run),
// 7 Giada's Proposed cuts and Zimone's Mana Balance and Top off, 8 Which deck needs it most?, the Buy step's cheaper cards, and the Precon Upgrade step (the
// stored run on Prismari Artistry, format 3; addendum A5).
// Steps 3, the Overview, 6, 7's cuts, 8 and the Precon Upgrade run read or check the rows the paid run (`demo:generate`) stored, found by the ids its
// summary JSON names, so they need `--run`. The name scan also holds every deck name the source database has (`withSourceDeckNames`).
//
// NO MODEL CALL AND NO CREDIT: never `pressFitsReadAction`, never a run. But some reads here WRITE on the scratch branch, as
// the signed-in surface's do when a player opens it, so even the dry run is not read-only to the database; it never writes
// a file without `--write`. The reads that write:
//   - `readTuningState` and `readSynopsisState`: reap an abandoned run.
//   - `readStoredReading`: rebuilds and stores a reading an older PROFILE_VERSION wrote, as the page does.
//   - `loadCutsPanel` (`readCutsPanel`'s read): reaps the deck's stale cuts runs (refunding their pending calls) and records
//     History's count row (`recordToolCount`, `deck_tool_counts`).
//   - `loadManaPanel` (`readManaBalance`'s read): records History's count row (`recordToolCount`).
//   - `readFitsRead` (`readFitsReadAction`'s read): reaps the reader's stale reads of the card (`reapFitsReads`).
//   - `readUpgrade` (the Precon Upgrade panel's read): reaps the reader's abandoned runs on the precon (`reapUpgrades`).
// It needs a database, and takes it from THE SHELL ONLY, as `demo:generate` does:
//
// Run it through `pnpm demo:export`: the script preloads `scripts/lib/no-next-cache.cjs`, because reads it shares with the
// app (step 7's Proposed cuts) go through `unstable_cache`, which raises outside a request.
//   DEMO_DATABASE_URL='<the fixture branch's connection string>' pnpm demo:export --run scripts/out/demo-generate-<ts>.json
//                                         # dry run: checks, prints, writes no file (without --run, steps 3, Overview, 6, 7's cuts and 8 are skipped)
//   DEMO_DATABASE_URL='<...>' pnpm demo:export --run scripts/out/demo-generate-<ts>.json --write   # writes src/lib/demo/projected.generated.ts
//   DEMO_DATABASE_URL='<...>' pnpm demo:export --merge=cardDetails [--write]
//                                         # free reads only, into the committed file: replaces the named keys (`MERGERS`), keeps
//                                         # the rest, refuses when the fixture has drifted from the file; no --run, no stored row. A dry run that would refuse exits 1.
//
// It refuses, before the first read: a `.env` that sets `DEMO_DATABASE_URL`; a database whose `neon.branch_id` is
// production, staging or local-dev or is unknown (`assertScratchBranch`); a database that does not hold the fixture's
// five decks at their fixed ids (`ABOUT_DECK_IDS`). It refuses to WRITE without `--run`, when the name scan
// (`src/lib/demo/name-scan.ts`, with the fixture's own lists in `scripts/lib/demo-scan-rules.ts`) finds an email, a handle,
// an account id or a profile URL in the data (or a person or free text outside the fixture's invented names), when a stored
// read is not done, or when the collection stats and the list disagree. It never prints the connection string, and writes
// no id of a Clerk account: the owner is found from the played deck's own row and used only in memory.
import "./lib/env.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { neon } from "@neondatabase/serverless";
import { ENV_PATH } from "./lib/env.mjs";
import { ABOUT_DECK_IDS } from "./lib/fictional-fixture/rng";
import { SHARED } from "./lib/fictional-fixture/cast";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { withSourceDeckNames } from "./lib/demo-scan-rules";
import { scanNames } from "../src/lib/demo/name-scan";
import { encodeDemo } from "../src/lib/demo/wire";
import { projected as committedFile } from "../src/lib/demo/projected";
import { CARD_DETAILS_FORMAT, decodeCardDetails, mergeCardChunks } from "../src/lib/demo/card-details";
import { committedCardChunks } from "../src/lib/demo/card-details/all";
import type { DemoCardData, DemoCardDetails, DemoDeckCombo } from "../src/lib/demo/project-cards";
import type { DemoDeckRole } from "../src/lib/demo/project-decks";

const OUT = fileURLToPath(new URL("../src/lib/demo/projected.generated.ts", import.meta.url));
/** The card details' own chunk (`card-details.ts`): fetched on the first press, not with the step data. */
const CARD_OUT = (chunk: string) => fileURLToPath(new URL(`../src/lib/demo/card-details/${chunk}.generated.ts`, import.meta.url));
/** How many cards and commanders the demo shows: the boards draw a handful, and a longer list only costs the visitor bytes. */
const COLLECTION_WINDOW = 12;
const COMMANDER_WINDOW = 3;

const args = parseArgs({ options: { write: { type: "boolean", default: false }, run: { type: "string" }, merge: { type: "string" }, upgrade: { type: "string" }, suggested: { type: "string" }, fits: { type: "string" } } }).values;

// `--run scripts/out/demo-generate-<timestamp>.json`: the paid run's summary, which names the stored row each model tool
// wrote (`steps[].stored`). Steps 3 (Help me choose), 5's Overview, 6 (Suggested changes), 7's Proposed cuts and 8 (Which
// deck) read or check those rows by id, so they need it; without it a dry run lists them as skipped and `--write` refuses.
type RunSummary = { steps: { step: string; status: string; stored: Record<string, string | null> | null }[] };
const run: RunSummary | null = args.run ? (JSON.parse(readFileSync(args.run, "utf8")) as RunSummary) : null;
// `--merge=<key>[,<key>]`: free reads only, into the COMMITTED file (`MERGERS`, below). It takes no `--run`: a merge reads no
// stored model row, so it can run on a fresh fixture after the paid run's branch is gone. The mergers that read a
// stored run, `upgrade`, `suggested` and `fits`, take its id as `--upgrade <id>`, `--suggested <id>` or `--fits <id>` (a read of the stored row, never a press).
const mergeKeys = args.merge !== undefined ? [...new Set(args.merge.split(",").map((k) => k.trim()).filter((k) => k.length > 0))] : null;
if (mergeKeys && run) throw new Error("demo:export: --merge and --run are exclusive; a merge reads no stored model row.");
if (mergeKeys?.length === 0) throw new Error("demo:export: --merge names no key.");
if (args.write && !run && !mergeKeys) throw new Error("demo:export --write needs --run <the paid run's summary JSON>: the model tools' stored rows are found by it.");
const storedId = (step: string, key: string): string | null => run?.steps.find((r) => r.step === step && r.status === "ok")?.stored?.[key] ?? null;
// Help me choose's wish is the one `demo:generate` typed; read from its source so the two cannot drift.
const generateSource = readFileSync(fileURLToPath(new URL("./demo-generate.mjs", import.meta.url)), "utf8");
const WISH = /const WISH = "([^"]+)";/.exec(generateSource)?.[1];
if (!WISH) throw new Error("demo:export: could not find `const WISH = \"...\"` in scripts/demo-generate.mjs.");

// --- The database: the shell's, never `.env`'s. -------------------------------------------------------------------
const dotenvText = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, "utf8") : "";
if (/^\s*(export\s+)?DEMO_DATABASE_URL\s*=/m.test(dotenvText)) {
  throw new Error("demo:export: .env sets DEMO_DATABASE_URL. Take it out; it is read from the shell only.");
}
const DB_URL = process.env.DEMO_DATABASE_URL?.trim();
if (!DB_URL) throw new Error("demo:export: set DEMO_DATABASE_URL in this shell to the fixture branch's connection string (never read from .env).");
const sql = neon(DB_URL);
const [{ branch }] = (await sql`select current_setting('neon.branch_id', true) as branch`) as { branch: string | null }[];
assertScratchBranch(branch, "demo:export");
console.log(`database: neon branch ${branch} (not production, staging or local-dev)`);

// The fixture: the five decks at their fixed ids, all one owner. The owner's id stays in memory.
const ids = Object.values(ABOUT_DECK_IDS);
const owners = (await sql`select distinct user_id from decks where id = any(${ids}::uuid[])`) as { user_id: string }[];
const have = (await sql`select count(*)::int as n from decks where id = any(${ids}::uuid[])`) as { n: number }[];
if (have[0].n !== ids.length || owners.length !== 1) {
  throw new Error(`demo:export: this database does not hold the fictional fixture (${have[0].n} of ${ids.length} decks, ${owners.length} owners). Run pnpm fixtures:about on a scratch branch first.`);
}
const userId = owners[0].user_id;

// `src/db` reads DATABASE_URL at import, so it is set (over `.env`'s) before any loader is imported. Every loader and every
// module that reaches `src/db` is imported dynamically below, after this line; a static import of one would read `.env`'s.
process.env.DATABASE_URL = DB_URL;
const { loadBrowseCards, markComboPartners } = await import("../src/lib/collection/browse-read");
const { loadAvailability } = await import("../src/lib/decks/availability-query");
const { getCollectionStats } = await import("../src/lib/home/summary");
const { loadCommanderRankings } = await import("../src/lib/commanders/rankings");
const { resolveFlagsStrict } = await import("../src/lib/flags/snapshot");
const { projectAnalysis, projectChoose, projectCollection, projectCommanders, projectOverview, projectSuggested } = await import("../src/lib/demo/project");
const { loadTheRead } = await import("../src/lib/intake/run-store");
const { loadResultsPage } = await import("../src/lib/intake/rows");
const { loadReadDecks } = await import("../src/lib/intake/the-read-load");
const { loadIntakeThemes } = await import("../src/lib/intake/search");
const { answersOf, emptyParams } = await import("../src/lib/intake/params");
const { trialFigureRows } = await import("../src/lib/intake/trial-rows");
const { readStoredReading } = await import("../src/lib/profile/stored");
const { loadDeckProfile } = await import("../src/lib/profile/load");
const { computeReadingBenchmarks } = await import("../src/lib/benchmarks/reading");
const { readSynopsisState } = await import("../src/lib/synopsis/read");
const { readTuningState, tuningInputs } = await import("../src/lib/decks/tuning-read");

const env = await resolveFlagsStrict(userId);
const [{ cards: held, comboPairs }, stats, availability] = await Promise.all([loadBrowseCards(userId), getCollectionStats(userId), loadAvailability(userId)]);
// The fixture holds tokens too (`extras.ts`, for About); the demo's collection is its cards, as the stats count them.
const cards = held.filter((c) => c.kind !== "token");
await markComboPartners(userId, cards, comboPairs.rows);
// The two reads are the page's own and must agree: a place head counting one set of cards over a grid drawn from another is wrong.
if (stats.uniqueCards !== cards.length) {
  throw new Error(`demo:export: the collection stats count ${stats.uniqueCards} distinct cards but the list holds ${cards.length}; nothing written.`);
}

const PLAYED = ABOUT_DECK_IDS.played;
const skipped: string[] = [];
/** Anything that would make a committed file wrong rather than merely short: `--write` refuses while there is one. */
const failures: string[] = [];

// --- Step 5l-c: card details for every card a press in the demo opens (`demoCardIds`). ----------------------------------
// The modal's own read (`loadCardDetail`, behind `getCardDetail`), called with the owner and no deck scope, as a press from
// the collection makes it. Free reads only: catalog rows and the fixture's collection, decks and prices; the projection drops
// the account's own fields and the paid Find a deck door, and refuses a field it does not know. A card that does not read
// refuses the write (its press would open a modal that fails), and so does one whose prices, copies or proxies read
// failed (`failedReads`; a failed combos or bracket-facts read looks like an empty one and cannot be told apart).
const { CARD_CHUNKS, CARD_CHUNK_BUDGETS, TOP_OFF_OPENABLE, onCommittedClock, chunkCardIds, cardDetailBytes, cardSetDrift, deckComboOverrides, deckIdsIn, demoCardIds, demoDeckCardIds, detailsDisagree, failedReads, projectCardDetails, utf8Bytes } = await import("../src/lib/demo/project-cards");
const { guidedCardIds } = await import("../src/lib/demo/guided-cards");
const { exampleBuild } = await import("../src/lib/guided/example");
/** The Guided build step's cards: its example is a committed run of its own (`example-build.json`), not a step this file writes. */
const GUIDED_IDS = guidedCardIds(exampleBuild.run);
const { packCardDetails, packPrices, unpackPrices } = await import("../src/lib/demo/card-details-pack");
/** Reads `ids` two at a time: a card-detail read starts up to seven queries at once, of the pool's ten, and a side read that
 *  times out in a queue settles to null (`failedReads`). Each result is settled, so one failure does not lose the batch. */
async function inPairs<T>(ids: readonly string[], read: (id: string) => Promise<T>): Promise<Map<string, PromiseSettledResult<T>>> {
  const out = new Map<string, PromiseSettledResult<T>>();
  for (let i = 0; i < ids.length; i += 2) {
    const batch = ids.slice(i, i + 2);
    const settled = await Promise.allSettled(batch.map(read));
    batch.forEach((id, j) => out.set(id, settled[j]));
  }
  return out;
}

/** The fixture owner's deck ids, read once: every deck a card names must be one of them. */
let ownDeckIds: Promise<Set<string>> | undefined;
const ownDecks = () => (ownDeckIds ??= sql`select id from decks where user_id = ${userId}`.then((rows) => new Set((rows as { id: string }[]).map((r) => r.id))));

async function readCardDetails(openable: readonly string[]): Promise<DemoCardDetails> {
  const { loadCardDetail } = await import("../src/lib/collection/card-detail");
  const detailRead = new Map<string, Awaited<ReturnType<typeof loadCardDetail>>>();
  for (const [id, r] of await inPairs(openable, (id) => loadCardDetail(userId, id, undefined, env))) {
    if (r.status === "fulfilled") detailRead.set(id, r.value);
    else failures.push(`card details: the read failed for ${id}`);
  }
  let cardDetails: DemoCardDetails = {};
  try {
    cardDetails = projectCardDetails(openable, detailRead);
  } catch (e) {
    failures.push(`card details: ${(e as Error).message}`);
  }
  for (const f of failedReads(cardDetails)) failures.push(`card details: a read failed for ${f}`);
  // Every deck a card names is one of the fixture owner's: an id from anywhere else refuses the write.
  const own = await ownDecks();
  const strayDecks = [...deckIdsIn(cardDetails)].filter((id) => !own.has(id));
  if (strayDecks.length > 0) failures.push(`card details: ${strayDecks.length} deck id(s) that are not the fixture owner's`);
  return cardDetails;
}

/**
 * Each deck step's own read of its cards' combos (`demoDeckCardIds`), kept where it differs from `cardDetails` (`deckComboOverrides`):
 * the deck page's modal reads combos against its deck (`comboScopeIds`, the commanders apart), which sets a partner's in-deck
 * state, `inScope` and the Add foot. The read is `loadCardDetail`'s own combo read with that deck's scope (`card-detail.ts`),
 * called directly so a failure throws into `failures` instead of reading as a card with no combos.
 */
async function readDeckCombos(steps: Pick<Committed, "collection" | "choose" | "decks" | "suggested" | "cuts" | "topOff" | "mana" | "fits"> & Partial<Pick<Committed, "buyWays">>, details: DemoCardDetails, only?: Record<DemoDeckRole, string[]>) {
  const { loadCardCombos, CARD_COMBOS_SHORTLIST } = await import("../src/lib/combos/near-combos");
  const { comboScopeIds } = await import("../src/lib/decks/combo-scope");
  const byRole = demoDeckCardIds(steps);
  const scoped = { played: new Map<string, DemoDeckCombo>(), over: new Map<string, DemoDeckCombo>(), under: new Map<string, DemoDeckCombo>() };
  for (const role of ["played", "over", "under"] as const) {
    const deck = steps.decks[role];
    const scope = { oracleIds: comboScopeIds(deck), commanderOracleIds: [deck.commander.oracleId, ...(deck.partner ? [deck.partner.oracleId] : [])] };
    const ids = only ? only[role] : byRole[role];
    for (const [id, r] of await inPairs(ids, (oracleId) => loadCardCombos({ userId, oracleId, maxPieces: 2, cap: CARD_COMBOS_SHORTLIST, deck: scope, store: "manapool" }))) {
      if (r.status === "rejected") failures.push(`deck combos: the ${role} deck's read failed for ${id}`);
      // As `withCardCombos` lays it on: the block only where there is a combo.
      else scoped[role].set(id, r.value.combos.length > 0 ? { combos: r.value.combos, inScope: r.value.inScope } : null);
    }
  }
  let deckCombos = { played: {}, over: {}, under: {} } as ReturnType<typeof deckComboOverrides>;
  try {
    deckCombos = deckComboOverrides(details, scoped);
  } catch (e) {
    failures.push((e as Error).message);
  }
  const own = await ownDecks();
  const strayDecks = [...deckIdsIn(deckCombos)].filter((id) => !own.has(id));
  if (strayDecks.length > 0) failures.push(`deck combos: ${strayDecks.length} deck id(s) that are not the fixture owner's`);
  return deckCombos;
}

// --- The checks every written file passes, and the write. ------------------------------------------------------------------
async function finish(data: object & Partial<DemoCardData>, lines: readonly string[]): Promise<never> {
  // Top off's candidates as the demo draws them: the first `TOP_OFF_OPENABLE`, each with card details (lane 21, 5l-g). The
  // rest are never drawn, and would only cost every visitor the bytes.
  const withTopOff = data as { topOff?: { candidates: unknown[] } };
  if (withTopOff.topOff) withTopOff.topOff = { ...withTopOff.topOff, candidates: withTopOff.topOff.candidates.slice(0, TOP_OFF_OPENABLE) };
  // Prices go in packed (`packCardDetails`), and each must unpack to exactly the read's object, key order included (the modal's
  // cheapest-price pass walks `byScryfallId` in order): the modal reaches every printing. A price that cannot pack refuses too.
  let details = data.cardDetails;
  for (const [id, d] of Object.entries(details ?? {})) {
    if (!d.prices) continue;
    try {
      const back = unpackPrices(packPrices(d.prices));
      const sameOrder = (a: object, b: object) => Object.keys(a).join() === Object.keys(b).join();
      if (!isDeepStrictEqual(back, d.prices) || !sameOrder(back.byScryfallId, d.prices.byScryfallId) || !sameOrder(back.byPrintingKey, d.prices.byPrintingKey)) {
        failures.push(`card details: ${id}'s prices do not unpack to the read's`);
      }
    } catch (e) {
      failures.push(`card details: ${id}'s prices do not pack: ${(e as Error).message}`);
      details = { ...details, [id]: { ...d, prices: null } };
    }
  }
  if (data.deckCombos !== undefined && details === undefined) failures.push("deck combos: written without the card details they lay over");
  const json = encodeDemo(details ? { ...data, cardDetails: packCardDetails(details) } : data) as { cardDetails?: unknown; deckCombos?: unknown };
  // The card details split by step (`chunkCardIds`): a press loads its step's chunk and `shared`. Each chunk has its own size
  // budget, over which the write refuses; widen one only with the measured figure in the PR that does.
  const cardLines: string[] = [];
  const chunkFiles = new Map<string, object>();
  if (json.cardDetails !== undefined) {
    const count = Object.keys(json.cardDetails as object).length;
    const packed = json.cardDetails as Record<string, unknown>;
    const combos = (json.deckCombos ?? { played: {}, over: {}, under: {} }) as Record<"played" | "over" | "under", object>;
    // `data` is the merged file: the projected steps, which `chunkCardIds` reads, with the card details beside them.
    const ids = chunkCardIds(data as Parameters<typeof chunkCardIds>[0], GUIDED_IDS);
    const placed = new Set(CARD_CHUNKS.flatMap((c) => ids[c]));
    const unplaced = Object.keys(packed).filter((id) => !placed.has(id));
    if (unplaced.length > 0) failures.push(`card details: ${unplaced.length} card(s) no step opens`);
    // And the other way: a card a step opens with no details would open nothing.
    const missing = [...placed].filter((id) => !Object.hasOwn(packed, id));
    if (missing.length > 0) failures.push(`card details: none for ${missing.length} card(s) a step opens`);
    for (const chunk of CARD_CHUNKS) {
      const file = {
        format: CARD_DETAILS_FORMAT,
        cardDetails: Object.fromEntries(ids[chunk].filter((id) => Object.hasOwn(packed, id)).map((id) => [id, packed[id]])),
        // A deck's combo overrides go with its own step's chunk.
        deckCombos: { played: {}, over: {}, under: {}, ...(chunk in combos ? { [chunk]: combos[chunk as keyof typeof combos] } : {}) },
      };
      chunkFiles.set(chunk, file);
      const bytes = utf8Bytes(file);
      const budget = CARD_CHUNK_BUDGETS[chunk];
      if (bytes > budget) failures.push(`card details: the ${chunk} chunk is ${bytes} bytes, over its ${budget}-byte budget`);
      cardLines.push(`card details, ${chunk}: ${Object.keys(file.cardDetails).length} cards, ${bytes} bytes, ${gzipSync(JSON.stringify(file)).length} gzipped, of a ${budget}-byte budget`);
    }
    cardLines.push(`card details: ${count} cards, ${utf8Bytes(packed) + utf8Bytes(combos)} bytes in all`);
    const where = cardDetailBytes(json.cardDetails as Record<string, Record<string, unknown>>);
    cardLines.push(`card details by field: ${where.fields.map(([k, n]) => `${k} ${n}`).join(", ")}`);
    cardLines.push(`card details, largest cards: ${where.cards.map(([c, n]) => `${c} ${n}`).join(", ")}`);
  }

  // Every deck name the source database holds outside the fixture's: none may reach the file, under any key or inside a
  // model's sentence (`withSourceDeckNames`). Read into memory only; a finding prints its path, never the name.
  const sourceDeckNames = ((await sql`select distinct name from decks`) as { name: string }[]).map((r) => r.name);
  const findings = scanNames(json, withSourceDeckNames(sourceDeckNames));
  if (findings.length > 0) {
    for (const f of findings) console.error(`name scan: ${f.path}: ${f.why}`);
    throw new Error(`demo:export: the name scan found ${findings.length} problem(s); nothing written.`);
  }

  // Two files: the step data, read on Start, and the card details' own chunk, fetched on the first press (`card-details.ts`).
  const { cardDetails: _details, deckCombos: _combos, ...steps } = json;
  const text =
    `// GENERATED by \`pnpm demo:export\` (scripts/demo-export.mts) from the fictional fixture. Do not edit by hand.\n` +
    `// Dates, Maps and Sets are tagged (\`src/lib/demo/wire.ts\`); read it through \`src/lib/demo/projected.ts\`.\n` +
    `export const projectedJson: unknown = ${JSON.stringify(steps, null, 1)};\n`;
  const cardTexts = [...chunkFiles].map(([chunk, file]) => [
    chunk,
    `// GENERATED by \`pnpm demo:export\` (scripts/demo-export.mts) from the fictional fixture. Do not edit by hand.\n` +
    `// Card details (step 5l-c), the \`${chunk}\` chunk, prices packed; read it through \`src/lib/demo/card-details.ts\`. Null until the export writes it.\n` +
    `export const cardDetailsJson: unknown = ${JSON.stringify(file, null, 1)};\n`,
  ] as const);
  for (const line of [...lines, ...cardLines]) console.log(line);
  // What a visitor transfers: each file compact (as the build ships it) and gzipped.
  const transfer = (value: unknown) => `${utf8Bytes(value)} bytes, ${gzipSync(JSON.stringify(value)).length} gzipped`;
  console.log(`name scan: clean. ${text.length + cardTexts.reduce((n, [, t]) => n + t.length, 0)} bytes.`);
  console.log(`step data chunk: ${transfer(steps)}`);
  if (args.write && (skipped.length > 0 || failures.length > 0)) {
    for (const f of [...skipped.map((s) => `skipped ${s}`), ...failures]) console.error(`demo:export: ${f}`);
    throw new Error("demo:export: refusing to write a file with a missing or failed step; nothing written.");
  }
  if (failures.length > 0) for (const f of failures) console.log(`WOULD REFUSE --write: ${f}`);
  if (!args.write) {
    console.log("dry run: nothing written. Re-run with --write to write src/lib/demo/projected.generated.ts and card-details/*.generated.ts.");
  } else {
    writeFileSync(OUT, text);
    console.log(`wrote ${OUT}`);
    for (const [chunk, cardText] of cardTexts) {
      writeFileSync(CARD_OUT(chunk), cardText);
      console.log(`wrote ${CARD_OUT(chunk)}`);
    }
  }
  // A dry run that would refuse exits 1, so a caller gating on the status does not take it for clean.
  process.exit(failures.length > 0 ? 1 : 0);
}

// --- `--merge`: free reads into the committed file. ----------------------------------------------------------------------
// Each merger replaces one top-level key of the COMMITTED file (`projected()`, null unless it is format 2), from free
// reads on this fixture, after checking that the fixture has not drifted from the file in what that key depends on. Every
// other key is kept as committed; the whole merged file passes `finish`'s checks. A key outside this registry is refused.
type Committed = NonNullable<ReturnType<typeof committedFile>>;
/** What differs between this fixture and the committed file in what a merge depends on: the collection window and each deck's commanders and rows. Empty when the fixture is the file's. */
async function fixtureDrift(committed: Committed): Promise<string[]> {
  const roles = { played: ABOUT_DECK_IDS.played, over: ABOUT_DECK_IDS.over, under: ABOUT_DECK_IDS.under } as const;
  const ids = Object.values(roles);
  const deckRows = (await sql`select id, commander_oracle_id, partner_oracle_id from decks where id = any(${ids}::uuid[])`) as { id: string; commander_oracle_id: string; partner_oracle_id: string | null }[];
  const cardRows = (await sql`select deck_id, oracle_id, quantity from deck_cards where deck_id = any(${ids}::uuid[])`) as { deck_id: string; oracle_id: string; quantity: number }[];
  const freshOf = (id: string) => {
    const row = deckRows.find((r) => r.id === id);
    const commanders = [row?.commander_oracle_id, row?.partner_oracle_id].filter(Boolean);
    return {
      commanders: { commander: row?.commander_oracle_id ?? "", partner: row?.partner_oracle_id ?? null },
      rows: cardRows.filter((r) => r.deck_id === id && !commanders.includes(r.oracle_id)).map((r) => ({ oracleId: r.oracle_id, quantity: r.quantity })),
    };
  };
  const fresh = { played: freshOf(roles.played), over: freshOf(roles.over), under: freshOf(roles.under) };
  const window = projectCollection({ cards, availability, stats, window: COLLECTION_WINDOW });
  const drift = cardSetDrift(committed, {
    collectionIds: window.cards.map((c) => c.oracleId),
    commanders: { played: fresh.played.commanders, over: fresh.over.commanders, under: fresh.under.commanders },
    deckRows: { played: fresh.played.rows, over: fresh.over.rows, under: fresh.under.rows },
  });
  return drift;
}

/**
 * The Precon Upgrade step (addendum A5): the panel as the precon page reads it (`readUpgrade`, which WRITES: see the header),
 * restricted to the stored run by its `precon_upgrades` id, and the whole run's set bracket (`readSetBracket` over every add and
 * cut, the real read behind the result's bar), the seed the demo's tally measures a picked subset from (C4). Never a press.
 * A failed read pushes onto `failures` and answers undefined.
 */
async function readUpgradeStep(upgradeRunId: string, upgradeFile: string) {
  const { LIVE_DEPS, readUpgrade, readSetBracket } = await import("../src/lib/precons/upgrade/run");
  const { projectUpgrade } = await import("../src/lib/demo/project-upgrade");
  const [precon] = (await sql`select name from precons where file_name = ${upgradeFile}`) as { name: string }[];
  const panel = precon ? await readUpgrade(userId, upgradeFile, LIVE_DEPS, env) : null;
  const stored = panel?.runs.find((r) => r.id === upgradeRunId);
  if (!precon) failures.push(`Precon Upgrade: the catalog holds no precon ${upgradeFile}`);
  else if (!panel || !stored) failures.push(`Precon Upgrade: the panel does not hold the stored run ${upgradeRunId}`);
  else {
    const read = await readSetBracket(userId, upgradeFile, upgradeRunId, stored.pairs.map((p) => p.addId), stored.pairs.map((p) => p.cutId));
    if (!read) failures.push("Precon Upgrade: the set bracket read nothing (the run's list is no longer the box's, or the read failed)");
    try {
      return projectUpgrade({ precon: precon.name, panel, runId: upgradeRunId, setPermits: read?.permits ?? null });
    } catch (e) {
      failures.push((e as Error).message);
    }
  }
  return undefined;
}

// Plain readers stand in for the request's cached ones (`requestProfileDeps`), which need a request.
const profileDeps = { generation: async () => "demo-export", compute: (d: string, u: string) => loadDeckProfile(d, u, env), computeFresh: (d: string, u: string) => loadDeckProfile(d, u, env), env };

/** One stored Suggested changes run on the played deck, re-opened by its id as History does (`readTuningPanel`'s own two reads). */
async function readSuggestedStep(suggestedRunId: string) {
  const inputs = await tuningInputs(PLAYED, userId);
  if (!inputs) throw new Error("demo:export: the played deck's tuning inputs did not read.");
  const state = await readTuningState(PLAYED, userId, inputs.fingerprint, new Date(), { allLocked: inputs.allLocked, runId: suggestedRunId, head: inputs.head }, env);
  // The lines are the NAMED run's: a reopened run carries its ask (`itemsAsk`); anything else is another run or none.
  if (state.itemsAsk?.runId !== suggestedRunId) failures.push(`Suggested changes: the lines read are not run ${suggestedRunId}`);
  return projectSuggested({ deckId: PLAYED, runId: suggestedRunId, state });
}

/** The under deck's have and target per role (`runFiguresOf`), counted from the labels as the page settles them. */
async function underRoleFigures(cards: Parameters<typeof import("../src/lib/decks/job-rows").loadJobRows>[0], drawn: Parameters<typeof import("../src/lib/decks/builder-figures").runFiguresOf>[0]) {
  const { loadStatsLabels } = await import("../src/lib/decks/stats-labels");
  const { loadJobRows } = await import("../src/lib/decks/job-rows");
  const { settleLabelRead } = await import("../src/lib/decks/label-read-settle");
  const { loadDeckMix } = await import("../src/lib/decks/deck-mix");
  const { runFiguresOf } = await import("../src/lib/decks/builder-figures");
  const labels = await loadJobRows(cards, await loadStatsLabels(cards));
  if (labels === null) failures.push("under deck labels: the read failed (the Top off groups would count by the classifier)");
  const settled = settleLabelRead([labels], cards.map((c) => c.oracleId));
  const mix = await loadDeckMix(ABOUT_DECK_IDS.under, userId, settled.classifierTargets ? "classifier" : "labels");
  return runFiguresOf(drawn, settled.rows, mix).roleFigures.map(({ role, have, target }) => ({ role, have, target }));
}

/** Which deck needs it most?, on the fixture's shared card (`SHARED`): the two reads the view makes when it opens (`loadFitsAction`,
 *  `readFitsReadAction`), called with the owner. Never the press (`pressFitsReadAction`): that starts a paid model read.
 *  `readFitsRead` WRITES (it reaps; see the header). `readId` is the stored read it must hold. */
async function readFitsStep(readId: string | null) {
  const { loadFits } = await import("../src/lib/swaps/fits");
  const { readFitsRead } = await import("../src/lib/swaps/fits-read-run");
  const { projectFits } = await import("../src/lib/demo/project-decks");
  const shared = cards.find((c) => c.name === SHARED);
  if (!shared) throw new Error(`demo:export: the collection holds no ${SHARED}, the card step 8 opens; nothing written.`);
  const [read, panel] = await Promise.all([loadFits(userId, shared.oracleId, "manapool"), readFitsRead(userId, shared.oracleId, undefined, env, "manapool")]);
  if (readId && panel?.view.stored?.readId !== readId) failures.push(`Which deck: the stored read is not the run's ${readId}`);
  if (!panel?.view.stored) failures.push("Which deck: the panel holds no stored read");
  if (!read) failures.push("Which deck: the free list did not read");
  // The card beside the read: its details' own picture and its printing's price, as the card details draw them.
  const { priceFor } = await import("../src/lib/cards/price-lookup");
  const { resolvedPrinting } = await import("../src/lib/collection/browse");
  const { loadCardDetail } = await import("../src/lib/collection/card-detail");
  const detail = await loadCardDetail(userId, shared.oracleId, undefined, env);
  if (!detail?.imageUri) failures.push(`Which deck: no picture read for ${SHARED}`);
  const priced = detail ? priceFor(detail.prices, resolvedPrinting(detail)) : null;
  const shown = { imageUri: detail?.imageUri ?? null, price: priced ? { fact: priced.fact, newestAsOf: detail?.prices?.newestAsOf ?? null } : null };
  return projectFits({ card: { ...shared, availability: availability?.get(shared.oracleId) ?? null }, panel, read, shown });
}

/** The Buy step's cheaper cards: the stand-ins sheet's own read for each Shopping row the under deck marks over the default limit. */
async function readBuyWaysStep(under: Committed["decks"]["under"]) {
  const { loadStandIns } = await import("../src/lib/swaps/gather");
  const { projectBuyWays } = await import("../src/lib/demo/project-buy-ways");
  const { isShoppingCard } = await import("../src/lib/decks/shopping");
  const { DEFAULT_LIMIT_CENTS, isOverLimit } = await import("../src/lib/swaps/limit");
  const { priceOf, priceState } = await import("../src/lib/decks/price");
  const centsOf = (c: (typeof under.cards)[number]) => (c.price ? (priceOf(c.price, priceState(c.price, under.newestAsOf)) ?? 0) : 0);
  const over = under.cards.filter((c) => isShoppingCard(c) && isOverLimit(c.price, under.newestAsOf, DEFAULT_LIMIT_CENTS)).sort((a, b) => centsOf(b) - centsOf(a));
  const reads = await Promise.all(over.map((c) => loadStandIns(ABOUT_DECK_IDS.under, userId, c.oracleId, "manapool")));
  return projectBuyWays(reads.flatMap((r, i) => (r ? [{ read: r, shownCents: centsOf(over[i]) }] : (failures.push(`Buy: no stand-ins read for ${over[i].name}`), []))));
}

/** The committed file with `values` laid over it, and the card details that brings in. A card already in the file keeps the detail its
 *  step was checked against, and one only the replaced step opened leaves with it. */
async function withCardDetails(committed: Committed, values: Partial<Committed>) {
  const steps = { ...committed, ...values };
  const openable = demoCardIds(steps, GUIDED_IDS);
  const { cardDetails: kept = {}, deckCombos: combos } = committed as Committed & Partial<DemoCardData>;
  const fresh = await readCardDetails(openable.filter((id) => !kept[id]));
  const known = new Set([...Object.values(ABOUT_DECK_IDS), ...deckIdsIn(committed)]);
  const unknownDecks = [...deckIdsIn(fresh)].filter((id) => !known.has(id));
  if (unknownDecks.length > 0) failures.push(`card details: ${unknownDecks.length} deck id(s) the committed file does not name`);
  const open = new Set(openable);
  const cardDetails: DemoCardDetails = { ...Object.fromEntries(Object.entries(kept).filter(([id]) => open.has(id))), ...fresh };
  const dropped = Object.keys(kept).filter((id) => !open.has(id)).length;
  // Each deck's combos: the ones already written for the cards it still opens, and a read for each card new to it or to the file.
  const was = demoDeckCardIds(committed);
  const now = demoDeckCardIds(steps);
  const byRole = <T,>(of: (role: DemoDeckRole) => T): Record<DemoDeckRole, T> => ({ played: of("played"), over: of("over"), under: of("under") });
  const stays = byRole((role) => new Set(now[role].filter((id) => was[role].includes(id) && !fresh[id])));
  const added = await readDeckCombos(steps, cardDetails, byRole((role) => now[role].filter((id) => !stays[role].has(id))));
  const deckCombos = byRole((role) => ({ ...Object.fromEntries(Object.entries(combos?.[role] ?? {}).filter(([id]) => stays[role].has(id))), ...added[role] }));
  return { values: { ...values, cardDetails, deckCombos }, line: `${Object.keys(fresh).length} cards' details read, ${dropped} dropped` };
}

const MERGERS: Record<string, (committed: Committed) => Promise<{ values: Partial<Committed & DemoCardData>; lines: string[] }>> = {
  // Card details for the committed file's own card set. Before the reads, the fixture must be the file's: the same collection
  // window, and each deck the same commanders and rows (`cardSetDrift`). After them, what the details say must be what the file
  // draws beside them: a collection card's copies, a deck row's copies and claims (`detailsDisagree`), and only the decks the
  // file already names (the five fixed decks, or one a committed claim names). The rest of the set (Help me choose's rows, the
  // lines' cards) is the committed file's, and each card must still read (`readCardDetails`).
  cardDetails: async (committed) => {
    const drift = await fixtureDrift(committed);
    if (drift.length > 0) {
      for (const d of drift) console.error(`demo:export: drift: ${d}`);
      throw new Error("demo:export --merge=cardDetails: this fixture is not the one the committed file was exported from; nothing written.");
    }
    const openable = demoCardIds(committed, GUIDED_IDS);
    const details = await readCardDetails(openable);
    for (const d of detailsDisagree(committed, details)) failures.push(`card details disagree with the committed file: ${d}`);
    const known = new Set([...Object.values(ABOUT_DECK_IDS), ...deckIdsIn(committed)]);
    const unknownDecks = [...deckIdsIn(details)].filter((id) => !known.has(id));
    if (unknownDecks.length > 0) failures.push(`card details: ${unknownDecks.length} deck id(s) the committed file does not name`);
    const deckCombos = await readDeckCombos(committed, details);
    const unknownComboDecks = [...deckIdsIn(deckCombos)].filter((id) => !known.has(id));
    if (unknownComboDecks.length > 0) failures.push(`deck combos: ${unknownComboDecks.length} deck id(s) the committed file does not name`);
    const overrides = Object.values(deckCombos).reduce((n, byId) => n + Object.keys(byId).length, 0);
    // On the committed card details' clock: a fresh scratch stamps every claim's `since` from its own seeding
    // (`onCommittedClock`). The committed chunks are the anchor, not the step data, whose keys were merged from different
    // scratches over time and so stamp one deck on two clocks; the chunks come from one read, so a re-export reproduces them.
    const anchor = mergeCardChunks(CARD_CHUNKS.map((c) => decodeCardDetails(committedCardChunks[c])).filter((c) => c !== null));
    const clock = onCommittedClock({ cardDetails: details, deckCombos }, anchor);
    return {
      values: clock.value,
      lines: [
        `merge cardDetails: ${openable.length} cards from the committed file's set, ${overrides} deck-step combo override(s)`,
        `merge cardDetails: ${clock.kept} claim(s) kept on the committed details' clock, ${clock.unanchored} with no committed counterpart left as read`,
      ],
    };
  },
  // The Guided build step's card details alone, beside the ones already written: its example is a committed run, so its cards change
  // when that does and not with the fixture. A card another step opens keeps the detail that step's data was checked against. The
  // decks must be the file's (`pnpm demo:align` puts a drifted fixture's back), since a detail names the decks that hold the card.
  guided: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => !d.startsWith("the collection window"));
    if (drift.length > 0) {
      for (const d of drift) console.error(`demo:export: drift: ${d}`);
      throw new Error("demo:export --merge=guided: this fixture's decks are not the committed file's; run pnpm demo:align. Nothing written.");
    }
    const kept = (committed as Committed & Partial<DemoCardData>).cardDetails ?? {};
    const others = new Set(demoCardIds(committed));
    const fresh = await readCardDetails(GUIDED_IDS.filter((id) => !others.has(id)));
    const known = new Set([...Object.values(ABOUT_DECK_IDS), ...deckIdsIn(committed)]);
    const unknownDecks = [...deckIdsIn(fresh)].filter((id) => !known.has(id));
    if (unknownDecks.length > 0) failures.push(`card details: ${unknownDecks.length} deck id(s) the committed file does not name`);
    const cardDetails: DemoCardDetails = { ...Object.fromEntries(Object.entries(kept).filter(([id]) => others.has(id))), ...fresh };
    return { values: { cardDetails }, lines: [`merge guided: ${Object.keys(fresh).length} cards read, ${GUIDED_IDS.length - Object.keys(fresh).length} opened by another step too`] };
  },
  // The analysis step's bracket reading alone, by today's rules: free, since a deck's profile is computed and never bought. The rest of
  // the stored reading (its role targets above all) stays, because the Overview and Suggested changes beside it were written from it.
  brackets: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => d.startsWith("the played deck"));
    if (drift.length > 0) throw new Error(`demo:export --merge=brackets: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    const profile = await loadDeckProfile(PLAYED, userId, env);
    if (!profile) throw new Error("demo:export --merge=brackets: the played deck's profile did not read; nothing written.");
    const { reading } = committed.analysis;
    return {
      values: { analysis: { ...committed.analysis, reading: { ...reading, profile: { ...reading.profile, brackets: profile.brackets } } } },
      lines: [`merge brackets: ${profile.brackets.gameChangers.length} Game Changers, ${profile.brackets.fastMana?.length ?? 0} fast mana, over ${profile.brackets.population?.deckCount ?? 0} decks`],
    };
  },
  // The Precon Upgrade step from a run already stored on this fixture (`--upgrade <precon_upgrades id>`): a read of that row and
  // the panel around it, never a press. The fixture must be the file's (`fixtureDrift`). Run it with cardDetails
  // (`--merge=upgrade,cardDetails`) so the upgrade chunk's cards are read for the run's adds and cuts.
  upgrade: async (committed) => {
    const drift = await fixtureDrift(committed);
    if (drift.length > 0) {
      for (const d of drift) console.error(`demo:export: drift: ${d}`);
      throw new Error("demo:export --merge=upgrade: this fixture is not the one the committed file was exported from; nothing written.");
    }
    if (!args.upgrade) throw new Error("demo:export --merge=upgrade: pass --upgrade <the stored precon_upgrades id>.");
    const [row] = (await sql`select precon_file from precon_upgrades where id = ${args.upgrade}::uuid and user_id = ${userId}`) as { precon_file: string }[];
    if (!row) throw new Error(`demo:export --merge=upgrade: the fixture account holds no precon_upgrades row ${args.upgrade}; nothing written.`);
    const projected = await readUpgradeStep(args.upgrade, row.precon_file);
    if (!projected) throw new Error("demo:export --merge=upgrade: the stored run did not read; nothing written.");
    return { values: { upgrade: projected }, lines: [`merge upgrade: ${projected.precon}, ${projected.panel.runs[0].pairs.length} swaps, set permits ${projected.setPermits?.join("/") ?? "unread"}`] };
  },
  // Top off's stored bulk plans: the two plans `bulkFillOptions` answers for the under deck, which need the owned pool's text and
  // the commander's shape and so cannot be derived from the file. The fixture must be the file's (`fixtureDrift`), and the plans
  // are read for the file's own open slots. The file carries only the candidates the demo draws (`TOP_OFF_OPENABLE`), and the
  // demo intersects each plan with them, so a planned card past them is counted, not refused.
  bulk: async (committed) => {
    const drift = await fixtureDrift(committed);
    if (drift.length > 0) {
      for (const d of drift) console.error(`demo:export: drift: ${d}`);
      throw new Error("demo:export --merge=bulk: this fixture is not the one the committed file was exported from; nothing written.");
    }
    const { readBulkPlans } = await import("../src/lib/decks/bulk-fill-plans");
    const plans = await readBulkPlans(userId, "manapool", ABOUT_DECK_IDS.under, committed.topOff.openSlots, env);
    if (!plans) throw new Error("demo:export --merge=bulk: the under deck's bulk plans did not read (no open slots, or an unresolved commander); nothing written.");
    const drawn = new Set(committed.topOff.candidates.map((c) => c.oracleId));
    const planned = [...plans.collection.oracleIds, ...plans.best.oracleIds];
    const strays = [...new Set(planned.filter((id) => !drawn.has(id)))];
    return {
      values: { topOff: { ...committed.topOff, bulk: plans } },
      lines: [`merge bulk: collection ${plans.collection.oracleIds.length} ids, best ${plans.best.oracleIds.length} ids for ${committed.topOff.openSlots} open slots; ${strays.length} of ${new Set(planned).size} planned card(s) are past the drawn candidates`],
    };
  },
  // Top off's groups: each drawn candidate's role, and the under deck's have and target per role, read as the page reads them.
  // Free reads over the catalog's labels and the deck's own rows, so only the under deck must be the file's.
  topOffGroups: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => d.startsWith("the under deck"));
    if (drift.length > 0) throw new Error(`demo:export --merge=topOffGroups: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    const { readTopOffCardRows, topOffRoles } = await import("../src/lib/decks/top-off-cards");
    const { getDeckDetail } = await import("../src/lib/decks/read");
    const detail = await getDeckDetail(ABOUT_DECK_IDS.under, userId, Promise.resolve(null));
    if (!detail) throw new Error("demo:export --merge=topOffGroups: the under deck did not read; nothing written.");
    const roles = topOffRoles(await readTopOffCardRows(committed.topOff.candidates.map((c) => c.oracleId)));
    if (!roles) throw new Error("demo:export --merge=topOffGroups: the candidates' roles did not read; nothing written.");
    const figures = await underRoleFigures(detail.cards, committed.decks.under.cards);
    const candidates = committed.topOff.candidates.map((c) => ({ ...c, role: roles.get(c.oracleId) ?? null }));
    return {
      values: { topOff: { ...committed.topOff, candidates, figures } },
      lines: [`merge topOffGroups: ${candidates.filter((c) => c.role).length} of ${candidates.length} candidates carry a role; ${figures.map((f) => `${f.role} ${f.have}/${f.target}`).join(", ")}`],
    };
  },
  // "How this deck wins", from the plan stored beside the played deck's Overview on this fixture (`pnpm db:write-win-plans`). The
  // Overview's own words stay the committed file's: the plan is the one section the file was exported without.
  wins: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => d.startsWith("the played deck"));
    if (drift.length > 0) throw new Error(`demo:export --merge=wins: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    const wins = (await readSynopsisState(PLAYED, userId, profileDeps, new Date(), env))?.synopsis?.content.wins;
    if (!wins) throw new Error("demo:export --merge=wins: the played deck's stored Overview holds no plan; nothing written.");
    const { overview: kept } = committed;
    const state = kept?.state;
    if (!kept || !state?.synopsis) throw new Error("demo:export --merge=wins: the committed file has no Overview; nothing written.");
    return {
      values: { overview: { ...kept, state: { ...state, synopsis: { ...state.synopsis, content: { ...state.synopsis.content, wins } } } } },
      lines: [`merge wins: ${wins.parts.length} groups, ${wins.parts.reduce((n, part) => n + part.cards.length, 0)} cards`],
    };
  },
  // Suggested changes from a run already stored on this fixture (`--suggested <deck_suggestion_runs id>`), re-opened by its id as
  // History does, with the details of the cards it brings in. A card already in the file keeps the detail its step was checked
  // against, and one only the old run opened leaves with it. The decks must be the file's, since a detail names the decks that hold the card.
  suggested: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => !d.startsWith("the collection window"));
    if (drift.length > 0) throw new Error(`demo:export --merge=suggested: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    if (!args.suggested) throw new Error("demo:export --merge=suggested: pass --suggested <the stored deck_suggestion_runs id>.");
    const suggested = await readSuggestedStep(args.suggested);
    const out = await withCardDetails(committed, { suggested });
    return { values: out.values, lines: [`merge suggested: ${suggested.state.items.length} lines, asked "${suggested.state.itemsAsk?.request ?? ""}"; ${out.line}`] };
  },
  // Which deck needs it most? from a read already stored on this fixture (`--fits <fits_reads id>`), with the details of the cards it
  // names. The decks must be the file's: the read picks one of them.
  fits: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => !d.startsWith("the collection window"));
    if (drift.length > 0) throw new Error(`demo:export --merge=fits: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    if (!args.fits) throw new Error("demo:export --merge=fits: pass --fits <the stored fits_reads id>.");
    const fits = await readFitsStep(args.fits);
    const out = await withCardDetails(committed, { fits });
    return { values: out.values, lines: [`merge fits: ${fits.name}, ${fits.panel?.view.stored?.picks.length ?? 0} pick(s) of ${fits.panel?.candidates ?? 0} decks; ${out.line}`] };
  },
  // The Buy step's cheaper cards: free reads over the under deck's Shopping list as the file holds it.
  buyWays: async (committed) => {
    const drift = (await fixtureDrift(committed)).filter((d) => d.startsWith("the under deck"));
    if (drift.length > 0) throw new Error(`demo:export --merge=buyWays: ${drift.join("; ")}; run pnpm demo:align. Nothing written.`);
    const buyWays = await readBuyWaysStep(committed.decks.under);
    const out = await withCardDetails(committed, { buyWays });
    return { values: out.values, lines: [`merge buyWays: ${Object.values(buyWays.cards).map((w) => w.picks.length).join(", ")} picks; ${out.line}`] };
  },
};

if (mergeKeys) {
  const unknown = mergeKeys.filter((k) => !Object.hasOwn(MERGERS, k));
  if (unknown.length > 0) throw new Error(`demo:export: --merge knows ${Object.keys(MERGERS).join(", ")}, not ${unknown.join(", ")}.`);
  const committed = committedFile();
  if (!committed) throw new Error("demo:export --merge: the committed file is not format 2; a merge has nothing to keep.");
  // The card details' chunk is part of what a merge keeps: a merge of another key writes it back as it was.
  // Every chunk or none: a merge that kept some would write the step data beside details it never checked. A chunk new to the
  // code is unwritten until the merge of `cardDetails` or `guided` that first writes it, so those alone may start without one.
  const all = CARD_CHUNKS.map((c) => decodeCardDetails(committedCardChunks[c]));
  const chunks = mergeKeys.some((k) => k === "cardDetails" || k === "guided") ? all.filter((c) => c !== null) : all;
  const written = chunks.filter((c) => c !== null).length;
  if (written > 0 && written < chunks.length) throw new Error(`demo:export --merge: ${chunks.length - written} card-details chunk(s) are unwritten or unreadable; regenerate them all.`);
  const merged: Record<string, unknown> = { ...committed, ...mergeCardChunks(chunks) };
  const lines: string[] = [];
  for (const key of mergeKeys) {
    // Each merger reads the file as the earlier ones left it (`upgrade` then `cardDetails` opens the new run's cards).
    const out = await MERGERS[key](merged as Committed);
    Object.assign(merged, out.values);
    lines.push(...out.lines);
  }
  await finish(merged, lines);
}

// Not read by a merge, so after it.
const rankings = await loadCommanderRankings(userId, env);

// Step 3, Help me choose: the stored read's picks order the results; the rows' ownership figures are counted as the list does.
let choose: ReturnType<typeof projectChoose> | null = null;
const readId = storedId("help-me-choose", "intake_reads");
if (readId) {
  const read = await loadTheRead(readId, userId);
  if (read.kind !== "done") throw new Error(`demo:export: the stored Help me choose read is ${read.kind}, not done.`);
  const params = { ...emptyParams(), words: WISH, readId, results: true };
  const page = await loadResultsPage(userId, "manapool", answersOf(params), 0, read.result);
  const [decks, themes] = await Promise.all([loadReadDecks(userId), loadIntakeThemes()]);
  // One slice of twelve, as the signed-in list counts them.
  const trials = await trialFigureRows(userId, "manapool", env, params, page.rows.slice(0, 12).map((r) => r.oracleId));
  const unfilled = page.rows.slice(0, 12).filter((r) => !trials[r.oracleId]).map((r) => r.name);
  if (unfilled.length > 0) failures.push(`Help me choose: no ownership figure for ${unfilled.join(", ")}`);
  choose = projectChoose({ params, page, decks, themes, trials });
} else skipped.push("help-me-choose (needs --run)");

// Step 5, Analysis: the played deck's STORED reading (never a press), with its benchmarks.
const storedReading = await readStoredReading(PLAYED, userId, profileDeps);
if (!storedReading) throw new Error("demo:export: the played deck has no stored analysis; run the fixture's analysis step first.");
const analysis = projectAnalysis({ deckId: PLAYED, stored: storedReading, benchmarks: await computeReadingBenchmarks(storedReading.profile) });

// Step 5, the Overview: the played deck's stored overview (`readSynopsisState` reaps an abandoned run: a write the page makes too).
let overview: ReturnType<typeof projectOverview> | null = null;
if (storedId("overview", "deck_synopses")) {
  const state = await readSynopsisState(PLAYED, userId, profileDeps, new Date(), env);
  if (!state) throw new Error("demo:export: the played deck's overview state did not read.");
  if (state.lastFailed) failures.push("Overview: the deck's newest run failed after the stored overview");
  overview = projectOverview({ deckId: PLAYED, state });
} else skipped.push("overview (needs --run)");

// Step 6, Suggested changes: the stored v2 run, re-opened by its id as History does (`readTuningPanel`'s own two reads).
let suggested: ReturnType<typeof projectSuggested> | null = null;
const runId = storedId("suggested-changes", "deck_suggestion_runs");
if (runId) {
  suggested = await readSuggestedStep(runId);
} else skipped.push("suggested-changes (needs --run)");

// --- Step 4: the three decks, read as `/decks/[id]` reads each (src/app/decks/[id]/page.tsx). -------------------------
// Ashling (played, exactly 100), Giada (over) and Zimone (under): the cast's decks (`fictional-fixture/cast.ts`). The page's
// cached wrappers (`loadInDeckPartnersCached`, `readDeckSynergy`) need Next's data cache, which a script has not got, so
// their uncached loaders are called with the same arguments. The price read takes the deck's rows and commanders, plus
// Zimone's unowned Top off candidates, as the page's does; not the Add panel's suggestions, which the demo does not draw.
const { getDeckDetail } = await import("../src/lib/decks/read");
const { loadPrices } = await import("../src/lib/decks/price-query");
const { readHeldPricePicks } = await import("../src/lib/decks/printings");
const { loadInDeckPartners, loadCompletionPartners } = await import("../src/lib/combos/near-miss");
const { readSynergyCards } = await import("../src/app/commanders/[slug]/synergy-read");
const { chainArt } = await import("../src/lib/cards/chain-art");
const { loadCandidateFacts } = await import("../src/lib/profile/candidate-facts");
const { comboLookupIds } = await import("../src/lib/combos/attach");
const { listLastSlotsCandidates } = await import("../src/lib/decks/last-slots");
const { deckBodySize } = await import("../src/lib/decks/deck-size");
const { projectDeck, projectTopOff } = await import("../src/lib/demo/project-decks");

const DECK_ROLES = ["played", "over", "under"] as const;
/** The page swallows a failed read and draws the row without it; the export may not: a file with no prices, combos or
 *  facts would ship degraded. Each is recorded, so `--write` refuses. */
const soft = <T,>(what: string, read: Promise<T>): Promise<T | null> =>
  read.catch(() => {
    failures.push(`${what}: the read failed`);
    return null;
  });
const deckReads = await Promise.all(DECK_ROLES.map(async (role) => {
  const deckId = ABOUT_DECK_IDS[role];
  // ONE availability read per deck, from its own vantage, handed to the detail as the page hands it.
  const availabilityRead = soft(`${role} deck availability`, loadAvailability(userId, { excludeDeckId: deckId }));
  const detail = await getDeckDetail(deckId, userId, availabilityRead);
  if (!detail) throw new Error(`demo:export: the ${role} deck reads as no deck for its owner; nothing written.`);
  const commanderIds = [detail.commander.oracleId, ...(detail.partner ? [detail.partner.oracleId] : [])];
  const deckOracleIds = detail.cards.map((c) => c.oracleId);
  // Top off's ranked pool, read only when the strip can render (the page's own condition).
  const openSlots = deckBodySize(detail.partner !== null) - detail.total;
  const ranked = openSlots > 0 ? await readSynergyCards(userId, commanderIds, [], true) : [];
  const candidateCards = listLastSlotsCandidates({ ranked, inDeckOracleIds: new Set(deckOracleIds) });
  const [priced, inDeckCombos, ownedArt, candidateFacts, completions, availability] = await Promise.all([
    soft(`${role} deck prices`, loadPrices(
      [...new Set([...deckOracleIds, ...commanderIds, ...candidateCards.filter((c) => !c.owned).map((c) => c.oracleId)])],
      await readHeldPricePicks(userId, [deckId]),
    )),
    soft(`${role} deck combo marks`, loadInDeckPartners({ deckOracleIds, commanderOracleIds: commanderIds })),
    ranked.length > 0 ? chainArt(userId, null, ranked.map((c) => c.oracleId), "manapool") : new Map<string, string>(),
    candidateCards.length > 0 ? soft(`${role} deck Top off facts`, loadCandidateFacts(candidateCards.map((c) => c.oracleId), deckOracleIds)) : new Map(),
    candidateCards.length > 0
      ? soft(`${role} deck Top off combos`, loadCompletionPartners({ deckOracleIds, commanderOracleIds: commanderIds, candidateOracleIds: comboLookupIds(candidateCards, []) }))
      : new Map(),
    availabilityRead,
  ]);
  return { role, deckId, detail, priced, inDeckCombos, ranked, candidateCards, ownedArt, candidateFacts, completions, availability };
}));
const deckOf = (role: (typeof DECK_ROLES)[number]) => {
  const r = deckReads.find((d) => d.role === role)!;
  return { read: r, deck: projectDeck({ deckId: r.deckId, detail: r.detail, priced: r.priced, inDeckCombos: r.inDeckCombos }) };
};

// Steps 5 and 6 on the played deck: what the builder derives from its rows (`builder-figures.ts`). The label rows and the mix
// as the page settles them: the Jobs card's labels over the deck's cards (`settleLabelRead`), and the mix the shelves count
// against. The page takes that mix from its suggestions read (`resolveSuggestionBasis`), which computes the whole owned
// pool to get it; `loadDeckMix` with the labels basis is the same answer without the pool: both call
// `loadSkeletonForCommanders` on the deck's commander and partner, the union of their color identities and the "labels"
// basis (`resolveSuggestionBasis` takes "labels" unless its pool label read throws, `loadPoolRoleBasis`), and both hand
// the skeleton to `recommendedMix` with the deck's partner flag. When the deck's own label read failed, the page and this
// both take the classifier's (`loadDeckMix(..., "classifier")`). The permits are the header's stored read
// (`readStoredPermits`).
const { loadStatsLabels } = await import("../src/lib/decks/stats-labels");
const { loadJobRows } = await import("../src/lib/decks/job-rows");
const { settleLabelRead } = await import("../src/lib/decks/label-read-settle");
const { loadDeckMix } = await import("../src/lib/decks/deck-mix");
const { readStoredPermits } = await import("../src/lib/profile/stored");
const { projectPlayedDeck } = await import("../src/lib/demo/project-decks");
const played = deckOf("played");
const playedCards = played.read.detail.cards;
const labelRead = await loadJobRows(playedCards, await loadStatsLabels(playedCards));
const settled = settleLabelRead([labelRead], playedCards.map((c) => c.oracleId));
if (labelRead === null) failures.push("played deck labels: the read failed (the run figures would count by the classifier)");
const playedMix = await loadDeckMix(played.read.deckId, userId, settled.classifierTargets ? "classifier" : "labels");
const decks = {
  played: projectPlayedDeck(played.deck, {
    detail: played.read.detail,
    labelRows: settled.rows,
    mix: playedMix,
    permits: await readStoredPermits(played.read.deckId, userId),
  }),
  over: deckOf("over").deck,
  under: deckOf("under").deck,
};

// --- Step 7: Giada's Proposed cuts, Zimone's Mana Balance and Top off. ----------------------------------------------------
// The panels' own reads behind their actions (`readCutsPanel`, `readManaBalance`), called with the owner since a script has
// no session. Both WRITE (see the header). Top off is the page's assembly over the under deck's reads above.
const { loadCutsPanel } = await import("../src/lib/tuning/cuts-panel-read");
const { loadManaPanel } = await import("../src/lib/tuning/mana-panel-read");
const { projectCuts, projectMana } = await import("../src/lib/demo/project-decks");
const cuts = projectCuts(await loadCutsPanel(ABOUT_DECK_IDS.over, userId, env));
// The named cuts are the paid run's (`demo:generate`'s look-deeper step): the panel's newest run must be that run, settled ok.
const lookDeeperRun = storedId("look-deeper", "deck_suggestion_runs");
if (!lookDeeperRun) skipped.push("look-deeper (needs --run)");
else if (cuts.run?.id !== lookDeeperRun || cuts.run.status !== "ok") failures.push(`Proposed cuts: the panel's newest run is not the stored run ${lookDeeperRun}, settled ok`);
if (cuts.items.length === 0) failures.push("Proposed cuts: the panel names no cuts");
if (cuts.over <= 0) throw new Error(`demo:export: the over deck is not over (${cuts.total} cards); nothing written.`);
const mana = projectMana(await loadManaPanel(ABOUT_DECK_IDS.under, userId));
const under = deckReads.find((r) => r.role === "under")!;
// The bulk pair's two plans, read as `bulkFillOptions` reads them (the action needs a session; `readBulkPlans` is its read).
const { readBulkPlans } = await import("../src/lib/decks/bulk-fill-plans");
const underOpen = deckBodySize(under.detail.partner !== null) - under.detail.total;
const bulkPlans = underOpen > 0 ? await readBulkPlans(userId, "manapool", under.deckId, underOpen, env) : null;
if (!bulkPlans) throw new Error("demo:export: the under deck's bulk plans did not read (no open slots, or an unresolved commander); nothing written.");
const { readTopOffCardRows, topOffRoles } = await import("../src/lib/decks/top-off-cards");
const topOff = projectTopOff({
  cards: decks.under.cards,
  detail: under.detail,
  ranked: under.ranked,
  candidateCards: under.candidateCards,
  ownedArt: under.ownedArt,
  priced: under.priced,
  availability: under.availability,
  candidateFacts: under.candidateFacts,
  completions: under.completions,
  bulk: bulkPlans,
  // The groups' two reads, as the page makes them: each candidate's role, and the deck's have and target per role.
  roles: topOffRoles(await soft("under deck Top off roles", readTopOffCardRows(under.candidateCards.map((c) => c.oracleId)))),
  figures: await underRoleFigures(under.detail.cards, decks.under.cards),
});
if (topOff.openSlots <= 0) throw new Error("demo:export: the under deck has no open slots, so Top off draws nothing; nothing written.");

// --- Step 8: Which deck needs it most?, on the card the fixture shares (`SHARED`), from the paid run's stored read. --------
const fitsReadId = storedId("which-deck", "fits_reads");
if (!fitsReadId) skipped.push("which-deck (needs --run)");
const fits = await readFitsStep(fitsReadId ?? null);

// --- The Buy step: the cheaper cards for the under deck's over-limit buys. ------------------------------------------------
const buyWays = await readBuyWaysStep(decks.under);

// --- The Precon Upgrade step (addendum A5): the paid run's stored result on the fixture account. ----------------------------------
// The step as `readUpgradeStep` reads it, from the run `demo:generate`'s upgrade step stored, found by its `precon_upgrades` id.
let upgrade: Awaited<ReturnType<typeof readUpgradeStep>>;
const upgradeRunId = storedId("upgrade", "precon_upgrades");
const upgradeFile = storedId("upgrade", "precon_file");
if (!upgradeRunId || !upgradeFile) skipped.push("upgrade (needs --run)");
else upgrade = await readUpgradeStep(upgradeRunId, upgradeFile);

const steps = {
  format: 3 as const,
  collection: projectCollection({ cards, availability, stats, window: COLLECTION_WINDOW }),
  commanders: projectCommanders({ rankings, window: COMMANDER_WINDOW }),
  choose,
  analysis,
  overview,
  suggested,
  decks,
  cuts,
  mana,
  topOff,
  fits,
  buyWays,
  ...(upgrade ? { upgrade } : {}),
};

const cardDetails = await readCardDetails(demoCardIds(steps, GUIDED_IDS));
const projected = { ...steps, cardDetails, deckCombos: await readDeckCombos(steps, cardDetails) };
await finish(projected, [
  `collection: ${projected.collection.cards.length} of ${stats.uniqueCards} cards shown, ${projected.collection.setCount} sets`,
  `commanders: ${projected.commanders.rows.length} of ${projected.commanders.total} shown`,
  `analysis: ${(analysis.reading.profile as { cardCount?: number }).cardCount ?? "?"}-card profile${analysis.reading.benchmarks ? " with benchmarks" : ""}`,
  ...(skipped.length > 0 ? [`skipped: ${skipped.join("; ")}`] : []),
  ...DECK_ROLES.map((role) => `deck ${role}: ${decks[role].cards.length} rows, ${decks[role].siblings.length} siblings`),
  `cuts: ${cuts.over} over, ${cuts.items.length} named cuts`,
  `mana: ${mana.balance.colors.length} colors counted`,
  `top off: ${topOff.candidates.length} candidates for ${topOff.openSlots} open slots`,
  `fits: ${fits.list.read?.fits.length ?? 0} decks it fits, ${fits.panel?.view.stored ? "a stored read" : "no stored read"}`,
  `upgrade: ${upgrade ? `${upgrade.precon}, ${upgrade.panel.runs[0].pairs.length} swaps, set permits ${upgrade.setPermits?.join("/") ?? "unread"}` : "none"}`,
]);

