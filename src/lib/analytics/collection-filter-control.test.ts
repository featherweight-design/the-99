import { describe, expect, it } from "vitest";
import { COLLECTION_FILTER_CONTROL } from "./engagement-events";
import { filterControlUsed } from "./collection-filter-control";
import type { BrowseFilters } from "../collection/browse";

const none: BrowseFilters = { search: "", colors: [], types: [], setCodes: [], availability: [] };

describe("filterControlUsed", () => {
  it("names the control that gained a value", () => {
    expect(filterControlUsed(none, { ...none, search: "x" })).toBe("search");
    expect(filterControlUsed(none, { ...none, colors: ["W"] })).toBe("color");
    expect(filterControlUsed(none, { ...none, types: ["Creature"] })).toBe("type");
    expect(filterControlUsed(none, { ...none, setCodes: ["lea"] })).toBe("set");
    expect(filterControlUsed(none, { ...none, availability: ["free"] })).toBe("availability");
    expect(filterControlUsed(none, { ...none, quick: "foil" })).toBe("quick");
  });
  it("names nothing for a change that only empties, or a blank search", () => {
    expect(filterControlUsed({ ...none, colors: ["W"], search: "x" }, none)).toBeNull();
    expect(filterControlUsed(none, { ...none, search: "   " })).toBeNull();
    expect(filterControlUsed({ ...none, quick: "foil" }, { ...none, quick: "foil" })).toBeNull();
  });
  it("only ever returns a value of the closed set, never the typed text", () => {
    const got = filterControlUsed(none, { ...none, search: "Sol Ring" });
    expect(COLLECTION_FILTER_CONTROL).toContain(got);
    expect(got).not.toContain("Sol");
  });
});
