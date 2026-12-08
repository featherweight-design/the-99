import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  STATUS_ORDER,
  activeFilterCount,
  filterDecks,
  filtersFromParams,
  filtersToParams,
  type FilterableDeck,
} from "./filter";
import { DEFAULT_DECK_SORT } from "./sort";
import { TO_BUY_STATUS } from "./status";

const NOW = new Date("2026-09-07T12:00:00Z");

// Mid-month on both sides, so the calendar-month test states what it means in
// every timezone rather than turning on the machine's UTC offset.
const THIS_MONTH = new Date("2026-09-03T12:00:00Z");
const LAST_MONTH = new Date("2026-08-20T12:00:00Z");

function deck(over: Partial<FilterableDeck> & { id?: string } = {}) {
  return {
    id: "d1",
    name: "Atraxa, Praetors' Voice",
    commanderName: "Atraxa, Praetors' Voice",
    commanderColorIdentity: ["W", "U", "B", "G"],
    partnerName: null,
    partnerColorIdentity: null,
    statusPill: "Complete" as const,
    // A committed deck with a clean draft: the control every deck-state case
    // below is read against.
    lastCommittedAt: new Date("2026-09-01T00:00:00Z"),
    pendingChanges: 0,
    lastPlayedAt: THIS_MONTH,
    ...over,
  };
}

describe("filterDecks", () => {
  it("returns everything when nothing is set", () => {
    const decks = [deck(), deck({ id: "d2", statusPill: "Draft" })];
    expect(filterDecks(decks, EMPTY_FILTERS, NOW)).toHaveLength(2);
  });

  it("ORs within status", () => {
    const decks = [
      deck({ id: "a", statusPill: "Draft" }),
      deck({ id: "b", statusPill: "Over" }),
      deck({ id: "c", statusPill: "Complete" }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, statuses: ["Draft", "Over"] }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["a", "b"]);
  });

  it("ANDs across headings", () => {
    const decks = [
      deck({ id: "a", statusPill: "Draft", commanderColorIdentity: ["R"] }),
      deck({ id: "b", statusPill: "Draft", commanderColorIdentity: ["G"] }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, statuses: ["Draft"], colours: ["R"] }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["a"]);
  });

  it("matches colour identity by containment, not equality", () => {
    const decks = [
      deck({ id: "mono", commanderColorIdentity: ["R"] }),
      deck({ id: "mardu", commanderColorIdentity: ["W", "B", "R"] }),
      deck({ id: "simic", commanderColorIdentity: ["G", "U"] }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, colours: ["R"] }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["mono", "mardu"]);
  });

  it("requires every ticked colour", () => {
    const decks = [
      deck({ id: "mono", commanderColorIdentity: ["R"] }),
      deck({ id: "mardu", commanderColorIdentity: ["W", "B", "R"] }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, colours: ["R", "W"] }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["mardu"]);
  });

  it("reads This month as the calendar month, not thirty days", () => {
    const decks = [
      deck({ id: "sept", lastPlayedAt: THIS_MONTH }),
      deck({ id: "aug", lastPlayedAt: LAST_MONTH }),
      deck({ id: "never", lastPlayedAt: null }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, played: "thisMonth" }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["sept"]);
  });

  it("reads Never as no play at all", () => {
    const decks = [
      deck({ id: "sept", lastPlayedAt: THIS_MONTH }),
      deck({ id: "never", lastPlayedAt: null }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, played: "never" }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["never"]);
  });

  it("searches deck name and commander name, case-insensitively", () => {
    const decks = [
      deck({ id: "a", name: "Weekend brew", commanderName: "Krenko, Mob Boss" }),
      deck({ id: "b", name: "Krenko goblins", commanderName: "Torbran" }),
      deck({ id: "c", name: "Slug", commanderName: "Torbran" }),
    ];
    const kept = filterDecks(decks, { ...EMPTY_FILTERS, search: "  kRenKo " }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["a", "b"]);
  });

  // The tile captions itself with the printed name, so the search box has to find it —
  // and the oracle name still has to work, because that is what a player who knows the
  // card types.
  it("matches a renamed commander by either name", () => {
    const decks = [
      deck({
        id: "sld",
        name: "Valkyrie beats",
        commanderName: "Iroas, God of Victory",
        commanderPrintedName: "Freya, Queen of the Valkyries",
      }),
    ];
    expect(filterDecks(decks, { ...EMPTY_FILTERS, search: "freya" }, NOW).map((d) => d.id))
      .toEqual(["sld"]);
    expect(filterDecks(decks, { ...EMPTY_FILTERS, search: "iroas" }, NOW).map((d) => d.id))
      .toEqual(["sld"]);
  });
  // A pair deck's colour is the UNION. The tile, both deck-header spines and the
  // rail all word it that way, so a filter reading the primary's identity alone
  // hid a deck from the very colour its own tile claimed.
  it("matches a pair on the union of both commanders' colours", () => {
    const pair = deck({
      name: "Flyers and friends",
      commanderName: "Ishai, Ojutai Dragonspeaker",
      commanderColorIdentity: ["W", "U"],
      partnerName: "Bruse Tarl, Boorish Herder",
      partnerColorIdentity: ["R", "W"],
    });
    // Red comes only from the partner.
    expect(filterDecks([pair], { ...EMPTY_FILTERS, colours: ["R"] }, NOW)).toHaveLength(1);
    // Containment still holds across the union: W and R together match.
    expect(filterDecks([pair], { ...EMPTY_FILTERS, colours: ["W", "R"] }, NOW)).toHaveLength(1);
    // And a colour neither commander brings still excludes it.
    expect(filterDecks([pair], { ...EMPTY_FILTERS, colours: ["B"] }, NOW)).toHaveLength(0);
  });

  // The tile prints the partner's name, so the search reaches it. Typing a
  // partner's name and getting nothing is the same class of mismatch.
  it("searches the partner's name as well as the primary's", () => {
    const pair = deck({
      // A deck name that contains NEITHER commander, or a hit on the name would
      // pass this whether or not the partner is searched.
      name: "Flyers and friends",
      commanderName: "Ishai, Ojutai Dragonspeaker",
      partnerName: "Bruse Tarl, Boorish Herder",
      partnerColorIdentity: ["R", "W"],
    });
    expect(filterDecks([pair], { ...EMPTY_FILTERS, search: "bruse" }, NOW)).toHaveLength(1);
    expect(filterDecks([pair], { ...EMPTY_FILTERS, search: "ishai" }, NOW)).toHaveLength(1);
    expect(filterDecks([pair], { ...EMPTY_FILTERS, search: "kratos" }, NOW)).toHaveLength(0);
  });
});

describe("activeFilterCount", () => {
  it("counts values, not headings", () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(
      activeFilterCount({
        statuses: ["Draft", "Over"],
        states: [],
        colours: ["R"],
        played: "never",
        search: "krenko",
      }),
    ).toBe(5);
  });

  it("ignores whitespace-only search", () => {
    expect(activeFilterCount({ ...EMPTY_FILTERS, search: "   " })).toBe(0);
  });
});

describe("URL round trip", () => {
  it("serialises defaults as absences", () => {
    expect(filtersToParams(EMPTY_FILTERS, "lastPlayed").toString()).toBe("");
  });

  it("round trips a full state", () => {
    const params = filtersToParams(
      {
        statuses: ["Draft", TO_BUY_STATUS],
        states: ["pending"],
        colours: ["R", "G"],
        played: "never",
        search: "krenko",
      },
      "name",
    );
    const back = filtersFromParams(new URLSearchParams(params.toString()));
    expect(back.filters.statuses).toEqual(["Draft", TO_BUY_STATUS]);
    expect(back.filters.colours).toEqual(["R", "G"]);
    expect(back.filters.played).toBe("never");
    expect(back.filters.search).toBe("krenko");
    expect(back.sort).toBe("name");
  });

  it("drops values it does not recognise instead of throwing", () => {
    const back = filtersFromParams(
      new URLSearchParams("status=Draft,Nonsense&colour=R,X&played=someday&sort=whenever"),
    );
    expect(back.filters.statuses).toEqual(["Draft"]);
    expect(back.filters.colours).toEqual(["R"]);
    expect(back.filters.played).toBeNull();
    expect(back.sort).toBe("lastPlayed");
  });

  it("keeps canonical order regardless of the order given", () => {
    const back = filtersFromParams(new URLSearchParams("status=Complete,Draft&colour=G,W"));
    expect(back.filters.statuses).toEqual(["Draft", "Complete"]);
    expect(back.filters.colours).toEqual(["W", "G"]);
  });

});

describe("the deck-state facet", () => {
  const plan = () => deck({ id: "plan", lastCommittedAt: null, pendingChanges: 0 });
  const clean = () => deck({ id: "clean" });
  const moved = () => deck({ id: "moved", pendingChanges: 4 });

  // ONE row now. The phase it used to hold is `New` and `Draft` in Status, and
  // a facet duplicating two status rows can only disagree with them.
  it("returns the moved drafts alone", () => {
    const got = filterDecks([plan(), clean(), moved()], { ...EMPTY_FILTERS, states: ["pending"] }, NOW);
    expect(got.map((d) => d.id)).toEqual(["moved"]);
  });

  it("never counts a deck with no version, whatever its pending figure says", () => {
    const impossible = deck({ id: "x", lastCommittedAt: null, pendingChanges: 9 });
    expect(filterDecks([impossible], { ...EMPTY_FILTERS, states: ["pending"] }, NOW)).toHaveLength(0);
  });

  it("ANDs against status", () => {
    const building = deck({ id: "building", statusPill: "Building", pendingChanges: 4 });
    const got = filterDecks(
      [moved(), building],
      { ...EMPTY_FILTERS, statuses: ["Complete"], states: ["pending"] },
      NOW,
    );
    expect(got.map((d) => d.id)).toEqual(["moved"]);
  });

  it("round-trips through the URL and drops the retired value", () => {
    // `?state=uncommitted` is a link somebody may have saved. It is an unknown
    // value now, so `readList` drops it — no migration, no error, and the deck
    // list simply stops narrowing on a facet that no longer exists.
    const { filters } = filtersFromParams(new URLSearchParams("state=uncommitted,pending"));
    expect(filters.states).toEqual(["pending"]);
    expect(filtersToParams(filters, DEFAULT_DECK_SORT).get("state")).toBe("pending");
  });

  it("is absent from the URL when nothing is ticked", () => {
    expect(filtersToParams(EMPTY_FILTERS, DEFAULT_DECK_SORT).has("state")).toBe(false);
  });

  it("counts the ticked row as one value on the badge", () => {
    expect(activeFilterCount({ ...EMPTY_FILTERS, states: ["pending"] })).toBe(1);
  });
});

describe("the status facet", () => {
  // The order IS the cascade, and it is what `?status=` serialises.
  it("lists seven values, phase first", () => {
    expect([...STATUS_ORDER]).toEqual([
      "New", "Draft", "Over", "Building", "Unresolved", TO_BUY_STATUS, "Complete",
    ]);
  });

  it("filters on New and Draft like any other value", () => {
    const decks = [
      deck({ id: "new", statusPill: "New" }),
      deck({ id: "draft", statusPill: "Draft" }),
      deck({ id: "done", statusPill: "Complete" }),
    ];
    const got = filterDecks(decks, { ...EMPTY_FILTERS, statuses: ["New", "Draft"] }, NOW);
    expect(got.map((d) => d.id)).toEqual(["new", "draft"]);
  });
});

describe("Colorless in the Decks filter", () => {
  const plain = deck({ id: "plain", commanderColorIdentity: [] });
  const white = deck({ id: "white", commanderColorIdentity: ["W"] });

  it("keeps only an empty-identity deck under C", () => {
    const kept = filterDecks([plain, white], { ...EMPTY_FILTERS, colours: ["C"] }, NOW);
    expect(kept.map((d) => d.id)).toEqual(["plain"]);
  });

  it("round-trips colour=C through the URL", () => {
    const { filters } = filtersFromParams(new URLSearchParams("colour=C"));
    expect(filters.colours).toEqual(["C"]);
    expect(filtersToParams(filters, DEFAULT_DECK_SORT).get("colour")).toBe("C");
  });

  it("drops C when colours ride with it (R2)", () => {
    const { filters } = filtersFromParams(new URLSearchParams("colour=C,W"));
    expect(filters.colours).toEqual(["W"]);
  });
});
