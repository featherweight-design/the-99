import { describe, expect, it } from "vitest";
import {
  filterParseErrors,
  filterUnmatched,
} from "./issue-filter";

describe("filterUnmatched", () => {
  const rows = [
    { name: "Sol Ring", setCode: "C21", line: 2, quantity: 1 },
    { name: "Lightning Bolt", setCode: "LEA", line: 3, quantity: 4 },
    { name: "sol land", setCode: "", line: 4, quantity: 1 },
  ];

  it("returns all rows for empty query", () => {
    expect(filterUnmatched(rows, "")).toHaveLength(3);
  });

  it("matches case-insensitively on name", () => {
    expect(filterUnmatched(rows, "SOL").map((r) => r.name)).toEqual([
      "Sol Ring",
      "sol land",
    ]);
  });

  it("does not match on setCode or line", () => {
    expect(filterUnmatched(rows, "C21")).toEqual([]);
    expect(filterUnmatched(rows, "3")).toEqual([]);
  });

  it("trims whitespace-only query to empty (returns all)", () => {
    expect(filterUnmatched(rows, "   ")).toHaveLength(3);
  });
});

describe("filterParseErrors", () => {
  const rows = [
    { line: 1902, reason: "missing card name" },
    { line: 2210, reason: `invalid quantity "two"` },
    { line: 2554, reason: `expected at least 2 columns, got 1` },
  ];

  it("matches case-insensitively on reason", () => {
    expect(filterParseErrors(rows, "QUANTITY").map((r) => r.line)).toEqual([2210]);
  });

  it("matches on stringified line number", () => {
    expect(filterParseErrors(rows, "2210").map((r) => r.line)).toEqual([2210]);
  });

  it("matches partial line number", () => {
    expect(filterParseErrors(rows, "22").map((r) => r.line)).toEqual([2210]);
  });

  it("returns all rows for empty query", () => {
    expect(filterParseErrors(rows, "")).toHaveLength(3);
  });
});
