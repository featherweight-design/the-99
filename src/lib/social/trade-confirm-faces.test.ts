import { beforeEach, describe, expect, it, vi } from "vitest";

// db.select(...) returns a chain that resolves to the next queued result, whatever methods are called on it.
const results: unknown[][] = [];
const picked: Record<string, unknown>[] = [];
vi.mock("../../db", () => ({
  db: {
    select: (fields: Record<string, unknown>) => {
      picked.push(fields);
      const chain: Record<string, unknown> = {};
      for (const m of ["from", "innerJoin", "leftJoin", "where"]) chain[m] = () => chain;
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(results.shift() ?? []).then(ok);
      return chain;
    },
  },
}));

import { loadFaces } from "./trade-confirm";

const line = (oracleId: string, setCode: string, collectorNumber: string) =>
  ({ oracleId, setCode, collectorNumber, finish: "nonfoil", sign: "add" }) as never;

beforeEach(() => { results.length = 0; picked.length = 0; });

describe("loadFaces", () => {
  it("draws the printing's own card image, and the card's when the printing has none", async () => {
    results.push([
      { oracleId: "o1", setCode: "rix", collectorNumber: "130", setName: "Rivals of Ixalan", image: "p1.jpg", cardImage: "c1.jpg" },
      { oracleId: "o2", setCode: "ori", collectorNumber: "76", setName: null, image: null, cardImage: "c2.jpg" },
    ]);
    const out = await loadFaces([line("o1", "rix", "130"), line("o2", "ori", "76")]);
    expect(out.get("o1|rix|130")).toEqual({ setName: "Rivals of Ixalan", image: "p1.jpg" });
    expect(out.get("o2|ori|76")).toEqual({ setName: "ORI", image: "c2.jpg" });
    expect(Object.keys(picked[0]).sort()).toEqual(expect.arrayContaining(["image", "cardImage"]));
  });

  it("a name-only holding, with no printing to match, draws the card's own image", async () => {
    results.push([], [{ id: "o3", image: "c3.jpg" }]);
    const out = await loadFaces([line("o3", "", "")]);
    expect(out.get("o3||")).toEqual({ setName: "", image: "c3.jpg" });
    expect(Object.keys(picked[1])).toEqual(["id", "image"]);
  });

  it("a card with no image at all draws none", async () => {
    results.push([], [{ id: "o4", image: null }]);
    expect((await loadFaces([line("o4", "", "")])).get("o4||")?.image).toBeNull();
  });
});
