import { describe, expect, it, vi } from "vitest";

let logged: { seq: number; kind: string; direction: string; oracleIds: string[]; detail: object; publishedAt: Date }[] = [];
vi.mock("../../db", () => ({ db: { select: () => ({ from: () => ({ where: () => ({ orderBy: async () => logged }) }) }) } }));

const { entryCards, movedWithin, readingMoved } = await import("./read");

// A removed combo keeps `detail.names` so it can still be read by name after its rows are gone.
describe("entryCards", () => {
  it("takes the names the entry was written with, in piece order", () => {
    expect(entryCards(["a", "b"], { names: ["Alpha", "Beta"] })).toEqual([
      { oracleId: "a", name: "Alpha", imageUri: null },
      { oracleId: "b", name: "Beta", imageUri: null },
    ]);
  });

  it("falls back to the id where no name was kept", () => {
    expect(entryCards(["a", "b"], { names: ["Alpha"] })).toEqual([
      { oracleId: "a", name: "Alpha", imageUri: null },
      { oracleId: "b", name: "b", imageUri: null },
    ]);
    expect(entryCards(["a"], {})).toEqual([{ oracleId: "a", name: "a", imageUri: null }]);
    expect(entryCards(["a"], { names: [7] })).toEqual([{ oracleId: "a", name: "a", imageUri: null }]);
  });
});

// An Overview never mentions a bracket, so rules that moved only brackets leave it as it was; the reading they do move.
describe("movedWithin", () => {
  const marks = { seenSeq: 40, rulesVersion: 0, analyzedOracleIds: ["a", "b"], commanderOracleIds: ["a"] };
  const entry = (over: object) => ({ seq: 50, kind: "combo", direction: "added", oracleIds: ["a", "b"], detail: {}, publishedAt: new Date(0), ...over });
  const rulesAt = (rulesVersion: string) => entry({ seq: 60, kind: "rules", direction: "moved", oracleIds: [], detail: { rulesVersion } });
  const rules = rulesAt("2");

  it("passes over rules that moved only brackets, which still move the reading", async () => {
    logged = [rules];
    expect(await movedWithin(marks, { after: 40, upTo: 60 })).toBe(false);
    expect(await readingMoved(marks)).toBe(true);
  });

  it("counts rules whose version does not say Overviews keep", async () => {
    logged = [rulesAt("99")];
    expect(await movedWithin(marks, { after: 40, upTo: 60 })).toBe(true);
  });

  it("counts a change to the deck's own cards beside one", async () => {
    logged = [entry({}), rules];
    expect(await movedWithin(marks, { after: 40, upTo: 60 })).toBe(true);
  });
});
