import { describe, expect, it } from "vitest";
import { offeredRanges } from "./value-box";

describe("the Value box's range switch (V6)", () => {
  it("offers nothing until the history reaches back 30 days", () => {
    expect(offeredRanges({})).toEqual([]);
    expect(offeredRanges({ all: {} })).toEqual([]);
  });

  it("offers each range the server could read, in order, then All", () => {
    expect(offeredRanges({ "30": {}, all: {} })).toEqual(["30", "all"]);
    expect(offeredRanges({ "365": {}, "30": {}, "90": {}, all: {} })).toEqual(["30", "90", "365", "all"]);
  });
});
