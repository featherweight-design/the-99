// Fails when Home, `/decks`, `/decks/shopping` or `/decks/precons` reads a per-user table the reader's data stamp does not cover.
//
// All four pages cache their whole payload keyed on `user_data_stamps.stamp`, and only the
// `user_data_touch` trigger moves it. A table the pages read without that trigger is a write
// that leaves them stale until the hour ceiling, with nothing to notice. The tables read are
// COMPUTED by following the pages' imports through their loaders, never listed by reading, and
// the triggers are read out of the migrations in the order they apply.
//
// Collection and the Sets pages save lists on a narrower counter, `collection_stamp`: their loaders are followed function by
// function and may read only the tables that move it.
//
// Commanders and Discover are saved on the stamp too, from files of their own (`KEYED_LISTS`), and are held to the pages' rules.
//
// Static: no server, no database. `pnpm probe:list-stamp` proves the triggers against a real one.
//
// Run: `pnpm check:list-cache`
import { COLLECTION_LISTS, COLLECTION_STAMP_TABLES, KEYED_BY_SWITCHES, KEYED_LISTS, collectionListProblems, keyedListProblems, listCacheProblems, perRequestProblems, socialKeyProblems, switchReaders, tablesRead, triggeredTables, unrecordedCatches } from "./lib/list-cache-tables.mjs";

const { perUser, catalog } = tablesRead();
// Both halves of what keeps a cached page true: every write moves the stamp, and no payload
// built over a read that fell back is stored.
const problems = [...listCacheProblems(perUser, triggeredTables()), ...unrecordedCatches(), ...socialKeyProblems(), ...switchReaders(), ...perRequestProblems(), ...collectionListProblems(), ...keyedListProblems()];
for (const p of problems) console.error(p);
if (problems.length) {
  console.error(
    `\n${problems.length} problem(s). A missing trigger goes in a new migration (see the one that ` +
    "created user_data_stamps); a fallback calls recordSoftFailure() (src/lib/cache/soft-failure.ts).",
  );
  process.exit(1);
}
console.log(
  `Every one of the ${perUser.filter((t) => !KEYED_BY_SWITCHES.has(t.name)).length} other per-user tables Home, /decks, /decks/shopping and /decks/precons read moves the reader's stamp, ` +
  "and every fallback on their path keeps its payload out of the cache. " +
  `The ${catalog.length} catalog tables they read are retired by the catalog generation instead: ` +
  `${catalog.map((t) => t.name).join(", ")}. ` +
  `${[...KEYED_BY_SWITCHES].join(" and ")} reach a cached page through its key alone: page-cache.ts resolves the reader's switches into it. ` +
  `The ${COLLECTION_LISTS.length} files that save a list of what the reader owns read ${COLLECTION_STAMP_TABLES.join(", ")} and no other per-user table. ` +
  `${Object.keys(KEYED_LISTS).join(" and ")} are held to the pages' rules.`,
);
