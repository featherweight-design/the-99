// The public loaders read the CATALOG and nothing about a person (launch epic L12, F3 groundwork).
//
// `src/lib/public/**` is what a signed-out visitor's page is drawn from, cached once for everyone. If one of its
// modules reached a per-user table, a request API (cookies, headers, the session) or a module that does, a visitor's page
// could differ by visitor or leak one. This follows imports from every entry in that directory through `src/lib` and
// fails on:
//
//   - a table outside ALLOWED_TABLES. An allowlist, not a "carries user_id" test: `schemaTables` calls a table per-user only
//     when its body names `user_id`, `deck_id` or `version_id`, and 48 tables pass that test that hold data about people
//     (`pods`, `friend_invites`, `payment_records`, `rule_zero_tables`, `account_tombstones`...);
//   - a reachable file under FORBIDDEN_DIRS;
//   - a reachable file that names a request API or the auth library, or imports from `src/app` or `src/components`.
//
// Static, no server, no database. Comments are stripped before scanning, so prose about a cookie is not a finding.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import { importsOf, loaderFiles, schemaTables } from "./list-cache-tables.mjs";

export const PUBLIC_DIR = "src/lib/public";

/**
 * The catalog tables a public page may be drawn from. Adding one is a deliberate, reviewed diff.
 *
 * `catalog_refreshes` (F3 PR 2a): one row, the time the catalog last moved, read by `catalogGeneration` for the loader
 * cache's key. Nothing about a person.
 *
 * `precons` (public landing PR 1): MTGJSON's Commander precon decks, one row per deck file, replaced whole by the precon
 * ingest. The landing counts them (and the plain ones, `twin_of` null) and names the featured Overview's deck. No reader
 * owns a row.
 *
 * `precon_synopses` (public landing PR 1): each plain precon's pre-written Overview, built once on staging and copied.
 * The landing counts the current ones and features one (`precon-overview.ts`). The synopsis reads only the precon's list
 * and the catalog (`synopsis/generate.ts`), so nothing in a row is anyone's; its cost columns are the build's, not a player's.
 *
 * `precon_cards` (public landing PR 1): each precon's list as the feed gives it. The featured Overview is shown only beside
 * the list it was written for (`overviewForList`, the signed-in precon page's rule), so the public read fingerprints the
 * list. Replaced whole by the precon ingest; no reader owns a row.
 *
 * `spellbook_variants` (public landing PR 1): Commander Spellbook's combo variants, ingested whole by `Combo refresh`.
 * The landing counts them. Catalog data with no reader column.
 *
 * `lore_pieces` (Card of the week, Lore Release 2): the pieces a person on the team writes and an admin schedules for
 * `/lore`. The public loader (`lore.ts`) reads only pieces that are out (scheduled, publish time passed) and only the
 * columns a reader sees. The writer is a byline typed as plain text, not an account.
 *
 * `magic_story_posts` (Card of the week C1): Wizards' Magic Story posts found by the What's new sitemap reader (title,
 * link, date, never the text) and the set an admin matched each to. The card page's *The story* box links the set's
 * first matched post. Nothing about a person: the admin who matched it is not stored on the row.
 *
 * `commander_strategies` (Strategies for this commander): the less obvious strategies written for a commander, loaded on
 * staging and copied. Written from the commander and the catalog alone; no reader owns a row.
 */
export const ALLOWED_TABLES = new Set([
  "cards", "printings", "sets", "commander_support", "commander_support_cards", "card_bracket_flags", "catalog_refreshes",
  "precons", "precon_cards", "precon_synopses", "spellbook_variants", "lore_pieces", "magic_story_posts",
  "commander_strategies",
]);

/** Directories (under `src/lib`) a public loader may not reach, whatever they read: they hold, or sit in front of, per-user data. */
export const FORBIDDEN_DIRS = [
  "src/lib/social/", "src/lib/collection/", "src/lib/decks/", "src/lib/account/", "src/lib/invites/", "src/lib/payments/",
  "src/lib/flags/", "src/lib/wishlist/", "src/lib/profile/", "src/lib/recs/user", "src/lib/cache/page-cache", "src/lib/cache/user-lists",
  // The model paths (public landing PR 4a): a public page never starts a model call, so nothing that does is reachable from one.
  "src/lib/model/", "src/lib/tuning/", "src/lib/synopsis/", "src/lib/intake/", "src/lib/swaps/",
];

const FORBIDDEN_TEXT = [
  [/\bnext\/headers\b/, "imports next/headers (a request API)"],
  [/\bcookies\s*\(/, "calls cookies()"],
  [/\bheaders\s*\(/, "calls headers()"],
  [/\bauth\s*\(/, "calls auth()"],
  [/@clerk\//, "imports the auth library"],
  [/\bfrom\s+["'][^"']*\/(?:app|components)\//, "imports from src/app or src/components"],
  // The walk follows only static `import ... from`; these make an edge it cannot see, so they are refused outright.
  [/\bimport\s*\(/, "uses a dynamic import (the guard cannot follow it)"],
  [/\brequire\s*\(/, "uses require (the guard cannot follow it)"],
  [/^\s*import\s+["']/m, "has a side-effect import (the guard cannot follow it)"],
];

/**
 * Source with block comments and whole-line `//` comments removed, so a sentence about a cookie is not a use of one. A
 * trailing `// ...` is deliberately KEPT: a `//` inside a string (` // `, a URL) would otherwise hide the rest of its line,
 * and a trailing comment that names a request API is at worst a false finding, which fails safe.
 */
export function codeOnly(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** A path as a directory-ish key: no extension, no trailing `/index`, so `src/lib/social.ts` and `src/lib/social/index.ts` both read as `src/lib/social`. */
const dirKey = (file) => file.replace(/\.(?:m?[jt]sx?)$/, "").replace(/\/index$/, "");

/** Every relative import in `text`, resolved from `file` to a repo-relative path. */
export function relativeImports(file, text) {
  return [...text.matchAll(/\b(?:from|import)\s+["'](\.{1,2}\/[^"']*|@\/[^"']*)["']/g)]
    .map((m) => (m[1].startsWith("@/") ? posix.join("src", m[1].slice(2)) : posix.normalize(posix.join(posix.dirname(file), m[1]))));
}

/** The entries: every non-test `.ts` file directly in the public directory. */
export function publicEntries(dir = PUBLIC_DIR) {
  return readdirSync(dir).filter((f) => f.endsWith(".ts") && !/\.test\./.test(f)).map((f) => `${dir}/${f}`);
}

/**
 * Findings for a set of files, given a reader for their text. Split from the file walk so a test can feed fixtures.
 * @param {string[]} files
 * @param {(file: string) => string} read
 * @param {Map<string, { name: string }>} tables
 */
export function judge(files, read, tables = schemaTables()) {
  const findings = [];
  for (const file of files) {
    if (FORBIDDEN_DIRS.some((d) => `${dirKey(file)}/`.startsWith(d))) findings.push({ path: file, why: "reachable from a public loader, and holds or fronts per-user data" });
    const text = codeOnly(read(file));
    for (const [re, why] of FORBIDDEN_TEXT) if (re.test(text)) findings.push({ path: file, why });
    // The walk reads only files under src/lib; an import that lands anywhere else is a file nothing would scan.
    for (const target of relativeImports(file, text)) {
      if (!target.startsWith("src/lib/") && !/^src\/db(\/(index|schema))?$/.test(target)) findings.push({ path: file, why: `imports ${target}, outside src/lib and src/db, which the guard does not read` });
    }
    const named = new Set();
    for (const [binding, t] of tables) if (new RegExp(`\\b${binding}\\b`).test(text)) named.add(t.name);
    const byName = new Map([...tables.values()].map((t) => [t.name, t]));
    for (const m of text.matchAll(/\b(?:from|join|into|update)\s+(?:"?public"?\.)?"?([a-z_]+)"?/gi)) if (byName.has(m[1])) named.add(m[1]);
    for (const name of named) if (!ALLOWED_TABLES.has(name)) findings.push({ path: file, why: `reads \`${name}\`, which is not on the public allowlist` });
  }
  return findings;
}

export function publicReadFindings(entries = publicEntries()) {
  const files = loaderFiles(entries, {});
  return { files: files.length, findings: judge(files, (f) => readFileSync(f, "utf8")) };
}

// ---------------------------------------------------------------------------------------------------------------------
// The public SURFACE (launch epic F3): the page files and every component they draw. The loaders above cover what a public
// page READS; this covers what it RENDERS, so a component borrowed from a signed-in surface cannot carry a session read,
// a per-user module or a server action into a page a stranger opens.
//
// Entries are the components the public pages are built from, plus every file under the public route and component
// directories once they exist. The walk follows VALUE imports (an `import type` carries nothing at runtime) through
// `src/components` and `src/lib`, and fails on:
//
//   - a reachable file under FORBIDDEN_DIRS;
//   - a reachable file that names a request API or the auth library. A page FILE (`page.tsx`, not a layout) may call
//     `headers()` (it hands them to `observeAnonymousHit`); nothing it imports may;
//   - a dynamic import, `require` or a side-effect import other than a stylesheet: edges the walk cannot follow;
//   - a reachable file that is a server action (`"use server"`), or a value import from `src/app` (an action or a page);
//   - a table off ALLOWED_TABLES, as for the loaders.

/** The shared components the public pages draw, before their own directories exist. Adding one is a reviewed diff. */
export const PUBLIC_SURFACE_COMPONENTS = [
  "src/components/cards/oracle-text.tsx",
  "src/components/cards/card-turn.tsx",
  "src/components/cards/mana-pips.tsx",
  "src/components/cards/card-fact-mark.tsx",
  "src/components/cards/card-tilt.ts",
  // The card modal's art side (demo split 5k-1): props-only, so the walk keeps it free of per-reader imports.
  "src/components/cards/card-modal-art-side.tsx",
  // The card modal's pure parts (demo 5l-e): hooks, plates and the zoom layer the signed-in and demo modals share.
  "src/components/cards/card-modal-parts.tsx",
  // The card modal's dialog hooks (demo 5l-e PR 2): the sheet snap, Escape ladder, paging keys, focus returns and turn handlers both modals share.
  "src/components/cards/card-modal-hooks.ts",
  // The card details provider's paging pieces (demo 5l-e PR 3): the arrival, the announcer, the paged focus return, the plates and the Prev/Next wiring. The provider uses them; the demo host forks them until it repoints (5l-f).
  "src/components/cards/card-detail-paging.ts",
  // The card modal's content column (demo split 5k-2): props-only; what writes or reads a reader crosses as a node.
  "src/components/cards/card-modal-sheet.tsx",
  "src/components/decks/bracket-mark.tsx",
  // The landing demo's drawing halves (public landing demo splits, plan 2026-11-08): the collection grid and the Commanders
  // row, drawn by the signed-in pages and, later, by the demo from the fictional fixture. Listed so the walk keeps them
  // pure: a value import from a per-user module, a server action or a request API fails here.
  "src/components/collection/grid-view.tsx",
  "src/components/commanders/commander-row.tsx",
  "src/components/commanders/commanders-list.tsx",
  // Proposed cuts and Mana Balance (split 5f): the drawing halves, props in and JSX out. The signed-in panels keep the read,
  // the presses, the optimistic flips and the card-detail provider, and render these.
  "src/components/decks/cuts-view.tsx",
  "src/components/decks/mana-balance-view.tsx",
  // Top off, the rows (split 5g): the drawing half, props in and JSX out. The signed-in list keeps the read, the selection, the
  // actions and the card-detail and hover-preview providers, and hands the name trigger and the row handlers down.
  "src/components/decks/top-off-rows.tsx",
  // Top off, the list frame (split 5h): the head, the bulk pair's drawing, the rows' group and the commit row, figures and presses in as props.
  "src/components/decks/top-off-frame.tsx",
  "src/components/intake/choose-results-view.tsx",
  "src/components/intake/choose-row-view.tsx",
  "src/components/intake/choose-header.tsx",
  "src/components/decks/lock-cards-context.tsx",
  "src/components/decks/got-it-context.tsx",
  "src/components/moments/moments-context.tsx",
  "src/components/cards/card-detail-context.tsx",
  // Shopping and the buy tag (split 5i): the buy tag, the Shopping key (with the spare marks it reads) and the tokens' Shopping rows'
  // drawing. The signed-in tokens group keeps the provider read, the presses and the actions, and renders the view.
  "src/components/decks/buy-tag.tsx",
  "src/components/decks/shopping-key.tsx",
  "src/components/social/spare-key-item.tsx",
  "src/components/decks/tokens-shopping-view.tsx",
  "src/components/decks/analysis-panel.tsx",
  "src/components/decks/synopsis-overview.tsx",
  "src/components/decks/synopsis-text.tsx",
  "src/components/decks/suggestion-lists.tsx",
  "src/components/decks/suggestion-card.tsx",
  "src/components/decks/suggestion-line.tsx",
  "src/components/decks/decklist-row.tsx",
  "src/lib/demo/projected.ts",
  "src/lib/demo/wire.ts",
  "src/components/decks/mark-key.tsx",
  "src/components/decks/decks-mark-key.tsx",
  "src/components/decks/decklist-group-header.tsx",
  "src/components/decks/suggested-changes-run.tsx",
  // Precon Upgrade, the landing demo's step 7 (A5b): the shipped result and the step that draws it, so the walk keeps both free of per-user modules.
  "src/components/decks/precons/upgrade/result-view.tsx",
  "src/components/landing/demo/demo-step-upgrade.tsx",
  "src/components/decks/suggested-changes-confirm.tsx",
  "src/components/decks/suggested-changes-intake.tsx",
  "src/components/decks/suggested-changes-pick-line.tsx",
  // The card detail's non-modal blocks (split 5j): proxy decks, bracket facts, owned line, receipt heading, availability receipt, props in and JSX out.
  "src/components/cards/card-detail-blocks.tsx",
  // Which deck (split 5k): the drawing half of Find a deck's view and the rows it and the picker draw, props in and JSX out. The
  // signed-in `fits-view.tsx` keeps the list and panel reads, the state and the four writes, and renders the drawing.
  "src/components/cards/fits-view-drawing.tsx",
  "src/components/cards/fits-rows.tsx",
  "src/components/decks/deck-row-wiring.tsx",
  "src/components/decks/use-basic-count.ts",
  "src/components/decks/spent-slot-undo.ts",
  "src/components/ui/external-link.tsx",
  "src/components/marks.tsx",
  "src/lib/cards/gradients.ts",
  "src/lib/cards/colors.ts",
];

/** The public routes' and components' own directories: every file in them is an entry. */
export const PUBLIC_SURFACE_DIRS = [
  "src/app/card", "src/app/commander", "src/app/d", "src/app/lore", "src/components/public", "src/components/landing", "src/components/lore",
];

const isPageFile = (file) => /^src\/app\/.*\/page\.tsx?$/.test(file);

/**
 * Modules a PAGE FILE may import whose graphs the walk does not follow, each with the reason it cannot change what the page
 * draws. Imported from anything but a page file, they are walked and judged like any other module (and fail). Adding one
 * is a deliberate, reviewed diff (F3 PR 2a).
 */
export const PAGE_ONLY_MODULES = new Map([
  // The anonymous counter: called with the request's headers, it returns nothing, counts the hit in `rate_hits` AFTER the
  // response, and swallows every failure. Its graph holds the signed-in counter (`observe.ts`, `requestFlags`), which
  // the anonymous path never calls.
  ["src/lib/rate/anon.ts", "counts the visitor's read after the response; nothing it returns is drawn"],
  // The page's own switch, decided with NO account (`resolveFlags(null)`): a plumbing switch takes the app-wide
  // override alone, so every visitor gets the same answer.
  ["src/lib/flags/snapshot.ts", "decides the page's plumbing switch app-wide, with no account"],
  // The launch list's server action. A page file only hands it down as a prop; it runs on the visitor's press, never while
  // the page is drawn. It writes one address, capped per visitor and across everyone, and answers saved or refused alone
  // (an address already listed answers like a new one), so nothing about any reader comes back.
  ["src/app/landing-actions.ts", "handed to the signed-out block as a prop; saves an address for launch and returns only saved or refused"],
]);

/**
 * Files under a FORBIDDEN_DIR the SURFACE walk (not the loader walk) may reach, because the file is pure drawing or
 * arithmetic that only sits in a per-user directory by history. The directory rule is the one thing relaxed, and only for
 * the exact file named: the walk still follows its imports and judges it like any other file, so a table, `auth()`, a
 * request API, a server action or a dynamic import in it (or an unlisted forbidden-directory file it imports) still fails.
 * Exact paths, no globs, each with the reason it holds no per-user data. An entry is added in the PR that first needs it,
 * and one that no longer exists or no longer sits in a forbidden directory fails the test.
 */
export const PURE_MODULES = new Map([
  ["src/lib/decks/card-tag-rules.ts", "a card tag's spelling rules (normalise, case-blind key, canonical spelling) over words it is handed; reads no table"],
  ["src/lib/collection/browse.ts", "card-browse types and pure sort, art and finish helpers over rows it is handed; reads no table"],
  ["src/lib/collection/foil-tally.ts", "the foil glint's finish and part-foil count from a card it is handed; type-only imports, reads no table"],
  ["src/lib/collection/added-at.ts", "a holding's arrival stamp rules and the Date added fold over values it is handed; imports only the pure key, reads no table"],
  ["src/lib/collection/key.ts", "a holding's key derived from the row it is handed; no imports, reads no table"],
  ["src/lib/collection/quick-filters.ts", "the quick chips' keys, bitmask and predicate over a card it is handed; reads no table"],
  ["src/lib/collection/copy-price.ts", "a one-line re-export of `src/lib/cards/copy-price.ts`, which is pure"],
  ["src/lib/decks/availability.ts", "a one-line re-export of `src/lib/cards/availability.ts`, which is pure"],
  ["src/lib/decks/price.ts", "a one-line re-export of `src/lib/cards/price-fact.ts`, which is pure"],
  ["src/lib/decks/format.ts", "number and label formatting over values it is handed; reads no table"],
  ["src/lib/decks/notes-field.ts", "a note's field and body conversion; pure text rules"],
  ["src/lib/synopsis/based-on.ts", "the Overview's based-on line from a snapshot it is handed; pure"],
  ["src/lib/synopsis/facts-extra.ts", "the Overview's extra deck facts from a deck it is handed; pure"],
  ["src/lib/synopsis/facts.ts", "the Overview's deck facts from a deck it is handed; pure"],
  ["src/lib/synopsis/hate-example.ts", "the one card name the Overview prompt and the benchmark copy both cite; a constant"],
  ["src/lib/synopsis/land-count.ts", "the land-count rule over a deck it is handed; pure"],
  ["src/lib/synopsis/limits.ts", "the Overview's fixed numbers; pure"],
  ["src/lib/synopsis/stages-view.ts", "the Overview's stage view from the run's stages; pure"],
  ["src/lib/synopsis/types.ts", "the Overview's types and pure helpers"],
  ["src/lib/decks/grouping.ts", "a deck's card-type and role grouping over cards it is handed (the public deck list); reads no table"],
  ["src/lib/decks/public-link-token.ts", "the public deck link token's shape check, mint and path; no imports, reads no table"],
  ["src/lib/decks/basic-type.ts", "whether a type line is a basic land's; pure"],
  ["src/lib/decks/shopping.ts", "the shopping list rules over cards it is handed; reads no table"],
  ["src/lib/tuning/bracket-shift.ts", "the bracket a change would move a deck to, from values it is handed; pure"],
  ["src/lib/decks/bulk-concession.ts", "the bulk pair's concession line and plan type over shortfalls it is handed; pure"],
  ["src/lib/decks/last-slots.ts", "the Top off pool's types and pure rules (canSeed, the negative cut) over cards it is handed; type-only imports, reads no table"],
  ["src/lib/decks/draft-shape.ts", "the draft deck's shape and its pure comparisons; reads no table"],
  ["src/lib/decks/mix.ts", "the deck's card-type mix arithmetic over cards it is handed; pure"],
  ["src/lib/decks/mutation-result.ts", "the deck mutations' result types and fallback messages; pure"],
  ["src/lib/intake/fill-gate.ts", "the fill gate's pure rule over figures it is handed"],
  ["src/lib/tuning/v2/bracket-aim.ts", "whether a pick reaches the asked bracket, from values it is handed; pure"],
  ["src/lib/tuning/v2/charge.ts", "what a Suggested changes run charges, from values it is handed; pure"],
  ["src/lib/tuning/v2/count.ts", "the Suggested changes ask's count rules; pure"],
  ["src/lib/tuning/v2/intake.ts", "the Suggested changes intake's usual-count rules; pure"],
  ["src/lib/tuning/v2/results.ts", "the Suggested changes run's result shaping from values it is handed; pure"],
  ["src/lib/decks/row-name.ts", "a deck row's displayed name from a card it is handed; pure"],
  ["src/lib/decks/row-tag.ts", "the one tag a deck row draws (buy, proxy or none) from a card it is handed; pure"],
  ["src/lib/swaps/context.tsx", "the swap tools' context and hook; null outside a deck page, calls no action"],
  ["src/lib/swaps/limit.ts", "the Shopping limit's pure rules over cents it is handed"],
  ["src/lib/decks/just-owned.ts", "the owned-ring's note registry and timing: in-memory state keyed by deck and card, no I/O and no read"],
  ["src/lib/decks/grouping.ts", "the deck row's card shape and its pure grouping and basic-land rules; reads no table"],
  ["src/lib/decks/deck-name.ts", "sanitises a deck name string it is handed"],
  ["src/lib/decks/notes-body.ts", "parses a note's text for card tags; no read"],
  ["src/lib/decks/stats.ts", "a deck's four figures computed from cards it is handed; stated pure in its header"],
  ["src/lib/intake/answers.ts", "Help me choose's answers as pure values and rules; stated pure in its header"],
  ["src/lib/intake/limits.ts", "the read's fixed numbers; stated pure and client-safe in its header"],
  ["src/lib/intake/match.ts", "the free word match over a phrase index the caller hands in; stated pure in its header"],
  ["src/lib/intake/params.ts", "parses and serialises the results screen's URL params"],
  ["src/lib/intake/present.ts", "the results screen's sentences and figures from rows it is handed; stated pure in its header"],
  ["src/lib/intake/rank.ts", "the search's ranking rules over facts a loader gathered; stated pure in its header"],
  ["src/lib/intake/submit.ts", "the form's param names and pure submit helpers; imports no action"],
  ["src/lib/intake/vocabulary.ts", "the theme rules and picker vocabulary; stated pure in its header"],
  ["src/lib/profile/fit.ts", "fit arithmetic over profiles it is handed"],
  // Proposed cuts and Mana Balance (split 5f):
  ["src/lib/decks/new-in-days.ts", "the New in shelf's 30-day window and its days-left arithmetic over dates it is handed; no imports, reads no table"],
  ["src/lib/decks/deck-size.ts", "the deck-size constants (DECK_TOTAL and kin); numbers, and a type import"],
  ["src/lib/decks/job-tally.ts", "counts job rows it is handed by card; reads nothing"],
  ["src/lib/decks/label-role-counts.ts", "counts role labels over the rows it is handed; reads nothing"],
  ["src/lib/model/allowance-rule.ts", "the model allowance as arithmetic over an allowance it is handed (client-safe by its own header); reads no account"],
  ["src/lib/model/credit-line.ts", "words for an allowance it is handed, through copy and allowance-rule; reads no account"],
  ["src/lib/profile/build.ts", "builds a deck profile (mana needs, role counts) from the cards it is handed; the stored profile is read in stored-sql.ts, which nothing here imports"],
  ["src/lib/swaps/context.tsx", "the swap tools' page context (limit, receipts, the open stand-ins sheet) held in state; imports no action and reads no table, and the Shopping key reads only `limitCents` from it"],
  ["src/lib/swaps/limit.ts", "the Shopping limit's default, clamp and dollar formatting as arithmetic over numbers it is handed"],
  ["src/lib/swaps/land.ts", "reads a land's colors and types from its own text; no model call and no read"],
  ["src/lib/tuning/cuts-ask.ts", "how many cuts a run asks for, from numbers it is handed"],
  ["src/lib/tuning/cuts-count.ts", "the free count's rows and chips from a deck's counts it is handed; reads nothing"],
  ["src/lib/tuning/cuts-state.ts", "the shape of the Proposed cuts panel and `cutStands`, a comparison over a row; types and arithmetic"],
  ["src/lib/tuning/limits.ts", "the tuning tools' limits and timeouts as constants and pure checks over what they are handed"],
  ["src/lib/tuning/mana-view.ts", "Mana Balance's view of a balance (colors, needs, tapped total) from the data it is handed; the read is mana-actions"],
  ["src/lib/tuning/pick-n.ts", "the pick-N state machine over counts it is handed (`pickState`); no imports"],
  // The landing demo's deck steps (5l):
  ["src/lib/decks/sort-cards.ts", "the deck list's row comparator over cards it is handed; stated pure and free of UI imports in its header"],
  ["src/lib/decks/sort-memory.ts", "the deck list's sort keys, defaults and their string form; constants and parsing, no storage access"],
  ["src/lib/decks/top-off-groups.ts", "Top off's groups by role over the candidates and figures it is handed; reads no table"],
  ["src/lib/decks/shelf-cap.ts", "how many rows a shelf draws before it folds; numbers, reads no table"],
  // The landing demo's life tracker (the Game night step):
  // The landing demo's Before you buy:
  ["src/lib/social/demo-friends.ts", "the demo's two made-up friends and their spares; constants, a type import and the name's mint, reads no table"],
  ["src/lib/social/spare-request-rules.ts", "a spare request's fixed days and state rules over values it is handed; reads no table"],
  ["src/lib/social/trade-from.ts", "a trade link's address and way back from values it is handed; reads no table"],
  ["src/lib/swaps/compare.ts", "a stand-in row's comparison fitted to its line over words it is handed; reads no table"],
  ["src/lib/swaps/stand-in-shown.ts", "how many stand-ins a group shows; a number"],
  ["src/lib/social/when.ts", "a date's words (since, closes, a game's day) over dates it is handed; imports copy alone, reads no table"],
]);

/**
 * The dynamic imports the SURFACE walk accepts: a client file that loads modules on demand, so they are their own chunks and
 * not in the page's first load. Exact file -> the exact string literals it may `import()`; no globs, each with the reason. The
 * walk FOLLOWS each target as if it were a static import, so the loaded module is judged like any other file (a table, a
 * request API, a forbidden directory in it still fails); any other dynamic import in the listed file, and `next/dynamic`,
 * `require` and a computed specifier still fail. The loader walk keeps the refusal whole.
 */
export const LAZY_IMPORTS = new Map([
  ["src/components/landing/demo/demo.tsx", { specs: ["../../../lib/demo/projected", "./demo-steps"], why: "Try it loads the committed fixture (~650 KB) and the steps that draw it (the signed-in tools and their copy) together when Start is pressed, so neither is in the landing's first load; the data module reads no table and no request, and the steps are walked like any file" }],
  ["src/components/tracker/dice.ts", { specs: ["@3d-dice/dice-box-threejs"], why: "the life tracker's 3D dice library, loaded on the first roll; a package that draws the numbers it is handed, so there is no file of ours behind it to walk" }],
  ["src/lib/demo/card-details.ts", { specs: ["./card-details/binder.generated", "./card-details/played.generated", "./card-details/over.generated", "./card-details/under.generated", "./card-details/upgrade.generated", "./card-details/guided.generated", "./card-details/shared.generated"], why: "the landing demo's card details (about 2 MB in seven files) are split by step into their own chunks, fetched once the steps have landed and not with them; the loader (re-exported by the steps chunk) is the only client importer of the generated files, each a constant with no import, and the walk follows them like any file" }],
]);

const lazySpecsOf = (file) => LAZY_IMPORTS.get(file)?.specs ?? [];

/** The literal specifiers a listed file may `import()`, found in its code. */
function lazyImportsOf(file, text) {
  const allowed = new Set(lazySpecsOf(file));
  if (allowed.size === 0) return [];
  return [...codeOnly(text).matchAll(/\bimport\s*\(\s*(["'])([^"']+)\1\s*\)/g)].map((m) => m[2]).filter((spec) => allowed.has(spec));
}

/**
 * The code-only text (the view `lazyImportsOf` matches in) with the listed file's allowed literal `import("...")` calls
 * blanked, so the dynamic-import rule sees only the rest: a commented-out call is neither followed nor rewritten.
 */
function withoutLazyImports(file, text) {
  let out = codeOnly(text);
  for (const spec of lazySpecsOf(file)) {
    const escaped = spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\bimport\\s*\\(\\s*(["'])${escaped}\\1\\s*\\)`, "g"), "Promise.resolve()");
  }
  return out;
}

const isImageRouteFile = (file) => /^src\/app\/.*\/opengraph-image\.tsx?$/.test(file);

/**
 * Modules a link-preview image route (`opengraph-image.tsx`, F3 PR 2b) may import unwalked: only the switch, decided the
 * way the page decides it. Not the anonymous counter, and an image route may not call `headers()` (it is not a page file).
 */
export const IMAGE_ROUTE_MODULES = new Map([
  ["src/lib/flags/snapshot.ts", "decides the image's plumbing switch app-wide, with no account, as the page does"],
]);

/**
 * The one read the public surface may make that is NOT the catalog's: a deck its owner chose to share by a public link
 * (public deck link, Hugh's ruling 2026-12-17: "One named token-granted read"). Keyed by the module, each with the ONE route
 * directory whose page and link-preview image files may import it unwalked, and why. The grant is the token, matched in
 * the module's own statement, so the page is the same for every visitor; the module lives in `src/lib/social/` with the
 * other cross-user reads, and its payload is pinned field by field (`public-deck.test.ts`). From anywhere else (a
 * component, another route) it is walked and judged like any other module, and fails.
 */
export const TOKEN_GRANTED_READS = new Map([
  ["src/lib/social/public-deck.ts", { route: "src/app/d/", why: "a deck by its public link token: the owner's opt-in, the same for every visitor" }],
]);

const tokenGranted = (file, next) => {
  const grant = TOKEN_GRANTED_READS.get(next);
  return grant !== undefined && file.startsWith(grant.route) && (isPageFile(file) || isImageRouteFile(file));
};

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map((f) => posix.join(dir, String(f).split("\\").join("/")))
    .filter((f) => /\.(?:ts|tsx)$/.test(f) && !/\.test\./.test(f) && statSync(f).isFile());
}

export function surfaceEntries(components = PUBLIC_SURFACE_COMPONENTS, dirs = PUBLIC_SURFACE_DIRS) {
  return [...components, ...dirs.flatMap(filesUnder)];
}

function resolveSpec(from, spec) {
  if (!spec.startsWith(".") && !spec.startsWith("@/")) return null;
  const base = spec.startsWith("@/") ? posix.join("src", spec.slice(2)) : posix.normalize(posix.join(posix.dirname(from), spec));
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Every file the entries reach by value imports, within `src/components` and `src/lib` (and the entries themselves). */
export function surfaceFiles(entries, read = (f) => readFileSync(f, "utf8"), resolveFn = resolveSpec) {
  const seen = new Set();
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = read(file);
    for (const spec of [...importsOf(source), ...lazyImportsOf(file, source)]) {
      const next = resolveFn(file, spec);
      if (!next || seen.has(next)) continue;
      if (isPageFile(file) && PAGE_ONLY_MODULES.has(next)) continue;
      if (isImageRouteFile(file) && IMAGE_ROUTE_MODULES.has(next)) continue;
      if (tokenGranted(file, next)) continue;
      if (next.startsWith("src/app/")) { stack.push(next); continue; }
      // The database entry and the schema are terminal: the schema declares every table and imports app modules, and
      // what a caller reads from it is judged in the CALLER (its bindings and SQL), as the loader guard does.
      if (/^src\/db\/(?:index|schema)\.ts$/.test(next)) continue;
      if (next.startsWith("src/components/") || next.startsWith("src/lib/") || next.startsWith("src/db/")) stack.push(next);
    }
  }
  return [...seen].sort();
}

const SURFACE_TEXT = [
  [/\bnext\/headers\b/, "imports next/headers (a request API)", "page-may"],
  [/\bheaders\s*\(/, "calls headers()", "page-may"],
  [/\bcookies\s*\(/, "calls cookies()"],
  [/\bauth\s*\(/, "calls auth()"],
  [/\bcurrentUser\s*\(/, "calls currentUser()"],
  [/@clerk\//, "imports the auth library"],
  [/^\s*["']use server["']/m, "is a server action module"],
  // The walk follows only static `import ... from`; these make an edge it cannot see (`next/dynamic` included), so they are
  // refused outright. A stylesheet import is the one side-effect import allowed: it carries no code.
  [/\bimport\s*\(/, "uses a dynamic import (the guard cannot follow it)"],
  [/\brequire\s*\(/, "uses require (the guard cannot follow it)"],
  [/^\s*import\s+["'](?![^"']*\.css["'])/m, "has a side-effect import (the guard cannot follow it)"],
];

/**
 * Findings for the public surface, given the files reached and a reader. A reached `src/app` file that is not one of the
 * entries is a finding of its own: a public component must not import a page or an action.
 */
export function judgeSurface(files, read, entries, tables = schemaTables(), pure = PURE_MODULES) {
  const entrySet = new Set(entries);
  const findings = [];
  for (const file of files) {
    if (!pure.has(file) && FORBIDDEN_DIRS.some((d) => `${dirKey(file)}/`.startsWith(d))) findings.push({ path: file, why: "reachable from a public page, and holds or fronts per-user data" });
    if (file.startsWith("src/app/") && !entrySet.has(file)) findings.push({ path: file, why: "a public page reaches into src/app (a page or an action)" });
    const text = codeOnly(withoutLazyImports(file, read(file)));
    for (const [re, why, allow] of SURFACE_TEXT) {
      if (allow === "page-may" && isPageFile(file)) continue;
      if (re.test(text)) findings.push({ path: file, why });
    }
    // Only a file that imports the schema or names SQL can read a table. A copy module saying "decks" in a sentence cannot.
    if (/db\/schema/.test(text) || /\bsql`/.test(text)) {
      const named = new Set();
      for (const [binding, t] of tables) if (new RegExp(`\\b${binding}\\b`).test(text)) named.add(t.name);
      const byName = new Map([...tables.values()].map((t) => [t.name, t]));
      for (const m of text.matchAll(/\b(?:from|join|into|update)\s+(?:"?public"?\.)?"?([a-z_]+)"?/gi)) if (byName.has(m[1])) named.add(m[1]);
      for (const name of named) if (!ALLOWED_TABLES.has(name)) findings.push({ path: file, why: `reads \`${name}\`, which is not on the public allowlist` });
    }
  }
  return findings;
}

export function publicSurfaceFindings(entries = surfaceEntries()) {
  const files = surfaceFiles(entries);
  return { files: files.length, findings: judgeSurface(files, (f) => readFileSync(f, "utf8"), entries) };
}
