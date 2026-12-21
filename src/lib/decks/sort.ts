// The deck orders. The refresh handoff drew only the default (`Sort · last
// played`); Name, Newest and Custom were the engineering call, and Bracket is
// `design_handoff_the99_deck_sort_bracket` (R2): one menu row, two directions,
// Highest first (`bracket`) by default and Lowest first (`bracketAsc`).

import { refreshCopy } from "../copy/refresh";

export type DeckSort = "lastPlayed" | "name" | "newest" | "bracket" | "bracketAsc" | "custom";

export const DEFAULT_DECK_SORT: DeckSort = "lastPlayed";

/**
 * The word the `Sort · …` trigger prints, and the menu row beside it.
 *
 * Sentence case, not the lowercase this shipped with: these are the only menu
 * options in the app that were not capitalised, and the row they sit in reads as
 * a list of choices rather than a sentence. Ruled by Hugh 2026-09-13. The trigger
 * takes the same string, so it now reads `Sort · Last played`.
 */
export const DECK_SORT_LABELS: Record<DeckSort, string> = {
  lastPlayed: refreshCopy.decks.sortLastPlayed,
  name: refreshCopy.decks.sortName,
  newest: refreshCopy.decks.sortNewest,
  bracket: `${refreshCopy.decks.sortBracket} · ${refreshCopy.decks.sortBracketDirection.desc}`,
  bracketAsc: `${refreshCopy.decks.sortBracket} · ${refreshCopy.decks.sortBracketDirection.asc}`,
  custom: refreshCopy.decks.sortCustom,
};

/**
 * The menu's rows. Bracket's two directions share one row (B2): the row reads `Bracket`, the chosen
 * direction rides beside its check, and pressing the chosen row flips it, as Collection's Sort does.
 */
export type DeckSortRow = Exclude<DeckSort, "bracketAsc">;

/** The row a sort is drawn on. */
export function deckSortRow(sort: DeckSort): DeckSortRow {
  return sort === "bracketAsc" ? "bracket" : sort;
}

/** The direction words beside the chosen row, for the one order that has a direction. */
export function deckSortHint(sort: DeckSort): string | undefined {
  if (sort === "bracket") return refreshCopy.decks.sortBracketDirection.desc;
  if (sort === "bracketAsc") return refreshCopy.decks.sortBracketDirection.asc;
  return undefined;
}

/** What pressing the chosen row again does: Bracket flips; every other row has nowhere to go. */
export function reverseDeckSort(sort: DeckSort): DeckSort | null {
  if (sort === "bracket") return "bracketAsc";
  if (sort === "bracketAsc") return "bracket";
  return null;
}

/** The localStorage key `useStoredView` keeps the chosen order under. */
export const DECK_SORT_KEY = "the99:decks:sort";

/** A stored value that is no longer one of the orders is absence, not a crash. */
export function isDeckSort(value: string): value is DeckSort {
  return Object.hasOwn(DECK_SORT_LABELS, value);
}

/** The Sort menu's rows, in order. Default first. */
export const DECK_SORT_ORDER: readonly DeckSortRow[] = ["lastPlayed", "name", "newest", "bracket", "custom"];

/**
 * Both absences are accepted because this parameter arrives by two routes: the
 * Decks page reads it off `searchParams` and gets `undefined`, while the filter
 * control reads it off `URLSearchParams.get`, which returns `null`. Every other
 * URL-param parser here takes `string | null` for the second reason.
 *
 * Own-property lookup rather than a bare `in`: a raw of `"__proto__"` or
 * `"toString"` reaches the Object prototype and would otherwise be accepted as
 * a sort key.
 */
export function parseDeckSort(raw: string | null | undefined): DeckSort {
  return deckSortFromParams(raw) ?? DEFAULT_DECK_SORT;
}

/**
 * The URL's order, or `null` when it names none.
 *
 * `parseDeckSort` collapses "the URL said nothing" into "the default", which is
 * the right answer for a caller that needs an order — and the wrong one for the
 * view, which has a third source between those two. The stored preference sits
 * UNDER the URL and OVER the default, exactly as `/collection`'s view choice
 * does, and only an absence tells them apart.
 */
export function deckSortFromParams(raw: string | null | undefined): DeckSort | null {
  // Own-property lookup rather than a bare `in`: a raw of `"__proto__"` or
  // `"toString"` reaches the Object prototype and would otherwise be accepted.
  return raw != null && Object.hasOwn(DECK_SORT_LABELS, raw) ? (raw as DeckSort) : null;
}

/** The default serialises as an absence, so the clean URL is the clean state. */
export function serializeDeckSort(sort: DeckSort): string | undefined {
  return sort === DEFAULT_DECK_SORT ? undefined : sort;
}

/** The subset of `DeckListItem` an order reads. Field names are its field names. */
export type SortableDeck = {
  id: string;
  name: string;
  createdAt: Date;
  lastPlayedAt: Date | null;
  /** The Custom order's place; null or absent is unarranged. */
  sortPosition?: number | null;
  /** The tile chip's bracket (`TileBracket`); null or absent is a deck with no chip. */
  bracket?: { permits: readonly number[]; answered: number | null } | null;
};

/**
 * The client-side twin of `listDecksWithStats`'s ORDER BY, so re-sorting in the
 * browser needs no request and lands on the same sequence a fresh load would.
 * The clauses mirror `listDecksWithStats`'s `order` in `read.ts` exactly,
 * tiebreaks included. The two Bracket orders are the exception: they read the
 * tile chip, which has no SQL twin, so they exist only here (`/decks` always
 * loads in the default order and sorts on the client):
 *
 *   - `lower(name)` rather than the bare name, because the ordering a player
 *     sees must not turn on collation.
 *   - The id is the tiebreak, not decoration: deck names are not unique.
 *   - `newest` breaks on id alone, and `lastPlayed` breaks on name then id,
 *     because that is what the SQL does.
 *   - Never played sorts last, which is what `nulls last` buys over there.
 *
 * Every string comparison is by code point, never `localeCompare`, which reads
 * the runtime's own locale: two players on the same list would otherwise see
 * two orders for the same names, and neither would be the one the server sent.
 * The whole point of this function is to land on the sequence a fresh load
 * would, so it cannot be the one comparison in the pair that varies.
 */
const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A deck's place in the Bracket orders: `[bracket, open]`, or null for a deck with no chip. An answered
 * range sits at its answer; an open range at its low end, `open` 1 so it follows that bracket's own decks.
 */
function bracketKey(d: SortableDeck): [number, number] | null {
  const b = d.bracket;
  if (!b || b.permits.length === 0) return null;
  if (b.answered != null) return [b.answered, 0];
  return [b.permits[0]!, b.permits.length > 1 ? 1 : 0];
}

export function sortDecks<T extends SortableDeck>(decks: T[], sort: DeckSort): T[] {
  const byName = (a: T, b: T) =>
    byCodePoint(a.name.toLowerCase(), b.name.toLowerCase()) || byCodePoint(a.id, b.id);

  const byNewest = (a: T, b: T) =>
    b.createdAt.getTime() - a.createdAt.getTime() || byCodePoint(a.id, b.id);

  const byLastPlayed = (a: T, b: T) => {
    const at = a.lastPlayedAt?.getTime();
    const bt = b.lastPlayedAt?.getTime();
    if (at == null || bt == null) {
      if (at === bt) return byName(a, b);
      return at == null ? 1 : -1;
    }
    return bt - at || byName(a, b);
  };

  const compare =
    sort === "bracket" || sort === "bracketAsc"
      ? (a: T, b: T) => {
          const ka = bracketKey(a);
          const kb = bracketKey(b);
          // No chip sorts last in both directions (B4).
          if (ka === null || kb === null) return ka === kb ? byLastPlayed(a, b) : ka === null ? 1 : -1;
          // Lowest first: by bracket, an open range after the decks that are its low bracket outright.
          // Highest first is the exact reverse of the groups (B3), never of the order inside one (B5).
          const groups = ka[0] - kb[0] || ka[1] - kb[1];
          return (sort === "bracket" ? -groups : groups) || byLastPlayed(a, b);
        }
      : sort === "name"
      ? byName
      : sort === "newest"
        ? byNewest
        : sort === "custom"
          ? // `sort_position` asc, unarranged (null) first, then newest, then id.
            (a: T, b: T) => {
              const ap = a.sortPosition ?? null;
              const bp = b.sortPosition ?? null;
              if (ap === null || bp === null) {
                if (ap === bp) return byNewest(a, b);
                return ap === null ? -1 : 1;
              }
              return ap - bp || byNewest(a, b);
            }
        : byLastPlayed;

  return [...decks].sort(compare);
}

/**
 * The sort Arrange seeds from. Arrange edits the Custom order, so once any deck has a saved place
 * it seeds from Custom whatever sort is showing (opening it under Name must never overwrite the
 * saved order); with none, it seeds from the sort on screen.
 */
export function arrangeSeedSort(decks: { sortPosition?: number | null }[], onScreen: DeckSort): DeckSort {
  return decks.some((d) => d.sortPosition != null) ? "custom" : onScreen;
}
