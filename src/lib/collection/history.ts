import { sql } from "drizzle-orm";
import { db } from "../../db";
import type { HistoryRow, HistoryRowState } from "../../db/schema";
import { cartSourceDecks } from "../decks/mark-bought";
import { correctionMoveOf, type CorrectionMove } from "./history-view";
import { cartDecksOf, type CartDecks } from "./deck-line";
import { collectionItemKey, type CollectionItemIdentity } from "./key";
import { HISTORY_RETENTION_DAYS } from "./write";
import { readSyncSummary, type SyncEntrySummary } from "./sync";
import type { HandRow } from "../tokens/hand";
import { standingIds } from "../precons/added";

/**
 * The anchor and the hand entries after it, shared by the count and the keys below. The anchor is the
 * newest confirmed upload of ANY kind, so a Sync moves it (collection sync plan, G7): the edits a Sync
 * kept are behind it afterwards, exactly as a Replace's are. `history.test.ts` pins that.
 */
export const handEntriesSince = (userId: string) => sql`
    with last_upload as (
      select u.id, u.confirmed_at from csv_uploads u
      where u.user_id = ${userId} and u.confirmed_at is not null
      order by u.confirmed_at desc
      limit 1
    ),
    anchor as (
      select
        (select lu.confirmed_at from last_upload lu) as at,
        (select h.seq from collection_history h, last_upload lu
          where h.user_id = ${userId} and h.source = 'csv_uploads:' || lu.id) as seq
    ),
    hand as (
      -- Rows past the retention window are treated as pruned even before the lazy prune has run,
      -- so the keys never name a holding only an aged-out entry touched; the entry still counts.
      select e.seq as seq, case when e.created_at > now() - make_interval(days => ${HISTORY_RETENTION_DAYS}) then e.rows end as rows
      from collection_history e, anchor a
      where e.user_id = ${userId}
        and e.kind in ('add', 'edit', 'revert', 'trade')
        and case
          when a.seq is not null then e.seq > a.seq
          when a.at is not null then e.created_at > a.at
          else true
        end
    )`;

/** The part of a holding's state a hand change can move: its count, its printing and its condition. */
const sameState = (a: HistoryRowState | null, b: HistoryRowState | null): boolean =>
  a === null || b === null
    ? a === b
    : a.quantity === b.quantity && a.scryfallId === b.scryfallId && a.condition === b.condition;

/**
 * What the hand changes since the last upload come to, NET: a holding counts once, and only when it is
 * now different from how that upload left it. Each holding's state at the upload is the `before` of the
 * first entry that touched it, and its state now the `after` of the last, so an add and its revert, or
 * an edit and its undo, leave nothing. Counting entries instead told a player whose precon add and its
 * revert had cancelled that Replace would overwrite four changes while Sync, which compares holdings,
 * found none. An entry whose rows have been pruned names no holding and cannot be netted: it counts as
 * one change, as it always did. The net is therefore exact only while every entry that touched a holding still
 * carries its rows, which holds inside the retention window the warning quotes a figure for; past it a holding
 * whose early entries aged out can still be counted (it never counts less than the entries it can see).
 */
export function netHandChanges(entries: { seq: number; rows: HistoryRow[] | null }[]): { count: number; keys: Set<string> } {
  const first = new Map<string, HistoryRowState | null>();
  const last = new Map<string, HistoryRowState | null>();
  let pruned = 0;
  for (const entry of [...entries].sort((x, y) => x.seq - y.seq)) {
    if (entry.rows === null) {
      pruned += 1;
      continue;
    }
    for (const r of entry.rows) {
      const key = keyOf(r);
      if (!first.has(key)) first.set(key, r.before);
      last.set(key, r.after);
    }
  }
  const keys = new Set<string>();
  for (const [key, before] of first) if (!sameState(before, last.get(key) ?? null)) keys.add(key);
  return { count: keys.size + pruned, keys };
}

async function handChangesSinceUpload(userId: string) {
  const res = await db.execute<{ seq: number | string; rows: HistoryRow[] | null }>(sql`${handEntriesSince(userId)} select seq, rows from hand`);
  return netHandChanges(res.rows.map((e) => ({ seq: Number(e.seq), rows: e.rows })));
}

/**
 * How many holdings the player's hand changes since their last confirmed upload left different: the figure
 * the Replace warning quotes ("N changes you made in the app ... will be overwritten", brief §A), net (`netHandChanges`).
 * Adds, edits and reverts all feed it; an upload does not.
 *
 * Anchored on the newest confirmed upload. When that upload wrote a ledger entry, "since" is by
 * the ledger's own order (`seq`), which no clock can disorder. When it did not (confirmed with the
 * switch off, or before the ledger existed), it is by that upload's `confirmed_at`. A player who
 * never uploaded counts every change they made.
 */
export async function editsSinceUpload(userId: string): Promise<number> {
  return (await handChangesSinceUpload(userId)).count;
}

/**
 * The holdings those same hand changes left different, as `collectionItemKey`s: what the Replace preview
 * tags `edited`. A holding whose changes cancelled is not tagged, as it is not counted above. An entry whose
 * rows have aged out (pruned to null) names nothing, so a holding only that entry touched is not tagged; the
 * count above still includes it.
 */
export async function editedKeysSinceUpload(userId: string): Promise<Set<string>> {
  return (await handChangesSinceUpload(userId)).keys;
}

type BuiltEntry = { source: string | null; rows: HistoryRow[] | null };

/**
 * The hand entries whose effect stands, in ledger order: an entry stands while nothing reverted it, or while the
 * revert that did was itself reverted, up the chain (`standingIds`, the rule precon adds already use). So an add,
 * its revert and that revert's revert leaves the add standing though it still carries `reverted_by`. Pure; `reverts`
 * holds the revert entries a chain can pass through.
 */
export function standingBuiltEntries(
  entries: readonly (BuiltEntry & { id: string; revertedBy: string | null })[],
  reverts: readonly { id: string; revertedBy: string | null }[],
): BuiltEntry[] {
  const standing = standingIds([...entries, ...reverts]);
  return entries.filter((e) => standing.has(e.id)).map(({ source, rows }) => ({ source, rows }));
}

/**
 * Every standing hand entry the player has (an `add` or `edit` whose effect stands), with its source and rows: what
 * `builtLeaving` attributes a first Replace's removals to (S14). Read only for a player who has never uploaded, so it
 * is the whole of how their collection was built. Owner-scoped in both statements.
 */
export async function readBuiltEntries(userId: string): Promise<BuiltEntry[]> {
  const [entries, reverts] = await Promise.all([
    db.execute<BuiltEntry & { id: string; revertedBy: string | null }>(sql`
      select id, source, rows, reverted_by as "revertedBy" from collection_history
      where user_id = ${userId} and kind in ('add', 'edit', 'trade')
      order by seq`),
    // Only a revert that was itself reverted can flip anything: one nobody reverted stands, as absent.
    db.execute<{ id: string; revertedBy: string | null }>(sql`
      select id, reverted_by as "revertedBy" from collection_history
      where user_id = ${userId} and kind = 'revert' and reverted_by is not null`),
  ]);
  return standingBuiltEntries(entries.rows, reverts.rows);
}

/** How many entries one page of history holds. */
export const HISTORY_PAGE_SIZE = 50;

/** One entry as the history list draws it: its counts, never its rows. */
export type HistoryListEntry = {
  id: string;
  seq: number;
  createdAt: Date;
  kind: "upload_replace" | "upload_add" | "upload_sync" | "add" | "edit" | "revert" | "trade";
  source: string | null;
  raised: number;
  lowered: number;
  /** How many rows it changed; a Replace can touch hundreds. */
  rowCount: number;
  /**
   * Copies it added and copies it took away, summed over its rows. What the list draws
   * (`+12 · −3`): `raised` and `lowered` count ROWS, and a row raised from 1 to 4 is one row and
   * three copies.
   */
  copiesUp: number;
  copiesDown: number;
  /** The entry is one finish or set correction (two marked rows): the list draws it as `Finish changed` or `Set changed`. */
  correction: "finish" | "set" | null;
  /** For a correction: how many copies moved and what they moved from and to. The count line states it, so a correction never reads as zero copies. */
  correctionMove: CorrectionMove | null;
  /**
   * Every row it changed ends at no copies: an edit the list labels as a removal (plan
   * Decision 2 folds removal into `edit`). Computed from the rows so the list needs no detail read.
   */
  removesOnly: boolean;
  /** Set on a revert: the entry it reverted. */
  revertsId: string | null;
  /** Set on a reverted entry: the revert that reverted it. Hides the entry's revert control. */
  revertedBy: string | null;
  /**
   * Whether the entry at the other end of `revertsId` / `revertedBy` is still in the window.
   * The two age out separately: an entry still reads as reverted (or as a revert) once the
   * other has aged out, and the link to it is no longer drawn (brief §F).
   */
  revertsVisible: boolean;
  revertedByVisible: boolean;
  /** The file an upload entry came from (`csv_uploads.filename`); null for any other kind. */
  uploadFilename: string | null;
  /** The first changed row's card name: what an add, edit or removal is titled by. */
  firstName: string | null;
  /**
   * The deck a Shopping purchase came from (source `shopping:<deck id>`), resolved at read time so
   * a renamed deck reads its new name. `name` is null when that deck has since been deleted: the
   * source has no FK, so the id outlives the deck. Null for every entry not sourced from Shopping.
   */
  shoppingDeck: { id: string; name: string | null } | null;
  /** Bought from the all-decks cart (source `shopping:cart:<deck ids>`): no one deck to name. */
  shoppingCart: boolean;
  /** The precon an add came from (source `precon:<file name>`), by its current name; null for any other entry, or a precon since dropped. */
  preconName: string | null;
  /**
   * The deck an import's `I own these cards` add came from (source `deck:<deck id>`), resolved at read
   * time like `shoppingDeck`, so a renamed deck reads its new name and a deleted one reads `name` null.
   * Null for every entry not sourced from a deck import.
   */
  addedFromDeck: { id: string; name: string | null } | null;
  /**
   * The decks a cart purchase was bought for (the ids its source records), resolved at read time: the
   * first `CART_DECKS_NAMED` living decks by name, the living ones past them, and those since deleted.
   * Null for every entry not sourced from the cart.
   */
  cartDecks: CartDecks | null;
  /**
   * The decks the copies an add or an upload brought went to (`HistoryRow.wentTo`, kept at arrival), in the
   * order the rows name them, resolved at read time like `cartDecks`; `soft` when every one is a brew's read
   * rather than a held copy. Null when no row recorded one: an older entry, or a write made with
   * Where-a-copy-goes off.
   */
  wentTo: { decks: CartDecks; soft: boolean } | null;
  /**
   * Move a copy (#2980): for an entry of exactly ONE row, that row's card and the deck ids its `wentTo` named, so the summary
   * line can ask the live read and compare. Absent on every entry of more than one row (their rows carry their own).
   */
  single?: { oracleId: string; wentDeckIds: string[] };
  /**
   * Move a copy (#2980): for an entry of MORE than one row, the distinct cards that kept a held placement (a brew's read has no
   * Change), at most `HISTORY_MULTI_IDS_MAX`, so the page's one live read can count how many still have a choice. `capped` when
   * more were placed than listed: the count is then drawn only once the entry is opened and its rows are read.
   */
  multi?: { oracleIds: string[]; capped: boolean };
};

/** The most placed cards one multi-card entry lists on the page payload (the rest is read when the entry opens). */
export const HISTORY_MULTI_IDS_MAX = 100;

/** An entry as read, with the deck ids its source and its rows name still to be resolved to names. */
type Listed = { entry: HistoryListEntry; wentIds: string[]; wentSoft: boolean; firstOracleId: string | null; placedIds: string[] };

/** The player's own decks among `ids`, as id to name: ONE read, and none for an empty list. */
async function livingDecks(userId: string, ids: string[]): Promise<Map<string, string>> {
  const valid = [...new Set(ids)].filter((id) => UUID_RE.test(id));
  if (valid.length === 0) return new Map();
  const res = await db.execute<{ id: string; name: string }>(sql`
    select d.id::text as id, d.name from decks d
    where d.user_id = ${userId} and d.id::text in (${sql.join(valid.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(res.rows.map((r) => [r.id, r.name]));
}

/**
 * Fills `cartDecks` and `wentTo` on a page of entries with ONE read of the player's own decks. `extraIds` rides
 * the same read (an opened entry's row lines), and the map it read comes back for the caller to reuse.
 */
async function withDeckLines(
  userId: string, listed: Listed[], extraIds: string[] = [],
): Promise<{ entries: HistoryListEntry[]; living: Map<string, string> }> {
  const living = await livingDecks(userId, [
    ...listed.flatMap((l) => [...(cartSourceDecks(l.entry.source) ?? []), ...l.wentIds]),
    ...extraIds,
  ]);
  const entries = listed.map(({ entry, wentIds, wentSoft, firstOracleId, placedIds }) => {
    const cart = cartSourceDecks(entry.source);
    return {
      ...entry,
      ...(cart ? { cartDecks: cartDecksOf(cart, living) } : {}),
      ...(wentIds.length > 0 ? { wentTo: { decks: cartDecksOf(wentIds, living), soft: wentSoft } } : {}),
      // One row: its ids ARE the entry's `went_decks`.
      ...(entry.rowCount === 1 && firstOracleId ? { single: { oracleId: firstOracleId, wentDeckIds: wentIds } } : {}),
      ...(entry.rowCount > 1 && placedIds.length > 0
        ? { multi: { oracleIds: placedIds.slice(0, HISTORY_MULTI_IDS_MAX), capped: placedIds.length > HISTORY_MULTI_IDS_MAX } }
        : {}),
    };
  });
  return { entries, living };
}

/** One token an entry changed, named at read time (`token_rows` carries ids only): its hand-layer count before and after. */
export type HistoryTokenRow = {
  tokenOracleId: string;
  name: string;
  before: number | null;
  after: number | null;
};

export type HistoryEntry = HistoryListEntry & {
  rows: HistoryRow[];
  /** The tokens the entry changed, one line each (a token's total row; its printings' counts are not lines). */
  tokens: HistoryTokenRow[];
  /**
   * A Sync's kept, decided and token figures, from its upload's `preview_payload.syncSummary`
   * (G9: they are not ledger rows). The opened entry leads with them; null for any other kind.
   */
  sync: SyncEntrySummary | null;
  /** The player's living decks named by the rows' `wentTo`, as id to name: what a row's own line draws. */
  rowDecks: Record<string, string>;
};

type ListRow = {
  id: string; seq: string | number; created_at: Date | string; kind: HistoryListEntry["kind"];
  source: string | null; raised: number; lowered: number; row_count: number; removes_only: boolean;
  // bigint: one row's move fits an integer, a sum of rows need not. The driver hands back text.
  copies_up: string | number; copies_down: string | number;
  correction: "finish" | "set" | null;
  moved_row: HistoryRow | null;
  reverts_id: string | null; reverted_by: string | null;
  reverts_visible: boolean; reverted_by_visible: boolean;
  upload_filename: string | null; first_name: string | null;
  shopping_deck_id: string | null; shopping_deck_name: string | null; precon_name: string | null;
  deck_add_id: string | null; deck_add_name: string | null;
  // The deck ids the rows' `wentTo` name, first appearance first, and whether EVERY placed row is a brew's read (one held row makes it false).
  went_decks: string[] | null; went_soft: boolean;
  first_oracle_id: string | null;
  placed_oracle_ids: string[] | null;
  rows?: HistoryRow[];
  token_rows?: HandRow[] | null;
  sync_summary?: unknown;
};

/**
 * The fields both reads share. Every entry it returns is inside the retention window and still
 * holds its rows, so what a player sees is exact whether or not the lazy prune has run yet.
 * Aliased and qualified throughout: the two link checks are correlated subqueries over the same
 * table, the shape that compares a row with itself when written bare (AGENTS.md).
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_RE = new RegExp(`^${UUID}$`);

export const listColumns = sql`
  -- \`created_at\` is a naive UTC timestamp, which the driver hands back as zone-less text that \`new Date\` would read in
  -- the server's own zone. It is written out as ISO text in UTC with a Z (\`to_char\`, so no session zone or DateStyle
  -- changes it), so the day groups are right on a server outside UTC too.
  h.id, h.seq, to_char(h.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at, h.kind, h.source, h.raised, h.lowered,
  -- A finish or set correction is two rows and one line: the row its copies left is not counted.
  (
    case when h.rows is null then null
    else (select count(*) from jsonb_array_elements(h.rows) e where e ->> 'movedOut' is null)::int
      -- A token the entry changed is a row of its own: its total and its printings' counts are one line.
      + (select count(distinct tr ->> 'tokenOracleId') from jsonb_array_elements(h.token_rows) tr)::int end
  ) as row_count,
  h.reverts_id, h.reverted_by,
  (
    jsonb_array_length(h.rows) > 0
    and not exists (
      select 1 from jsonb_array_elements(h.rows) e where jsonb_typeof(e -> 'after') <> 'null'
    )
    and not exists (
      select 1 from jsonb_array_elements(h.token_rows) tr
      where coalesce((tr ->> 'after')::int, 0) > coalesce((tr ->> 'before')::int, 0)
    )
  ) as removes_only,
  -- A correction's two rows are one move of the same copies: the row they left counts nothing, and the row
  -- they landed on counts against the count the old holding held (its \`moved.quantity\`).
  (
    select coalesce(sum(case when e ->> 'movedOut' is not null then 0 else greatest(
      coalesce((e -> 'after' ->> 'quantity')::int, 0)
        - coalesce((e -> 'before' ->> 'quantity')::int, (e -> 'moved' ->> 'quantity')::int, 0), 0
    ) end), 0)::bigint
    from jsonb_array_elements(h.rows) e
  ) + (
    -- A token's total rows only (a printing's count, and the unnamed foil count, are parts of it): the hand layer's before and after, null as 0.
    select coalesce(sum(greatest(coalesce((tr ->> 'after')::int, 0) - coalesce((tr ->> 'before')::int, 0), 0)), 0)::bigint
    from jsonb_array_elements(h.token_rows) tr where tr ->> 'tokenPrintingId' is null and tr ->> 'finish' is null
  ) as copies_up,
  (
    select coalesce(sum(case when e ->> 'movedOut' is not null then 0 else greatest(
      coalesce((e -> 'before' ->> 'quantity')::int, (e -> 'moved' ->> 'quantity')::int, 0)
        - coalesce((e -> 'after' ->> 'quantity')::int, 0), 0
    ) end), 0)::bigint
    from jsonb_array_elements(h.rows) e
  ) + (
    select coalesce(sum(greatest(coalesce((tr ->> 'before')::int, 0) - coalesce((tr ->> 'after')::int, 0), 0)), 0)::bigint
    from jsonb_array_elements(h.token_rows) tr where tr ->> 'tokenPrintingId' is null and tr ->> 'finish' is null
  ) as copies_down,
  -- Set when the entry is exactly one finish or set correction (its two marked rows and nothing else).
  (
    select case
      when jsonb_array_length(h.rows) = 2
        and count(*) filter (where e ->> 'movedOut' is not null) = 1
        and count(*) filter (where e -> 'moved' is not null) = 1
        -- A pure correction moves every copy: a count change in the same save is an add or a removal, not a correction.
        and bool_and(e -> 'moved' is null or (e -> 'moved' ->> 'quantity')::int = coalesce((e -> 'after' ->> 'quantity')::int, 0))
      then case when bool_or(
        e -> 'moved' -> 'from' ->> 'setCode' = e ->> 'setCode'
        and e -> 'moved' -> 'from' ->> 'collectorNumber' = e ->> 'collectorNumber'
      ) then 'finish' else 'set' end
    end
    from jsonb_array_elements(h.rows) e
  ) as correction,
  (select e from jsonb_array_elements(h.rows) e where e -> 'moved' is not null limit 1) as moved_row,
  exists (
    select 1 from collection_history t
    where t.id = h.reverts_id and t.rows is not null
      and t.created_at >= now() - make_interval(days => ${HISTORY_RETENTION_DAYS})
  ) as reverts_visible,
  exists (
    select 1 from collection_history t
    where t.id = h.reverted_by and t.rows is not null
      and t.created_at >= now() - make_interval(days => ${HISTORY_RETENTION_DAYS})
  ) as reverted_by_visible,
  -- The upload's filename, for titling an upload entry: the entry's source is csv_uploads:<id>.
  -- Scoped to the entry's own user, so a source naming another account's upload can never leak a name.
  (
    select u.filename from csv_uploads u
    where u.user_id = h.user_id
      -- The source is csv_uploads:<uuid>. Parsed to a uuid so the primary key serves the lookup; the guard
      -- keeps the cast off any source that is not that shape.
      and u.id = case when h.source ~ '^csv_uploads:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      then substr(h.source, 13)::uuid end
  ) as upload_filename,
  -- The deck a Shopping purchase came from: the source is shopping:<deck uuid>, written by markBought.
  -- The name is read now, never copied into the entry, so a rename shows; a deleted deck reads null.
  -- Scoped to the entry's own user like the upload above, and guarded the same way.
  case when h.source ~ '^shopping:${sql.raw(UUID)}$' then substr(h.source, 10) end as shopping_deck_id,
  (
    select d.name from decks d
    where d.user_id = h.user_id
      and d.id = case when h.source ~ '^shopping:${sql.raw(UUID)}$' then substr(h.source, 10)::uuid end
  ) as shopping_deck_name,
  -- The precon an add came from: the source is precon:<file name>, written by the precon add. Read now, so
  -- a re-ingested precon reads its current name; a precon since dropped from the feed reads null.
  (
    select p.name from precons p
    where h.source like 'precon:%' and p.file_name = substr(h.source, 8)
  ) as precon_name,
  -- The deck an import's own-these-cards add came from: the source is deck:<deck uuid>, written by
  -- importDeck. Read now like the Shopping deck, scoped to the entry's own user and guarded the same way.
  case when h.source ~ '^deck:${sql.raw(UUID)}$' then substr(h.source, 6) end as deck_add_id,
  (
    select d.name from decks d
    where d.user_id = h.user_id
      and d.id = case when h.source ~ '^deck:${sql.raw(UUID)}$' then substr(h.source, 6)::uuid end
  ) as deck_add_name,
  -- The decks the rows' \`wentTo\` name (add and upload entries), distinct, in order of first appearance. A row
  -- with no \`wentTo\` yields nothing from the lateral set-returning call, so most entries cost one empty scan.
  (
    select coalesce(jsonb_agg(w.deck_id order by w.ord), '[]'::jsonb)
    from (
      select d.v ->> 'deckId' as deck_id, min(r.o * 100000 + d.o) as ord
      from jsonb_array_elements(h.rows) with ordinality as r(v, o),
           jsonb_array_elements(r.v -> 'wentTo' -> 'decks') with ordinality as d(v, o)
      group by 1
    ) w
  ) as went_decks,
  -- Soft only when EVERY row that kept a placement is a brew's read: one held row makes the line "Went to".
  (
    select coalesce(bool_and(coalesce(r.v -> 'wentTo' ->> 'soft', '') = 'true'), false)
    from jsonb_array_elements(h.rows) as r(v) where r.v -> 'wentTo' is not null
  ) as went_soft,
  -- A token-only entry has no card rows: its title is the first token's name, read from the token table by its own key.
  coalesce(
    h.rows -> 0 ->> 'name',
    (select tk.name from tokens tk where tk.oracle_id = (h.token_rows -> 0 ->> 'tokenOracleId')::uuid)
  ) as first_name,
  h.rows -> 0 ->> 'oracleId' as first_oracle_id,
  -- Move a copy: the distinct cards of a multi-row entry that kept a HELD placement, one more than the cap so the list can say it was cut.
  case when jsonb_array_length(h.rows) > 1 then (
    select coalesce(jsonb_agg(p.oid), '[]'::jsonb) from (
      select distinct r.v ->> 'oracleId' as oid
      from jsonb_array_elements(h.rows) as r(v)
      where r.v -> 'wentTo' is not null and coalesce(r.v -> 'wentTo' ->> 'soft', '') <> 'true'
      order by 1 limit ${sql.raw(String(HISTORY_MULTI_IDS_MAX + 1))}
    ) p
  ) end as placed_oracle_ids
`;

/**
 * A Sync's summary, stored on its own upload (G9: kept and decided are not ledger rows), for the
 * opened entry alone. Scoped to the entry's user and guarded like `upload_filename`; null for any
 * other kind, so a Replace's upload is never read for it.
 */
export const syncSummaryColumn = sql`
  case when h.kind = 'upload_sync' then (
    select u.preview_payload -> 'syncSummary' from csv_uploads u
    where u.user_id = h.user_id
      and u.id = case when h.source ~ '^csv_uploads:${sql.raw(UUID)}$' then substr(h.source, 13)::uuid end
  ) end as sync_summary
`;

const inWindow = (userId: string) => sql`
  h.user_id = ${userId} and h.rows is not null
  and h.created_at >= now() - make_interval(days => ${HISTORY_RETENTION_DAYS})
`;

function listedOf(r: ListRow): Listed {
  return { entry: toListEntry(r), wentIds: r.went_decks ?? [], wentSoft: r.went_soft === true, firstOracleId: r.first_oracle_id, placedIds: (r.placed_oracle_ids ?? []).filter((x) => UUID_RE.test(x)) };
}

function toListEntry(r: ListRow): HistoryListEntry {
  return {
    id: r.id, seq: Number(r.seq), createdAt: new Date(r.created_at), kind: r.kind, source: r.source,
    raised: r.raised, lowered: r.lowered, rowCount: r.row_count, removesOnly: r.removes_only,
    copiesUp: Number(r.copies_up), copiesDown: Number(r.copies_down), correction: r.correction,
    correctionMove: r.correction && r.moved_row ? correctionMoveOf(r.moved_row) : null,
    revertsId: r.reverts_id, revertedBy: r.reverted_by,
    revertsVisible: r.reverts_visible, revertedByVisible: r.reverted_by_visible,
    uploadFilename: r.upload_filename, firstName: r.first_name,
    shoppingDeck: r.shopping_deck_id ? { id: r.shopping_deck_id, name: r.shopping_deck_name } : null,
    shoppingCart: cartSourceDecks(r.source) !== null,
    preconName: r.precon_name,
    addedFromDeck: r.deck_add_id ? { id: r.deck_add_id, name: r.deck_add_name } : null,
    cartDecks: null,
    wentTo: null,
  };
}

/**
 * One page of `userId`'s history, newest first. `before` is the `seq` the previous page ended
 * on; `nextBefore` is null on the last page. Paged by `seq`, the ledger's own order, so an
 * entry written while the player pages never shifts a page they have not read yet.
 */
export async function listHistory(
  userId: string,
  opts: { before?: number } = {},
): Promise<{ entries: HistoryListEntry[]; nextBefore: number | null }> {
  const before = opts.before ?? null;
  const rows = await db.execute<ListRow>(sql`
    select ${listColumns}
    from collection_history h
    where ${inWindow(userId)}
      and (${before}::bigint is null or h.seq < ${before}::bigint)
    order by h.seq desc
    limit ${HISTORY_PAGE_SIZE + 1}
  `);
  const { entries: page } = await withDeckLines(userId, rows.rows.slice(0, HISTORY_PAGE_SIZE).map(listedOf));
  const more = rows.rows.length > HISTORY_PAGE_SIZE;
  return { entries: page, nextBefore: more ? page[page.length - 1].seq : null };
}

/** One entry with every row it changed, or null when it is not the player's or has aged out. */
export async function getHistoryEntry(userId: string, id: string): Promise<HistoryEntry | null> {
  const rows = await db.execute<ListRow>(sql`
    select ${listColumns}, h.rows, h.token_rows, ${syncSummaryColumn}
    from collection_history h
    where ${inWindow(userId)} and h.id = ${id}
  `);
  const r = rows.rows[0];
  if (!r) return null;
  const rowIds = (r.rows ?? []).flatMap((x) => x.wentTo?.decks.map((d) => d.deckId) ?? []);
  const { entries: [entry], living } = await withDeckLines(userId, [listedOf(r)], rowIds);
  return {
    ...entry,
    rows: r.rows ?? [],
    tokens: await readTokenRows(r.token_rows ?? []),
    sync: r.kind === "upload_sync" ? readSyncSummary(r.sync_summary) : null,
    rowDecks: Object.fromEntries(rowIds.filter((id) => living.has(id)).map((id) => [id, living.get(id)!])),
  };
}

/**
 * Names for the tokens an entry changed, one row per token (its total row; a printing's row is part of the same
 * line). The ids come from the player's own entry, and the read is keyed by id alone: catalog facts only.
 */
async function readTokenRows(rows: readonly HandRow[]): Promise<HistoryTokenRow[]> {
  if (rows.length === 0) return [];
  // The total row carries the figures; a token whose only row is a printing's reads as a change of details (null, null).
  const lines = new Map<string, { before: number | null; after: number | null }>();
  for (const t of rows) {
    if (t.tokenPrintingId === null && t.finish === undefined) lines.set(t.tokenOracleId, { before: t.before, after: t.after });
    else if (!lines.has(t.tokenOracleId)) lines.set(t.tokenOracleId, { before: null, after: null });
  }
  const { rows: named } = await db.execute<{ id: string; name: string }>(sql`
    select tk.oracle_id as id, tk.name from tokens tk
    where tk.oracle_id = any(${sql.param([...lines.keys()])}::uuid[])`);
  const byId = new Map(named.map((n) => [n.id, n.name]));
  return [...lines].flatMap(([id, v]) => {
    const name = byId.get(id);
    return name === undefined ? [] : [{ tokenOracleId: id, name, ...v }];
  });
}

/**
 * Whether a revert would do something other than the exact inverse of what its entry did,
 * because the collection has moved since (brief §F: the confirmation says so). Compared per row
 * as copies moved: the entry's change against the revert's, which should be its negation.
 */
export function revertDiffers(
  entryRows: Pick<HistoryRow, "oracleId" | "setCode" | "collectorNumber" | "finish" | "before" | "after">[],
  planRows: Pick<HistoryRow, "oracleId" | "setCode" | "collectorNumber" | "finish" | "before" | "after">[],
): boolean {
  const moved = (r: { before: { quantity: number } | null; after: { quantity: number } | null }) =>
    (r.after?.quantity ?? 0) - (r.before?.quantity ?? 0);
  const plan = new Map(planRows.map((r) => [keyOf(r), moved(r)]));
  return entryRows.some((r) => (plan.get(keyOf(r)) ?? 0) !== -moved(r));
}

const keyOf = (r: { oracleId: string; setCode: string; collectorNumber: string; finish: string }) =>
  collectionItemKey(r as CollectionItemIdentity);

/** Holdings (`collection_items` rows) and copies now: the base the upload previews count against. */
export async function collectionTotals(userId: string): Promise<{ holdings: number; copies: number }> {
  const res = await db.execute<{ holdings: number; copies: number }>(sql`
    select count(*)::int as holdings, coalesce(sum(quantity), 0)::int as copies
    from collection_items where user_id = ${userId}`);
  return res.rows[0] ?? { holdings: 0, copies: 0 };
}

/** When the newest confirmed upload was confirmed: the date the Replace warning quotes. */
export async function lastUploadConfirmedAt(userId: string): Promise<Date | null> {
  const res = await db.execute<{ at: Date | string | null }>(sql`
    select max(confirmed_at) as at from csv_uploads where user_id = ${userId} and confirmed_at is not null`);
  const at = res.rows[0]?.at;
  return at ? new Date(at) : null;
}

/** Whether any of the player's changes are past the window. The retention sweep clears an entry's rows and keeps the entry, so it still counts. */
export async function collectionHistoryAgedOut(userId: string): Promise<boolean> {
  const r = await db.execute<{ yes: boolean }>(sql`
    select exists (
      select 1 from collection_history h
      where h.user_id = ${userId} and h.created_at < now() - make_interval(days => ${HISTORY_RETENTION_DAYS})
    ) as yes
  `);
  return r.rows[0]?.yes === true;
}

/**
 * Whether the player has any history inside the window: the History tab's gate on an empty
 * collection (an entry exists once anything was ever changed, even a removal back to nothing).
 */
export async function collectionHasHistory(userId: string): Promise<boolean> {
  const r = await db.execute<{ yes: boolean }>(sql`
    select exists (select 1 from collection_history h where ${inWindow(userId)}) as yes
  `);
  return r.rows[0]?.yes === true;
}
