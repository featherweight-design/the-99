import { describe, expect, it } from "vitest";
import {
  NO_SPARE_FILTERS, activeSpareDimensions, boxSpares, buildSpareTypeOptions, buildWantedOptions, filterSpares, newestWanted, parseSpareParams, sortSpares,
  withDecks, writeSpareParams, type SpareBrowseLine,
} from "./spare-browse";
import type { FriendSpareLine } from "./spares";

const line = (name: string, over: Partial<FriendSpareLine> = {}): FriendSpareLine => ({
  oracleId: name.toLowerCase().replace(/\W/g, "-"), name, imageUri: null, spare: 1, committed: 0, committedToReader: 0, onWishlist: false, typeLine: "Creature — Human", colorIdentity: [], ...over,
});
const LINES: SpareBrowseLine[] = withDecks(
  [
    line("Sol Ring", { typeLine: "Artifact", spare: 3 }),
    line("Zombie Cleric", { typeLine: "Creature — Zombie Cleric", colorIdentity: ["B"] }),
    line("Saga of Old", { typeLine: "Enchantment — Saga", colorIdentity: ["W"], onWishlist: true }),
    line("Plains", { typeLine: "Basic Land — Plains" }),
  ],
  { byCard: { "zombie-cleric": [{ id: "e", name: "Elves" }, { id: "w", name: "Wizards" }] }, decks: [{ id: "e", name: "Elves" }, { id: "w", name: "Wizards" }] },
);
const names = (l: readonly SpareBrowseLine[]) => l.map((x) => x.name);

describe("filterSpares", () => {
  it("searches a name or a word prefix of the type line", () => {
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, search: "zom" }))).toEqual(["Zombie Cleric"]);
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, search: "saga" }))).toEqual(["Saga of Old"]);
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, search: "sol" }))).toEqual(["Sol Ring"]);
  });
  it("ORs the Wanted values and ANDs the dimensions", () => {
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, wanted: ["wishlist", "deck"] }))).toEqual(["Zombie Cleric", "Saga of Old"]);
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, wanted: ["deck"], colors: ["W"] }))).toEqual([]);
  });
  it("filters by type, any of the chosen", () => {
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, types: ["Artifact", "Land"] }))).toEqual(["Sol Ring", "Plains"]);
  });
});

describe("option counts", () => {
  it("count cards under the other filters and dim a zero", () => {
    const f = { ...NO_SPARE_FILTERS, wanted: ["wishlist" as const] };
    const types = buildSpareTypeOptions(LINES, f);
    expect(types.find((o) => o.code === "Enchantment")).toMatchObject({ count: 1, disabled: false });
    expect(types.find((o) => o.code === "Creature")).toMatchObject({ count: 0, disabled: true });
  });
  it("leaves its own dimension out, and the search", () => {
    const f = { ...NO_SPARE_FILTERS, search: "sol", wanted: ["deck" as const] };
    const wanted = buildWantedOptions(LINES, f, { wishlist: "w", deck: "d" });
    expect(wanted.map((o) => o.count)).toEqual([1, 1]);
  });
});

describe("sortSpares", () => {
  it("puts wishlist, then deck need, then the rest, each by name", () => {
    expect(names(sortSpares(LINES, "wanted"))).toEqual(["Saga of Old", "Zombie Cleric", "Plains", "Sol Ring"]);
  });
  it("orders by name and by most spares", () => {
    expect(names(sortSpares(LINES, "name"))).toEqual(["Plains", "Saga of Old", "Sol Ring", "Zombie Cleric"]);
    expect(names(sortSpares(LINES, "most"))[0]).toBe("Sol Ring");
  });
});

describe("address round trip", () => {
  it("writes and reads every dimension, leaving ?spare= alone", () => {
    const url = new URL("https://x.test/friends/a/spares?spare=abc");
    const f = { search: "zom", colors: ["W", "U"], match: "exactly" as const, types: ["Creature"], wanted: ["deck" as const] };
    writeSpareParams(url, f, "name");
    expect(url.searchParams.get("spare")).toBe("abc");
    expect(parseSpareParams(url.searchParams)).toEqual({ filters: f, sort: "name" });
  });

  it("ignores a colors value that is not WUBRG letters", () => {
    expect(parseSpareParams(new URLSearchParams("colors=blue")).filters.colors).toEqual([]);
    expect(parseSpareParams(new URLSearchParams("colors=ug")).filters.colors).toEqual(["U", "G"]);
  });
  it("writes nothing for the rest state", () => {
    const url = new URL("https://x.test/friends/a/spares?q=x&sort=name&colors=W");
    writeSpareParams(url, NO_SPARE_FILTERS, "wanted");
    expect(url.search).toBe("");
  });
  it("counts dimensions, never the search", () => {
    expect(activeSpareDimensions({ ...NO_SPARE_FILTERS, search: "x", colors: ["W"], types: ["Land"] })).toBe(2);
  });
});

describe("Colorless in the Spares filter", () => {
  it("round-trips colors=C, with no match=exactly beside it", () => {
    const { filters, sort } = parseSpareParams(new URLSearchParams("colors=C&match=exactly"));
    expect(filters.colors).toEqual(["C"]);
    expect(filters.match).toBe("contains");
    const url = new URL("https://x.test/spares");
    writeSpareParams(url, { ...NO_SPARE_FILTERS, colors: ["C"], match: "exactly" }, sort);
    expect(url.searchParams.get("colors")).toBe("C");
    expect(url.searchParams.get("match")).toBeNull();
  });

  it("keeps colours in a WC mix and drops C (R2)", () => {
    expect(parseSpareParams(new URLSearchParams("colors=WC")).filters.colors).toEqual(["W"]);
  });

  it("keeps only empty-identity lines under C", () => {
    expect(names(filterSpares(LINES, { ...NO_SPARE_FILTERS, colors: ["C"] }))).toEqual(["Sol Ring", "Plains"]);
  });
});

describe("the wanted boxes", () => {
  const [ELVES, WIZARDS] = [{ id: "d1", name: "Elves" }, { id: "d2", name: "Wizards" }];
  const wish = (source: "hand" | "deck", addedAt: string, deckIds: string[] = []) => ({ onWishlist: true, wish: { source, addedAt, deckIds } });
  const lines = withDecks([
    line("Both", wish("hand", "2026-12-03T00:00:00.000Z")),
    line("Hand", wish("hand", "2026-12-01T00:00:00.000Z")),
    line("Synced", wish("deck", "2026-12-02T00:00:00.000Z", ["d1"])),
    line("Commander", wish("deck", "2026-12-04T00:00:00.000Z", ["d2"])),
    line("Orphan", wish("deck", "2026-11-01T00:00:00.000Z", ["gone"])),
    line("Off list"),
  ], { byCard: { both: [WIZARDS], synced: [ELVES], "off-list": [ELVES, WIZARDS] }, decks: [ELVES, WIZARDS] });
  const drawn = (l: SpareBrowseLine[]) => boxSpares(l, [ELVES, WIZARDS]).map((b) => [b.key, names(b.lines)]);

  it("puts hand-added cards first, then each deck's in the order given, and a card in every box that wants it", () => {
    expect(drawn(lines)).toEqual([
      ["hand", ["Both", "Hand", "Orphan"]],
      ["d1", ["Synced", "Off list"]],
      ["d2", ["Both", "Commander", "Off list"]],
    ]);
  });
  it("counts only the decks still short of a card as needing it, though a commander sits in its deck's box", () => {
    expect(lines.find((l) => l.name === "Commander")).toMatchObject({ deckNeed: 0, deckNames: [], decks: [WIZARDS] });
  });
  it("keeps that commander when only A deck needs it is on, and counts it", () => {
    const f = { ...NO_SPARE_FILTERS, wanted: ["deck" as const] };
    expect(names(filterSpares(lines, f))).toContain("Commander");
    const alone = lines.filter((l) => l.name === "Commander");
    expect(buildWantedOptions(alone, f, { wishlist: "w", deck: "d" }).find((o) => o.code === "deck")).toMatchObject({ count: 1, disabled: false });
  });
  it("leaves out a box with no card", () => {
    expect(drawn(lines.filter((l) => l.name === "Synced"))).toEqual([["d1", ["Synced"]]]);
  });
  it("breaks a tie on the date by card id, as the Wishlist does: one sync adds a deck's cards at one moment", () => {
    const wish = { source: "deck" as const, addedAt: "2026-12-01T00:00:00.000Z", deckIds: ["d1"] };
    const tied = [line("Apple", { oracleId: "z", onWishlist: true, wish }), line("Pear", { oracleId: "a", onWishlist: true, wish })];
    expect(names(newestWanted(withDecks(tied, { byCard: {}, decks: [] })))).toEqual(["Pear", "Apple"]);
  });
  it("orders by the last added, then the cards off the wishlist by name", () => {
    expect(names(newestWanted([line("Zed"), ...lines].map((l) => ({ deckNeed: 0, deckNames: [], decks: [], ...l }))))).toEqual(["Commander", "Both", "Synced", "Hand", "Orphan", "Off list", "Zed"]);
  });
});
