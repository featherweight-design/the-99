import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { refreshCopy } from "../copy/refresh";
import {
  DECK_SORT_LABELS,
  DECK_SORT_ORDER,
  arrangeSeedSort,
  deckSortFromParams,
  isDeckSort,
  DEFAULT_DECK_SORT,
  parseDeckSort,
  serializeDeckSort,
  deckSortHint,
  deckSortRow,
  reverseDeckSort,
  sortDecks,
  type SortableDeck,
} from "./sort";

describe("deck sort", () => {
  it("defaults to last played on either absence", () => {
    // `undefined` is what a server component's searchParams gives for a missing
    // key; `null` is what URLSearchParams.get gives. Both mean "not in the URL".
    expect(DEFAULT_DECK_SORT).toBe("lastPlayed");
    expect(parseDeckSort(undefined)).toBe("lastPlayed");
    expect(parseDeckSort(null)).toBe("lastPlayed");
  });

  it("reads the two non-default orders off the URL", () => {
    expect(parseDeckSort("name")).toBe("name");
    expect(parseDeckSort("newest")).toBe("newest");
  });

  it("falls back to the default rather than throwing on junk", () => {
    expect(parseDeckSort("")).toBe("lastPlayed");
    expect(parseDeckSort("popularity")).toBe("lastPlayed");
    expect(parseDeckSort("__proto__")).toBe("lastPlayed");
    expect(parseDeckSort("toString")).toBe("lastPlayed");
  });

  it("serialises the default as an absence, so the clean URL is the clean state", () => {
    expect(serializeDeckSort("lastPlayed")).toBeUndefined();
    expect(serializeDeckSort("name")).toBe("name");
    expect(serializeDeckSort("newest")).toBe("newest");
  });

  it("labels every order in the register the trigger prints", () => {
    // Sentence case: these were the only menu options in the app not
    // capitalised. The trigger takes the same string, so it reads
    // `Sort · Last played`.
    expect(DECK_SORT_LABELS).toEqual({
      lastPlayed: refreshCopy.decks.sortLastPlayed,
      name: "Name",
      newest: "Newest",
      bracket: "Bracket · Highest first",
      bracketAsc: "Bracket · Lowest first",
      custom: "Custom",
    });
  });

  it("tells an absent order apart from the default", () => {
    // `parseDeckSort` collapses the two, which is right for a caller that needs
    // an order and wrong for the view: the stored preference sits between them,
    // and only an absence reaches it.
    expect(deckSortFromParams(null)).toBeNull();
    expect(deckSortFromParams(undefined)).toBeNull();
    expect(deckSortFromParams("")).toBeNull();
    expect(deckSortFromParams("popularity")).toBeNull();
    expect(deckSortFromParams("__proto__")).toBeNull();
    expect(deckSortFromParams("lastPlayed")).toBe("lastPlayed");
    expect(deckSortFromParams("name")).toBe("name");
  });

  it("guards the stored value the same way", () => {
    expect(isDeckSort("name")).toBe(true);
    expect(isDeckSort("popularity")).toBe(false);
    expect(isDeckSort("toString")).toBe(false);
  });

  it("reads both Bracket directions off the URL and the store", () => {
    expect(parseDeckSort("bracket")).toBe("bracket");
    expect(parseDeckSort("bracketAsc")).toBe("bracketAsc");
    expect(isDeckSort("bracket")).toBe(true);
    expect(isDeckSort("bracketAsc")).toBe(true);
    expect(serializeDeckSort("bracket")).toBe("bracket");
    expect(serializeDeckSort("bracketAsc")).toBe("bracketAsc");
  });

  it("draws both Bracket directions on one row, the direction beside it, and flips between them", () => {
    expect(deckSortRow("bracket")).toBe("bracket");
    expect(deckSortRow("bracketAsc")).toBe("bracket");
    expect(deckSortRow("name")).toBe("name");
    expect(deckSortHint("bracket")).toBe(refreshCopy.decks.sortBracketDirection.desc);
    expect(deckSortHint("bracketAsc")).toBe(refreshCopy.decks.sortBracketDirection.asc);
    expect(deckSortHint("newest")).toBeUndefined();
    expect(reverseDeckSort("bracket")).toBe("bracketAsc");
    expect(reverseDeckSort("bracketAsc")).toBe("bracket");
    expect(reverseDeckSort("custom")).toBeNull();
    expect(DECK_SORT_LABELS.bracket).toBe("Bracket · Highest first");
    expect(DECK_SORT_LABELS.bracketAsc).toBe("Bracket · Lowest first");
  });

  it("renders the sheet's chips default-first", () => {
    expect(DECK_SORT_ORDER).toEqual(["lastPlayed", "name", "newest", "bracket", "custom"]);
    expect(DECK_SORT_ORDER[0]).toBe(DEFAULT_DECK_SORT);
  });
});

describe("sortDecks", () => {
  function deck(over: Partial<SortableDeck> = {}): SortableDeck {
    return {
      id: "d1",
      name: "Atraxa",
      createdAt: new Date("2026-01-01T00:00:00Z"),
      lastPlayedAt: new Date("2026-09-01T00:00:00Z"),
      ...over,
    };
  }

  it("puts a deck that has never been played last, not first", () => {
    // The SQL says `nulls last` for the same reason: Postgres sorts nulls first
    // under DESC, and a never-played deck at the top of "last played" is wrong
    // in both places or neither.
    const decks = [
      deck({ id: "never", name: "Never", lastPlayedAt: null }),
      deck({ id: "old", name: "Old", lastPlayedAt: new Date("2026-08-01T00:00:00Z") }),
      deck({ id: "new", name: "New", lastPlayedAt: new Date("2026-09-05T00:00:00Z") }),
    ];
    expect(sortDecks(decks, "lastPlayed").map((d) => d.id)).toEqual(["new", "old", "never"]);
  });

  it("breaks an equal name on the id, because deck names are not unique", () => {
    const decks = [
      deck({ id: "b", name: "Krenko" }),
      deck({ id: "a", name: "krenko" }),
    ];
    expect(sortDecks(decks, "name").map((d) => d.id)).toEqual(["a", "b"]);
  });

  it("orders newest by creation, most recent first", () => {
    const decks = [
      deck({ id: "old", createdAt: new Date("2025-06-01T00:00:00Z") }),
      deck({ id: "new", createdAt: new Date("2026-06-01T00:00:00Z") }),
    ];
    expect(sortDecks(decks, "newest").map((d) => d.id)).toEqual(["new", "old"]);
  });

  it("orders by code point, not by the runtime's locale", () => {
    // `localeCompare` under en-US sorts the apostrophe as though it were not
    // there, putting "Ur-Dragon" ahead of "Ur'zad"; by code point the
    // apostrophe (U+0027) precedes the hyphen (U+002D). The value of this
    // function is landing on the server's sequence for every reader, so the
    // locale must not reach it at all.
    const decks = [
      deck({ id: "b", name: "Ur-Dragon" }),
      deck({ id: "a", name: "Ur'zad" }),
    ];
    expect(sortDecks(decks, "name").map((d) => d.id)).toEqual(["a", "b"]);
  });

  it("returns a new array rather than sorting the caller's", () => {
    const decks = [deck({ id: "b", name: "B" }), deck({ id: "a", name: "A" })];
    const sorted = sortDecks(decks, "name");
    expect(sorted).not.toBe(decks);
    expect(decks.map((d) => d.id)).toEqual(["b", "a"]);
  });

  describe("custom", () => {
    it("puts unarranged decks first (newest first), then numbered ones by position", () => {
      const decks = [
        deck({ id: "p2", sortPosition: 2 }),
        deck({ id: "old", createdAt: new Date("2026-01-01T00:00:00Z"), sortPosition: null }),
        deck({ id: "p0", sortPosition: 0 }),
        deck({ id: "new", createdAt: new Date("2026-05-01T00:00:00Z") }),
      ];
      expect(sortDecks(decks, "custom").map((d) => d.id)).toEqual(["new", "old", "p0", "p2"]);
    });

    it("breaks a position tie on newest, then on id by code point", () => {
      const same = new Date("2026-02-01T00:00:00Z");
      const decks = [
        deck({ id: "b", createdAt: same, sortPosition: 1 }),
        deck({ id: "a", createdAt: same, sortPosition: 1 }),
        deck({ id: "z", createdAt: new Date("2026-03-01T00:00:00Z"), sortPosition: 1 }),
      ];
      expect(sortDecks(decks, "custom").map((d) => d.id)).toEqual(["z", "a", "b"]);
    });
  });
});

describe("sortDecks by bracket", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n));
  const d = (id: string, bracket: SortableDeck["bracket"], lastPlayedAt: Date | null = null): SortableDeck => ({
    id, name: id, createdAt: day(1), lastPlayedAt, bracket,
  });
  const decks = [
    d("none-played", null, day(17)),
    d("b3-old", { permits: [3], answered: null }, day(2)),
    d("b5", { permits: [5], answered: null }),
    d("open45", { permits: [4, 5], answered: null }),
    d("said4", { permits: [4, 5], answered: 4 }),
    d("b3-new", { permits: [3], answered: null }, day(10)),
    d("said1", { permits: [1, 2], answered: 1 }),
    d("open12", { permits: [1, 2], answered: null }),
    d("said2", { permits: [1, 2], answered: 2 }),
    d("b2", { permits: [2], answered: null }, day(3)),
    d("none", undefined),
  ];

  it("Lowest first: by bracket, an open range after its low bracket's own decks, no chip last", () => {
    expect(sortDecks(decks, "bracketAsc").map((x) => x.id)).toEqual([
      "said1", "open12", "b2", "said2", "b3-new", "b3-old", "said4", "open45", "b5", "none-played", "none",
    ]);
  });

  it("Highest first: the groups reversed, the order inside a bracket and the no-chip tail kept", () => {
    expect(sortDecks(decks, "bracket").map((x) => x.id)).toEqual([
      "b5", "open45", "said4", "b3-new", "b3-old", "b2", "said2", "open12", "said1", "none-played", "none",
    ]);
  });
});

describe("arrangeSeedSort", () => {
  it("seeds from the saved Custom order under any sort, so Arrange never overwrites it", () => {
    const decks = [{ sortPosition: null }, { sortPosition: 2 }];
    for (const sort of ["name", "newest", "lastPlayed", "custom"] as const) {
      expect(arrangeSeedSort(decks, sort)).toBe("custom");
    }
  });
  it("seeds from the screen when no deck has a place", () => {
    expect(arrangeSeedSort([{ sortPosition: null }, {}], "name")).toBe("name");
  });
});

describe("listDecksWithStats carries sortPosition to the client", () => {
  // The mapper needs a database to run; pin the two places that dropped the field once: the
  // select and the returned item. Without the second, Custom sorted newest-first on the client.
  const src = readFileSync(join(process.cwd(), "src/lib/decks/read.ts"), "utf8");
  it("selects it and copies it onto the DeckListItem", () => {
    expect(src).toContain("sortPosition: decks.sortPosition,");
    expect(src).toMatch(/createdAt: row\.createdAt,\s+sortPosition: row\.sortPosition,/);
  });
});
