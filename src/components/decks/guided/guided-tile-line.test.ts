import { describe, expect, it } from "vitest";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { guidedTileSpoken } from "./guided-tile-line";

const line = guidedBuildCopy.line;
const tile = (over: object) => ({ startedAt: new Date(), status: "running" as const, strategyLabel: "Lands matter", ...over });

describe("guidedTileSpoken (addendum-guided-wait R3)", () => {
  it("speaks a drafted run in v2's words and a swaps run, or a payload cached before `draft`, in v1's", () => {
    expect(guidedTileSpoken(tile({ draft: true }))).toBe(line.v2.runningSpoken("Lands matter"));
    expect(guidedTileSpoken(tile({ draft: true, status: "failed" }))).toBe(line.v2.failed("Lands matter"));
    expect(guidedTileSpoken(tile({ draft: true, status: "short" }))).toBe(line.v2.short("Lands matter"));
    expect(guidedTileSpoken(tile({ draft: false }))).toBe(line.runningSpoken("Lands matter"));
    expect(guidedTileSpoken(tile({}))).toBe(line.runningSpoken("Lands matter"));
  });
});
