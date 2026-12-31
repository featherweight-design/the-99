// Which per-user tables Home, /decks, /decks/shopping and /decks/precons read.
//
// The pages cache their whole payload, keyed on the reader's data stamp, and the stamp only
// moves when a table carrying the `user_data_touch` trigger is written. So a page reading a
// per-user table the trigger is not on is a page that goes stale without anything noticing.
// This computes the set the pages read instead of listing it, because a list assembled by
// reading has a tail: the collection's route list (retired 2026-12-21) was wrong three review rounds running before
// it was computed.
//
// It follows imports from each page through `src/lib` (the loaders), never into
// `src/components` (which render what the loaders read and query nothing), and collects every
// table named either by its Drizzle binding or by name in raw SQL. A table is PER-USER when
// its own columns carry `user_id`, `deck_id` or `version_id`; everything else is catalog-wide
// and retired by the catalog generation instead. Static, no server, no database.
import { readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

export const CACHED_PAGES = [
  "src/app/page.tsx", "src/app/decks/page.tsx", "src/app/decks/shopping/page.tsx", "src/app/decks/precons/(list)/page.tsx",
  "src/app/decks/precons/[fileName]/page.tsx",
  // `/collection`'s withheld draw fields are kept in the browser under the data stamp (`collection/saved-token.ts`),
  // so the loaders that answer them are held to the same rule: every per-user table it reads carries the trigger.
  "src/lib/collection/browse-read.ts",
];
const OWNER_COLUMNS = ["user_id", "deck_id", "version_id"];
export const STAMP_TABLE = "user_data_stamps";

/**
 * The tables that say what a reader OWNS, and so move `collection_stamp` as well as `stamp`. The trigger's function names
 * the same set (`collectionStampTables` reads it back out of the migrations), and each is keyed on `user_id`.
 */
export const COLLECTION_STAMP_TABLES = [
  "collection_items", "card_art_preferences", "token_ownership", "token_printing_holdings", "token_hand_counts", "token_hand_printings",
];

/** Every `pgTable` in the schema: binding → { name, owner column or null }. */
export function schemaTables(source = readFileSync("src/db/schema.ts", "utf8")) {
  const out = new Map();
  const starts = [...source.matchAll(/export const (\w+) = pgTable\(\s*"(\w+)"/g)];
  starts.forEach((m, i) => {
    const body = source.slice(m.index, starts[i + 1]?.index ?? source.length);
    const owner = OWNER_COLUMNS.find((c) => new RegExp(`\\(\\s*"${c}"`).test(body)) ?? null;
    out.set(m[1], { name: m[2], owner });
  });
  return out;
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith(".") && !spec.startsWith("@/")) return null;
  const base = spec.startsWith("@/") ? resolve("src", spec.slice(2)) : resolve(dirname(fromFile), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch { /* not this one */ }
  }
  return null;
}

/**
 * Every module this source takes a VALUE from: a value import, or a value re-export
 * (`export { x } from`, `export * from`), since a barrel re-exporting a reader is as much a path to
 * it as importing it directly, or a bare side-effect `import "x"`. Type-only forms carry no runtime edge and are left out.
 */
export function importsOf(source) {
  const named = [...source.matchAll(/^[ \t]*(?:import|export)\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gms)].map((m) => m[1]);
  // A bare side-effect import (`import "../social/access"`) runs the module's top level, so it is an edge too.
  const bare = [...source.matchAll(/^[ \t]*import\s+["']([^"']+)["']/gm)].map((m) => m[1]).filter((spec) => !/\.(css|svg|png|jpe?g|webp|json)$/.test(spec));
  return [...named, ...bare];
}

/**
 * Modules a cached page reads PER REQUEST, outside its cached payload, each with its reason. A page's own import of one is
 * not followed, so its tables are not counted as the payload's: they are read fresh on every request and cannot go stale.
 * The claim is checked, not trusted (`perRequestProblems`): the page may call the module only OUTSIDE `cachePageForUser`'s
 * load, and no loader on the cached path may import it. An entry is a deliberate, reviewed diff, like any exemption.
 */
/** @type {Record<string, string>} */
export const PER_REQUEST_READS = {
  // Upgrade this precon's panel on the open precon page: the reader's own runs, credits and model-call ledger, read beside the cached
  // payload (the page awaits it outside `cachePageForUser`) and never stored in it. A run finishing or a credit spent moves no key the page has.
  "src/lib/precons/upgrade/run.ts": "the open precon page's Upgrade this precon panel reads the reader's runs and credits fresh on every request, beside the cached payload",
  // What a sealed precon costs at the reader's store, their alert on it, and whether its news reaches a device: the prices are saved
  // daily by a job that moves no key, and an alert going off is that job's write too.
  "src/lib/precons/price-read.ts": "the precon pages read sealed prices and the reader's price alerts fresh on every request, beside the cached payload; the daily price job moves no key they have",
  // Home's Friends section: the viewer's own profile, their friends and their open links. A friend's rename or face, a
  // redeemed link or one expiring moves nothing in Home's key, so these are read fresh on every request rather than keyed
  // on every friend's stamp (Social R3 addendum, Friends on Home).
  "src/lib/social/home-friends.ts": "Home's Friends section reads profiles, friends and open links fresh on every request; a friend's change moves no key Home has",
  // The same section's Add a friend, with invites on: the reader's invite count, which a QR expiring or an invite
  // landing moves without any write of the reader's own.
  "src/lib/invites/read.ts": "Home's Add a friend shows the reader's invite count, read fresh per request beside the Friends section",
  // Rule 0's `Tonight's table` card (plan decision 1): a reseat by a player who is not the reader's friend, a rename
  // and an expiry move nothing in Home's key, and the seats carry no stamp trigger.
  "src/lib/social/rule-zero-home.ts": "Home's Tonight's table card reads the open tables the reader sits at fresh on every request; no write of theirs moves Home's key",
  // Home's Game to log card (log reminder 2b): the reader's unlogged, unhidden games at friends tables. A game saved at someone
  // else's table, a log made on the deck's Games tab and a hide move nothing in Home's key.
  "src/lib/social/rule-zero-log-home.ts": "Home's Game to log card reads the reader's unlogged games at friends tables fresh on every request; no write of theirs moves Home's key",
  // The welcome-credits strip (welcome credits D2, PR 2): the welcome lot, the strip's dismissal and `everBought`. A run
  // spending a welcome credit writes `model_calls` and a purchase writes `credit_grants`, neither of which moves the
  // stamp, so the strip is read fresh beside the chip's read rather than stored in the payload.
  "src/lib/payments/welcome-read.ts": "Home's welcome strip reads the welcome lot, its dismissal and everBought fresh on every request; a run or a purchase moves no key Home has",
  // Earn free credits (reward credits): a credit earned writes `credit_grants` and a tool run `model_calls`, and neither moves
  // the stamp. The launch note is read by date, and by a visit count that moves no stamp either.
  "src/lib/rewards/read.ts": "Home's Earn free credits reads the reader's earned credits and tools tried fresh on every request; neither moves a key Home has",
  // The card about the newest big feature: the account's first day, read only while a post is waiting for the reader.
  "src/lib/news/read.ts": "Home's feature card reads the account's first day fresh, only while a post is waiting; what the reader has opened or closed is in the cached payload's seen ids, whose write moves the stamp",
  "src/lib/rewards/launch-note.ts": "Home's launch note reads the date, the visit count and its spent stamp fresh on every request; a day passing moves no key Home has",
  // The Home feed (menu and Home PR 6): What's new and its lead story. \`feed_items\` carries no stamp trigger (a price
  // job, a friend's spare or a collection write adds an item without moving Home's key), and the catalog kinds arrive
  // with a catalog stamp, so the feed is read fresh beside the welcome strip; its visit writes run through \`after()\`.
  // The Upcoming drops group (drop alerts PR 2): Secret Lair posts whose sale is ahead, with the reader's gate and dismissals,
  // read fresh beside the feed; a post's sale moves no key Home has.
  // The reader's zone, from the browser's cookie (drop alerts PR 1): a request header, no table, and no stamp could cover it;
  // the Upcoming drops words are drawn from it fresh on every request.
  // The card-shop tester's thank-you note (addendum-tester-note): whether the reader is in a flyer-fed flag group and has not
  // opened it. Flyer-group membership moves no stamp, so a cached answer could not see a reader added after the entry was
  // stored. Read per request outside the cached payload; opening the note writes `user_prefs`, whose trigger retires the entry.
  "src/lib/discovery/tester-note.ts": "Home's tester note reads the reader's flyer-group membership and its spent stamp fresh on every request; a membership change moves no key Home has",
  "src/lib/zone/server.ts": "Home's drop times are drawn in the zone the browser's cookie names, read fresh on every request; it is no table and moves no key Home has",
  "src/lib/feed/upcoming.ts": "Home's Upcoming drops read the announcements with a sale ahead and the reader's dismissals fresh on every request; a new drop moves no key Home has",
  "src/lib/feed/home.ts": "Home's What's new and lead story read feed_items and the catalog kinds fresh on every request; a new item moves no key Home has",
  // Ask in place (the menu-home plan's product call 8): the feed's trade-match cards priced for their spares sheet,
  // beside the feed it is drawn from, so read fresh on every request with it.
  "src/lib/social/trade-ask.ts": "Home's trade matches price their spares sheet fresh per request, beside the feed they come from",
  // Friend decks (README 4): /decks reads the reader's OWN two Settings rules (`loadFriendDeckPrefs`) for the ⋯ menu's
  // Hidden from friends row, beside the payload. The module also holds the friend deck writes and is where the cross-user
  // reads draw their rule, so reaching it from the payload would key /decks on every friend's stamp for one prefs row.
  "src/lib/social/deck-visibility.ts": "/decks reads the reader's own friend deck rules fresh per request, beside the cached payload, for the menu's Hidden from friends row",
  // The all-decks cart's By friend (v2 Empty-One B and C): whether the reader has a friend at all, which decides "No
  // friends yet" from "no friend has a spare". A friend added or removed moves nothing in the cart's key, so it is read
  // fresh beside the payload rather than keying the cart on every friend's stamp for one yes or no.
  "src/lib/social/has-friend.ts": "the cart's By friend reads whether the reader has a friend fresh per request, beside the cached payload, for its empty block",
  // The cross-deck Games view (game history PR 2+3): `?view=games` reads the viewer's own games on every deck, their seats and the
  // friend half behind a seat's public id. Games carry the stamp trigger, but the seats' friends do not, and the read is paged
  // by a keyset the payload could not hold, so it is read fresh beside the payload and only for that view.
  "src/lib/games/history.ts": "/decks?view=games reads the reader's whole game history fresh per request, beside the cached payload; Decks and Stats read none of it",
};

/** Every file the pages reach through the loaders, the pages included. A page's import of a per-request module is not followed. */
export function loaderFiles(pages = CACHED_PAGES, perRequest = PER_REQUEST_READS) {
  const lib = resolve("src/lib");
  const pageFiles = new Set(pages.map((p) => resolve(p)));
  const skipped = new Set(Object.keys(perRequest).map((p) => resolve(p)));
  const seen = new Set();
  const stack = [...pageFiles];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of importsOf(readFileSync(file, "utf8"))) {
      const next = resolveImport(file, spec);
      if (!next || !next.startsWith(lib) || seen.has(next)) continue;
      if (pageFiles.has(file) && skipped.has(next)) continue;
      stack.push(next);
    }
  }
  return [...seen].map((f) => relative(process.cwd(), f)).sort();
}

/** The tables those files name, split into per-user and catalog-wide. */
export function tablesRead(files = loaderFiles(), tables = schemaTables()) {
  const byName = new Map([...tables.values()].map((t) => [t.name, t]));
  const found = new Map();
  for (const file of files) {
    const source = readFileSync(file, "utf8").replace(/^\s*(\/\/|\*).*$/gm, "");
    for (const [binding, table] of tables) {
      if (new RegExp(`\\b${binding}\\b`).test(source)) found.set(table.name, table);
    }
    for (const m of source.matchAll(/\b(?:from|join)\s+"?([a-z_]+)"?/gi)) {
      const table = byName.get(m[1]);
      if (table) found.set(table.name, table);
    }
  }
  // The stamp itself is read by every cached page and is the one table that must NOT carry the
  // trigger: bumping the stamp would bump the stamp.
  found.delete(STAMP_TABLE);
  const all = [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { perUser: all.filter((t) => t.owner), catalog: all.filter((t) => !t.owner) };
}

/** The migrations, in the order they apply. */
export function migrationSources(dir = "drizzle") {
  const journal = JSON.parse(readFileSync(join(dir, "meta/_journal.json"), "utf8"));
  return journal.entries.map((e) => readFileSync(join(dir, `${e.tag}.sql`), "utf8"));
}

/**
 * The tables carrying `user_data_touch` once every migration has run: table → the owner column
 * its trigger was given. Statements are read in order, so a later DROP retires an earlier
 * CREATE, and a CREATE that is not deferred to commit does not count (see the migration for why
 * an immediate one can deadlock).
 */
export function triggeredTables(sources = migrationSources()) {
  const out = new Map();
  const statement = /(DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?user_data_touch\s+ON\s+"?(\w+)"?)|(CREATE\s+(?:OR\s+REPLACE\s+)?CONSTRAINT\s+TRIGGER\s+user_data_touch\b[^;]*?\bON\s+"?(\w+)"?([^;]*?)user_data_touch\('(\w+)'\))/gi;
  for (const source of sources) {
    for (const m of source.matchAll(statement)) {
      if (m[1]) out.delete(m[2]);
      else if (/DEFERRABLE\s+INITIALLY\s+DEFERRED/i.test(m[5])) out.set(m[4], m[6]);
      else out.delete(m[4]);
    }
  }
  return out;
}

/** The tables the shipped `user_data_touch` function moves `collection_stamp` for: the last definition's own list. */
export function collectionStampTables(sources = migrationSources()) {
  const bodies = sources.flatMap((s) => [...s.matchAll(/CREATE OR REPLACE FUNCTION user_data_touch\(\)[\s\S]*?\$\$ LANGUAGE plpgsql/g)].map((m) => m[0]));
  const list = /TG_TABLE_NAME IN \(([^)]*)\)/.exec(bodies.at(-1) ?? "");
  return list ? [...list[1].matchAll(/'(\w+)'/g)].map((m) => m[1]) : [];
}

/**
 * Per-user tables whose content reaches a cached page through its KEY, not its payload (admin
 * brief, locked rule 8). The switch overrides change what a reader is drawn, and an app-wide or
 * group row changes many readers at once, which a per-row stamp trigger cannot express. So
 * `cachePageForUser` resolves the reader's switches before it opens an entry and puts every one in
 * the key: a flip asks for a different entry, and no stored payload outlives it. Only
 * `page-cache.ts` may read them on the pages' path (`switchReaders`), or the key would not be the
 * whole story. It reads them through `requestFlags` (the request's own resolver, which reaches the
 * snapshot only when the proxy sent no header), and a page that resolves first passes that same env
 * in: the key is built from the env handed to the load, so either way they are one snapshot.
 */
export const KEYED_BY_SWITCHES = new Set(["flag_overrides", "flag_group_members"]);
export const SWITCH_READER = "src/lib/cache/page-cache.ts";
const SWITCH_MODULE = "src/lib/flags/snapshot.ts";
// The request's resolver: the one way a page or `page-cache.ts` reaches the snapshot.
const SWITCH_RESOLVER = "src/lib/flags/request.ts";
const SWITCH_EXEMPT = new Set([SWITCH_READER, SWITCH_MODULE, SWITCH_RESOLVER]);
const SNAPSHOT_TARGETS = new Set([resolve(SWITCH_MODULE)]);

/**
 * Every file on the pages' path that reads the overrides other than the one allowed to: by importing
 * the snapshot, or by naming either table itself, by its Drizzle binding or in raw SQL. Either would
 * read them where the key does not see it.
 */
export function switchReaders(files = loaderFiles(), tables = schemaTables()) {
  const bindings = [...tables].filter(([, t]) => KEYED_BY_SWITCHES.has(t.name)).map(([binding]) => binding);
  const named = new RegExp(`\\b(${[...bindings, ...KEYED_BY_SWITCHES].join("|")})\\b`);
  return files.filter((file) => {
    // The snapshot itself, the request's resolver over it, and the one file allowed to key on them.
    // Nothing else in its directory is exempt: a helper placed beside it reads the tables as surely
    // as a loader anywhere else.
    if (SWITCH_EXEMPT.has(file)) return false;
    const source = readFileSync(file, "utf8");
    if (named.test(source.replace(/^\s*(\/\/|\*).*$/gm, ""))) return true;
    return importsOf(source).some((spec) => SNAPSHOT_TARGETS.has(resolveImport(resolve(file), spec)));
  }).map((file) => `KEYED   ${file} reads the switch overrides inside a cached page's path; only ${SWITCH_READER} may, and only to build the key`);
}

/** Every table the pages read that the stamp does not cover, with the reason. */
export function listCacheProblems(perUser = tablesRead().perUser, triggers = triggeredTables()) {
  const problems = [];
  for (const table of perUser) {
    if (KEYED_BY_SWITCHES.has(table.name)) continue;
    const keyed = triggers.get(table.name);
    if (!keyed) problems.push(`MISSING ${table.name} is read into a saved list and carries no deferred user_data_touch trigger`);
    else if (keyed !== table.owner) problems.push(`WRONG   ${table.name}'s trigger is keyed on ${keyed}, but the table's owner column is ${table.owner}`);
  }
  return problems;
}

/**
 * The lists saved from a file of their own rather than from a page, held to the pages' rules: every per-user table their
 * loaders read moves the stamp, no fallback is saved, and no switch is read past the key. `keyed` names the tables whose
 * content reaches the list some other way, each with how. It is the file's own exemption and nobody else's.
 */
/** @type {Record<string, Record<string, string>>} */
export const KEYED_LISTS = {
  "src/lib/commanders/payload.ts": {
    hidden_commanders: "read before the cached call and put in the key (`hiddenSetKey`)",
  },
  "src/lib/discovery/payload.ts": {
    hidden_commanders: "read before the cached call and put in the key (`hiddenSetKey`)",
    owned_support_counts: "derived from the reader's cards, the commander index and the catalog, and checked against all three as it is read",
    owned_support_stamps: "the check itself: what the counts were derived from",
  },
};

/** Every way a list of `KEYED_LISTS` could be served stale, and an exemption that exempts nothing. */
export function keyedListProblems(lists = KEYED_LISTS, triggers = triggeredTables()) {
  return Object.entries(lists).flatMap(([file, keyed]) => {
    const files = loaderFiles([file]);
    const { perUser } = tablesRead(files);
    const named = new Set(Object.keys(keyed));
    return [
      ...listCacheProblems(perUser.filter((t) => !named.has(t.name)), triggers).map((p) => `${p} (${file})`),
      ...[...named].filter((name) => !perUser.some((t) => t.name === name)).map((name) => `STALE   ${file} exempts ${name}, which its loaders do not read`),
      ...unrecordedCatches(files),
      ...switchReaders(files),
      ...socialKeyProblems([file]),
    ];
  });
}

/** The text from `open` to its matching `close`, or to the end when unbalanced. */
function balanced(source, start, open, close) {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === open) depth++;
    else if (source[i] === close && --depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start);
}

/**
 * Every `catch` on a cached page's path that neither records a fallback nor says why it is not
 * one. A caught error that hands back something drawable (an empty map, the oracle art) is a
 * FALLBACK, and a page payload built over one must not be stored: `recordSoftFailure()` is how
 * the cache hears about it. A catch that rethrows, only loses a key, or makes the page
 * uncacheable some other way says so with a `not a fallback:` comment in its body.
 *
 * Both forms are read: the statement's body up to its matching brace, and `.catch(...)` up to
 * its matching parenthesis.
 */
export function unrecordedCatches(files = loaderFiles()) {
  const out = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const m of source.matchAll(/\bcatch\s*(\([^)]*\))?\s*\{|\.catch\(/g)) {
      const body = m[0].startsWith(".")
        ? balanced(source, m.index + m[0].length - 1, "(", ")")
        : balanced(source, m.index + m[0].length - 1, "{", "}");
      if (/recordSoftFailure\(\)|not a fallback:/.test(body)) continue;
      out.push(`UNRECORDED ${file}:${source.slice(0, m.index).split("\n").length} catches and falls back without recordSoftFailure()`);
    }
  }
  return out;
}

/**
 * A source with its comments removed and every string literal emptied, so nothing quoted can pass for code.
 * A template literal keeps its `${…}` interpolations, which are code. Regex literals are not recognised;
 * the page sources this reads carry none in a cache key.
 */
export function codeOnly(text) {
  let i = 0;
  const scan = (inInterpolation) => {
    let out = "";
    let depth = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === "/" && text[i + 1] === "/") {
        while (i < text.length && text[i] !== "\n") i++;
      } else if (c === "/" && text[i + 1] === "*") {
        const end = text.indexOf("*/", i + 2);
        i = end === -1 ? text.length : end + 2;
      } else if (c === '"' || c === "'") {
        for (i++; i < text.length && text[i] !== c; i++) if (text[i] === "\\") i++;
        i++;
        out += c + c;
      } else if (c === "`") {
        out += "`";
        for (i++; i < text.length && text[i] !== "`"; ) {
          if (text[i] === "\\") i += 2;
          else if (text[i] === "$" && text[i + 1] === "{") {
            i += 2;
            out += "${" + scan(true) + "}";
          } else i++;
        }
        i++;
        out += "`";
      } else {
        if (inInterpolation && c === "{") depth++;
        if (inInterpolation && c === "}") {
          if (depth === 0) { i++; return out; }
          depth--;
        }
        out += c;
        i++;
      }
    }
    return out;
  };
  return scan(false);
}

/** `text` split on its top-level commas (brackets balanced; strings already emptied by `codeOnly`). */
function topLevel(text) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/**
 * The reader (first argument) and key (third) of every `cachePageForUser(...)` call in a source, read from `codeOnly`, so
 * a `friendGeneration(` in a comment or a string keys nothing, and neither does one elsewhere in the page
 * (an unused call, or inside the loader).
 */
export function cacheKeysOf(text) {
  return cacheCalls(codeOnly(text)).filter(({ args }) => args.length >= 3).map(({ args }) => ({ reader: args[0].trim(), key: args[2] }));
}

/** Every `cachePageForUser(...)` call in `src` (already `codeOnly`): its top-level arguments, and where it starts and ends. */
function cacheCalls(src) {
  const calls = [];
  const call = /\bcachePageForUser\s*(?:<[^>]*>)?\s*\(/g;
  for (let m; (m = call.exec(src)) !== null; ) {
    const args = [];
    let depth = 0, start = call.lastIndex, i = start;
    for (; i < src.length; i++) {
      const c = src[i];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) {
        if (depth === 0) break;
        depth--;
      } else if (c === "," && depth === 0) {
        args.push(src.slice(start, i));
        start = i + 1;
      }
    }
    args.push(src.slice(start, i));
    calls.push({ args, start: m.index, end: i });
  }
  return calls;
}

/** The local names a page value-imports from `mod`, or null in the list for a default or namespace import (refused). */
function namesImportedFrom(file, fromFile, mod) {
  const names = [];
  const target = resolve(mod);
  for (const st of file.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    if (resolveImport(resolve(fromFile), st.moduleSpecifier.text) !== target) continue;
    const clause = st.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name) names.push(null);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) names.push(null);
    else if (bindings) for (const el of bindings.elements) if (!el.isTypeOnly) names.push(el.name.text);
  }
  return names;
}

const isFunctionLike = (n) =>
  ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n) ||
  ts.isConstructorDeclaration(n) || ts.isGetAccessorDeclaration(n) || ts.isSetAccessorDeclaration(n) || ts.isClassStaticBlockDeclaration(n);

/** The nearest function around `node`, or the source file itself at module scope. */
function scopeOf(node) {
  for (let n = node.parent; n; n = n.parent) if (isFunctionLike(n) || ts.isSourceFile(n)) return { fn: n };
  return { fn: undefined };
}

/** Every reference to `name` in `file` that is a value use: not the import itself, a property name or a type. */
function usesOf(file, name) {
  const out = [];
  const visit = (n) => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return;
    if (ts.isIdentifier(n) && n.text === name) {
      const p = n.parent;
      const named = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) ||
        ts.isQualifiedName(p) || (ts.isMethodDeclaration(p) && p.name === n) || (ts.isPropertyDeclaration(p) && p.name === n);
      if (!named) out.push(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return out;
}

/** Every `cachePageForUser(...)` call expression in `file`. */
function cacheCallNodes(file, fromFile) {
  const calls = [];
  const pageCache = resolve("src/lib/cache/page-cache.ts");
  let indirect = false;
  const unwrap = (n) => (ts.isParenthesizedExpression(n) ? unwrap(n.expression) : n);
  const named = (n) => (ts.isIdentifier(n) && n.text === "cachePageForUser") ||
    (ts.isPropertyAccessExpression(n) && n.name.text === "cachePageForUser");
  const visit = (n) => {
    if (ts.isImportDeclaration(n)) {
      // Imported under another name or as a namespace, its calls go by a name this cannot see.
      const b = n.importClause?.namedBindings;
      if (b && ts.isNamedImports(b) && b.elements.some((e) => e.propertyName?.text === "cachePageForUser")) indirect = true;
      const spec = ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : "";
      if (b && ts.isNamespaceImport(b) && !n.importClause.isTypeOnly && resolveImport(resolve(fromFile), spec) === pageCache) indirect = true;
      return;
    }
    // A computed member (`cache["cachePageForUser"]`) is a call this cannot follow.
    if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && n.argumentExpression.text === "cachePageForUser") indirect = true;
    if (ts.isCallExpression(n) && named(unwrap(n.expression))) calls.push(n);
    else if (named(n)) {
      // Any other reference (a binding, an argument, a saved member) can call it where this cannot see.
      let p = n.parent;
      while (p && ts.isParenthesizedExpression(p)) p = p.parent;
      if (!(p && ts.isCallExpression(p) && unwrap(p.expression) === n)) indirect = true;
      if (ts.isPropertyAccessExpression(n)) {
        ts.forEachChild(n.expression, visit);
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return { calls, indirect };
}

/**
 * Every way a page's per-request read could be cached after all (`PER_REQUEST_READS`). Read from the page's syntax tree,
 * never its text. Four rules:
 * - the listed module exists, and some cached page imports it (a stale entry exempts nothing, so it is reported);
 * - the page imports it by name, so its uses can be found (a default or namespace import is refused);
 * - every use sits directly in the page's `export default function`, which holds all its `cachePageForUser` calls, each a
 *   plain awaited statement of its body, and in a statement after the last of them. The load runs during that call, so nothing written after it in the same function, once, can reach
 *   the payload. A use in any other function (a nested arrow, a helper, a module-scope `const load = ...`) or at module
 *   scope could be called by the load, so it fails without tracing whether it is: the rule is strict so it can be exact;
 * - no loader on the cached path imports it, because then the module IS the payload's.
 */
export function perRequestProblems(
  pages = CACHED_PAGES,
  perRequest = PER_REQUEST_READS,
  filesOf = (page) => loaderFiles([page], perRequest),
  source = (file) => readFileSync(file, "utf8"),
  exists = (file) => { try { return statSync(file).isFile(); } catch { return false; } },
) {
  const out = [];
  for (const [mod, reason] of Object.entries(perRequest)) {
    if (!reason || !String(reason).trim()) out.push(`PER-REQUEST ${mod} is listed with no reason`);
    if (!exists(mod)) {
      out.push(`PER-REQUEST ${mod} is listed but does not exist`);
      continue;
    }
    let imported = false;
    for (const page of pages) {
      const file = ts.createSourceFile(page, source(page), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const names = namesImportedFrom(file, page, mod);
      if (names.length === 0) continue;
      imported = true;
      if (names.includes(null)) {
        out.push(`PER-REQUEST ${page} imports ${mod} without naming what it uses, so its uses cannot be checked`);
        continue;
      }
      const { calls, indirect } = cacheCallNodes(file, page);
      const homes = new Set(calls.map((c) => scopeOf(c).fn));
      // The page's own function, `export default function`: a module-scope read runs once when the module loads, never per
      // request, and a helper holding the calls can be called twice, its second load taking the first call's read.
      const only = homes.size === 1 ? [...homes][0] : undefined;
      const exported = (f) => ts.isFunctionDeclaration(f) &&
        (ts.getCombinedModifierFlags(f) & ts.ModifierFlags.ExportDefault) === ts.ModifierFlags.ExportDefault;
      const home = only && !indirect && exported(only) ? only : undefined;
      // Order is read from the page body's STATEMENTS, which run one after another, never from source positions: a
      // destructuring default, a pending promise or a loop runs code out of the order it is written in. So each call must
      // be a plain statement of the body, `await cachePageForUser(...)` or `const x = await cachePageForUser(...)`, and a
      // use counts as after the load only when its statement comes later in the body.
      const body = home?.body?.statements ?? [];
      const topOf = (n) => {
        for (let x = n; x; x = x.parent) if (x.parent === home?.body) return body.indexOf(x);
        return -1;
      };
      const plainAt = (c) => {
        let p = c.parent;
        while (p && ts.isParenthesizedExpression(p)) p = p.parent;
        if (!p || !ts.isAwaitExpression(p)) return -1;
        let q = p.parent;
        while (q && ts.isParenthesizedExpression(q)) q = q.parent;
        const stmt = ts.isExpressionStatement(q) ? q
          : ts.isVariableDeclaration(q) && ts.isIdentifier(q.name) && q.initializer && q.parent.declarations.length === 1 ? q.parent.parent
          : undefined;
        return stmt && stmt.parent === home?.body ? body.indexOf(stmt) : -1;
      };
      const callAt = calls.map(plainAt);
      const plain = callAt.every((i) => i >= 0);
      const lastCall = Math.max(...callAt);
      for (const name of names) {
        for (const use of usesOf(file, name)) {
          const at = use.getStart(file);
          const { fn } = scopeOf(use);
          const inCall = calls.some((c) => c.pos <= at && at < c.end);
          let why = null;
          if (inCall) why = "inside cachePageForUser's load, so it would be cached";
          else if (!home) why = "in a page whose cachePageForUser calls are not all made directly in its exported page function, so it cannot be checked";
          else if (!plain) why = "in a page whose cachePageForUser calls are not each a plain awaited statement of its page function, so their order cannot be read";
          else if (fn !== home) why = "outside the page's own function, where the load could call it";
          else if (topOf(use) <= lastCall) why = "before cachePageForUser's load, where its result could reach the cached payload";
          if (why) out.push(`PER-REQUEST ${page} uses ${name} (from ${mod}) ${why}`);
        }
      }
      if (filesOf(page).map((f) => f.split("\\").join("/")).includes(mod)) {
        out.push(`PER-REQUEST ${mod} is imported by a loader on ${page}'s cached path, so it is not read per request`);
      }
    }
    if (!imported) out.push(`PER-REQUEST ${mod} is listed but no cached page imports it`);
  }
  return [...new Set(out)];
}

/**
 * A FRIEND's rows ride a cached page only with the friends' stamps in its key (social plan, scope §5).
 * The reader's own stamp moves when the reader writes, never when a friend does, so a page whose loaders
 * reach `src/lib/social/` (where every cross-user read lives) must call `friendGeneration` inside the KEY
 * argument of its `cachePageForUser` call (`cacheKeysOf`), or a friend's write leaves it stale. A page that reaches the module is held to
 * the rule whether or not it reads a friend's data today: the import is the cheap, honest proxy.
 */
export function socialKeyProblems(
  pages = CACHED_PAGES,
  filesOf = (page) => loaderFiles([page]),
  source = (file) => readFileSync(file, "utf8"),
) {
  const out = [];
  for (const page of pages) {
    const social = filesOf(page)
      .map((f) => f.split("\\").join("/"))
      .filter((f) => f.includes("src/lib/social/"));
    if (social.length === 0) continue;
    // EVERY key on the page: reachability is page-level, so it cannot say which call's loader reads a friend.
    const keys = cacheKeysOf(source(page));
    // ...as a BARE ELEMENT of the key array, exactly `await friendGeneration(<the call's reader>)`. Anything
    // looser (unawaited, wrapped in an expression, another account's id) keys something that does not move
    // with the friends' stamps, so the rule is the one shape that carries the generation unchanged.
    const keyed = ({ reader, key }) => {
      const text = key.trim();
      if (!text.startsWith("[") || !text.endsWith("]")) return false;
      return topLevel(text.slice(1, -1)).some((el) => {
        const m = /^await\s+friendGeneration\s*\(\s*([^,()]*?)\s*\)$/.exec(el.trim());
        return m !== null && m[1] === reader;
      });
    };
    if (keys.length === 0 || !keys.every(keyed)) {
      out.push(`FRIEND KEY ${page} reaches ${social[0]} but keys no friendGeneration(): a friend's write would leave it stale`);
    }
  }
  return out;
}

const TABLE_MODULE = "src/db/schema.ts";

/** A file's top-level names: what each declares, imports or re-exports. Read once per check. */
function moduleOf(file, cache) {
  if (cache.has(file)) return cache.get(file);
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = { source, declared: new Map(), imported: new Map(), stars: [] };
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node) && node.importClause && !node.importClause.isTypeOnly) {
      const from = resolveImport(file, node.moduleSpecifier.text);
      const { name, namedBindings } = node.importClause;
      if (name) out.imported.set(name.text, [from, "default"]);
      if (namedBindings && ts.isNamespaceImport(namedBindings)) out.imported.set(namedBindings.name.text, [from, "*"]);
      else for (const e of namedBindings?.elements ?? []) if (!e.isTypeOnly) out.imported.set(e.name.text, [from, (e.propertyName ?? e.name).text]);
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier) {
      const from = resolveImport(file, node.moduleSpecifier.text);
      if (!node.exportClause) out.stars.push(from);
      else if (ts.isNamedExports(node.exportClause)) for (const e of node.exportClause.elements) out.imported.set(e.name.text, [from, (e.propertyName ?? e.name).text]);
    } else if (ts.isVariableStatement(node)) {
      const bind = (name, d) => (ts.isIdentifier(name) ? out.declared.set(name.text, d) : name.elements.forEach((e) => ts.isBindingElement(e) && bind(e.name, d)));
      node.declarationList.declarations.forEach((d) => bind(d.name, d));
    } else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) {
      out.declared.set(node.name.text, node);
    }
  }
  cache.set(file, out);
  return out;
}

/** The module an `await import("x")` names, or null: `(await import("x")).name` and `const { name } = await import("x")`. */
function awaitedImport(node) {
  while (ts.isParenthesizedExpression(node)) node = node.expression;
  if (!ts.isAwaitExpression(node)) return null;
  node = node.expression;
  return ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0]) ? node.arguments[0].text : null;
}

/**
 * The per-user tables a `cacheForCollection` call's loader reads, followed FUNCTION BY FUNCTION from the call.
 *
 * `loaderFiles` follows whole files, which is right for a page keyed on every table the reader has and useless here: the
 * file that pairs a reader's cards also asks which decks hold them, and only the first may be in the saved list. A name
 * reached by a dynamic import counts as a static one does. A dynamic import whose names cannot be read is a problem of
 * its own rather than a silence.
 */
export function collectionCallTables(file, tables = schemaTables()) {
  const cache = new Map();
  const calls = [];
  const found = new Map();
  const unread = [];
  const byName = new Map([...tables.values()].map((t) => [t.name, t]));
  const seen = new Set();
  const root = resolve(file);
  const queue = [];
  const read = (from, name, by = root) => {
    if (!from) return;
    if (relative(process.cwd(), from) === TABLE_MODULE) {
      // The database client takes the whole schema and reads nothing with it. Anyone else's tables cannot be told apart.
      const whole = `${relative(process.cwd(), by)} uses the whole schema without naming a table`;
      if (name === "*" && !relative(process.cwd(), by).startsWith("src/db/") && !unread.includes(whole)) unread.push(whole);
      const table = tables.get(name);
      if (table) found.set(table.name, table);
      return;
    }
    const id = `${from} ${name}`;
    if (seen.has(id)) return;
    seen.add(id);
    const mod = moduleOf(from, cache);
    if (mod.declared.has(name)) queue.push([from, mod.declared.get(name)]);
    else if (mod.imported.has(name)) read(...mod.imported.get(name), from);
    else if (name === "*") for (const each of mod.declared.keys()) read(from, each);
    else for (const star of mod.stars) read(star, name);
  };
  const walk = (from, top) => {
    const mod = moduleOf(from, cache);
    const visit = (node) => {
      if (ts.isTypeNode(node)) return;
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
        for (const m of node.text.replace(/--.*$/gm, "").matchAll(/\b(?:from|join)\s+"?([a-z_]+)"?/gi)) if (byName.has(m[1])) found.set(m[1], byName.get(m[1]));
      }
      if (ts.isPropertyAccessExpression(node)) {
        const spec = awaitedImport(node.expression);
        if (spec) return read(resolveImport(from, spec), node.name.text);
        // `schema.decks`, off an `import * as schema`.
        const whole = ts.isIdentifier(node.expression) && mod.imported.get(node.expression.text);
        if (whole && whole[1] === "*") return read(whole[0], node.name.text, from);
        return visit(node.expression);
      }
      if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectBindingPattern(node.name)) {
        const spec = awaitedImport(node.initializer);
        if (spec) return node.name.elements.forEach((e) => read(resolveImport(from, spec), (e.propertyName ?? e.name).getText()));
      }
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        unread.push(`${relative(process.cwd(), from)} imports ${node.arguments[0].getText()} without naming what it takes`);
        return;
      }
      if (ts.isPropertyAssignment(node)) return visit(node.initializer);
      if (ts.isIdentifier(node) && (mod.declared.has(node.text) || mod.imported.has(node.text))) read(from, node.text);
      ts.forEachChild(node, visit);
    };
    visit(top);
  };
  const find = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === "cacheForCollection") calls.push(node);
    ts.forEachChild(node, find);
  };
  find(moduleOf(root, cache).source);
  for (const call of calls) walk(root, call.arguments[3]);
  while (queue.length) walk(...queue.pop());
  return { calls: calls.length, perUser: [...found.values()].filter((t) => t.owner).map((t) => t.name).sort(), unread };
}

/** The files that save a list under the collection's counter: each names it once, by a literal the build fingerprints. */
export const COLLECTION_LISTS = [
  "src/lib/collection/payload.ts", "src/app/collection/(list)/sets/page.tsx", "src/app/collection/(list)/sets/[code]/page.tsx",
];

/** Every table a collection list saves that its counter does not cover, and every read the check could not follow. */
export function collectionListProblems(files = COLLECTION_LISTS, covered = COLLECTION_STAMP_TABLES) {
  return files.flatMap((file) => {
    const { calls, perUser, unread } = collectionCallTables(file);
    return [
      ...(calls === 0 ? [`STALE   ${file} is listed in COLLECTION_LISTS and calls cacheForCollection nowhere`] : []),
      ...perUser.filter((t) => !covered.includes(t)).map((t) => `UNOWNED ${t} is read into a list ${file} saves, and a write to it does not move collection_stamp`),
      ...unread.map((u) => `UNREAD  ${u}, so what it reads into a saved list cannot be checked`),
    ];
  });
}
