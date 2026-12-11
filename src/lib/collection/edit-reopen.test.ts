import { describe, expect, it } from "vitest";
import type { BrowseCard } from "./browse";
import { finishesByPrinting, reopenedCard } from "./edit-reopen";

const printing = (setCode: string, collectorNumber: string, finishes: BrowseCard["printings"][number]["finishes"], quantity: number) =>
  ({ setCode, collectorNumber, finishes, quantity }) as BrowseCard["printings"][number];
const card = (over: Partial<BrowseCard> = {}) =>
  ({ oracleId: "t", name: "Treasure", quantity: 3, printings: [printing("TCMR", "1", { nonfoil: 1, foil: 1 }, 2), printing("TSLD", "2", { foil: 1 }, 1)], ...over }) as BrowseCard;

describe("finishesByPrinting", () => {
  it("sums the lines per printing and finish, keys upper case, and keys No printing recorded as |", () => {
    const pick = (setCode: string, collectorNumber: string) => ({ setCode, collectorNumber }) as never;
    expect(finishesByPrinting([
      { printing: pick("tcmr", "1"), finish: "nonfoil", quantity: 2 },
      { printing: pick("tcmr", "1"), finish: "foil", quantity: 1 },
      { printing: pick("tcmr", "1"), finish: "foil", quantity: 1 },
      { printing: pick("", ""), finish: "foil", quantity: 1 },
      { printing: null, finish: "nonfoil", quantity: 5 },
    ])).toEqual({ "TCMR|1": { nonfoil: 2, foil: 2 }, "|": { foil: 1 } });
  });
});

describe("reopenedCard", () => {
  it("moves only the owned count when no split rides along (a card)", () => {
    const hit = card({ unnamedFoil: 1 });
    expect(reopenedCard(hit, -5, undefined)).toEqual({ ...hit, quantity: 0 });
  });

  it("rewrites each printing from the split, and a printing missing from it reopens holding none", () => {
    const out = reopenedCard(card(), 1, { "TCMR|1": { nonfoil: 3, foil: 1 } });
    expect(out.quantity).toBe(4);
    expect(out.printings.map((p) => [p.setCode, p.quantity, p.finishes])).toEqual([
      ["TCMR", 4, { nonfoil: 3, foil: 1 }],
      ["TSLD", 0, {}],
    ]);
  });

  it("takes the unnamed foil from the | line, and drops a stale one the split no longer holds", () => {
    expect(reopenedCard(card({ unnamedFoil: 2 }), 0, { "|": { nonfoil: 1, foil: 1 } }).unnamedFoil).toBe(1);
    expect("unnamedFoil" in reopenedCard(card({ unnamedFoil: 2 }), 0, { "|": { nonfoil: 2 } })).toBe(false);
  });
});
