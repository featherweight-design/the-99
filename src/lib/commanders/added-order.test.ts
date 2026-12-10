import { describe, expect, it } from "vitest";
import { orderedByAdded } from "./added-order";
import type { LaneDates } from "./added-lane";

const row = (oracleId: string, name: string) => ({ oracleId, name });
const rows = [
  row("none", "Zed, Undated"),
  row("old", "Old Exact"),
  row("since-b", "Bravo Since"),
  row("new", "New Exact"),
  row("since-a", "Alpha Since"),
];
const dates: LaneDates = {
  old: { added: 100 },
  new: { added: 900 },
  "since-a": { since: 5 },
  "since-b": { since: 9 },
};
const ids = (list: { oracleId: string }[]) => list.map((r) => r.oracleId);

describe("orderedByAdded", () => {
  it("newest first: exact arrivals by stamp, then the since block by name, undated last", () => {
    expect(ids(orderedByAdded(rows, "added", dates))).toEqual(["new", "old", "since-a", "since-b", "none"]);
  });

  it("oldest first: the since block, then exact arrivals oldest to newest, undated still last", () => {
    expect(ids(orderedByAdded(rows, "added-asc", dates))).toEqual(["since-a", "since-b", "old", "new", "none"]);
  });

  it("keeps the list as it came when no dates were read", () => {
    expect(orderedByAdded(rows, "added", undefined)).toBe(rows);
  });

  it("does not mutate its input", () => {
    const copy = [...rows];
    orderedByAdded(rows, "added", dates);
    expect(rows).toEqual(copy);
  });
});
