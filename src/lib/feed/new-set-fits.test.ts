import { describe, expect, it } from "vitest";
import { foldNewSetFits, type NewSetFitRow } from "./new-set-fits";

const r = (o: Partial<NewSetFitRow>): NewSetFitRow => ({
  set_code: "tla", deck_id: "d1", deck_name: "Ashen Banner Parade", oracle_id: "o1", rank: 1,
  name: "Aang", identity: ["W", "U"], image: "aang.jpg", art: null, layout: null, ...o,
});

describe("foldNewSetFits", () => {
  it("lists each card once, by its best rank on any deck's newcards list, and decks by how many cards suit them", () => {
    const out = foldNewSetFits([
      r({ oracle_id: "o2", name: "Appa", rank: 3 }),
      r({ oracle_id: "o1", name: "Aang", rank: 5 }),
      r({ deck_id: "d2", deck_name: "Giada's Choir", oracle_id: "o1", name: "Aang", rank: 1 }),
      r({ oracle_id: "o3", name: "Sokka", rank: 3 }),
    ]);
    const tla = out.get("tla")!;
    // Aang ranks 1 on Giada's page; Appa and Sokka tie at 3 and fall to name.
    expect(tla.cards.map((c) => c.name)).toEqual(["Aang", "Appa", "Sokka"]);
    expect(tla.decks).toEqual(["Ashen Banner Parade", "Giada's Choir"]);
    expect(tla.cards[0]).toEqual({ oracleId: "o1", name: "Aang", image: "aang.jpg", art: null, colorIdentity: ["W", "U"] });
  });

  it("keeps sets apart and leaves out a set no deck fits", () => {
    const out = foldNewSetFits([r({}), r({ set_code: "spm", oracle_id: "o9", name: "Spidey" })]);
    expect([...out.keys()].sort()).toEqual(["spm", "tla"]);
    expect(out.get("dsk")).toBeUndefined();
  });

  it("reads a rank the driver returns as a string as a number", () => {
    const out = foldNewSetFits([
      r({ oracle_id: "a", name: "Zed", rank: "10" as unknown as number }),
      r({ oracle_id: "b", name: "Abe", rank: "9" as unknown as number }),
    ]);
    expect(out.get("tla")!.cards.map((c) => c.name)).toEqual(["Abe", "Zed"]);
  });
});
