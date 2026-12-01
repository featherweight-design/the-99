import { describe, it, expect } from "vitest";
import { issueInspectorCopy } from "./issue-inspector";

// The mock only draws the plural, three-row case. A one-row import is reachable
// and must not read "1 rows"; a four-figure one must not read "1418".
describe("issueInspectorCopy.entry", () => {
  it("says the skipped and unreadable rows are not imported", () => {
    expect(issueInspectorCopy.entry.body(3)).toBe("3 rows were skipped or couldn’t be read, so they won’t be imported.");
  });

  it("uses singular forms for a one-row import", () => {
    expect(issueInspectorCopy.entry.body(1)).toBe("1 row was skipped or couldn’t be read, so it won’t be imported.");
    expect(issueInspectorCopy.entry.cta(1)).toBe("View 1 issue");
  });

  it("groups thousands in both the body and the CTA", () => {
    expect(issueInspectorCopy.entry.body(1418)).toContain("1,418 rows");
    expect(issueInspectorCopy.entry.cta(1418)).toBe("View 1,418 issues");
  });
});

// The filter box's placeholder names a count, so a count of one must read singular, and it must stay short
// enough for the 390px search field (probe:issues-sheet measures the fit in a browser).
describe("issueInspectorCopy.filter placeholders", () => {
  it("reads singular at one and plural otherwise", () => {
    expect(issueInspectorCopy.filter.placeholderUnmatched(1)).toBe("Filter 1 name…");
    expect(issueInspectorCopy.filter.placeholderUnmatched(232)).toBe("Filter 232 names…");
    expect(issueInspectorCopy.filter.placeholderErrors(1)).toBe("Filter 1 error by line or reason…");
    expect(issueInspectorCopy.filter.placeholderErrors(3)).toBe("Filter 3 errors by line or reason…");
  });

  it("groups thousands in the unmatched placeholder", () => {
    expect(issueInspectorCopy.filter.placeholderUnmatched(1418)).toBe("Filter 1,418 names…");
  });
});

describe("issueInspectorCopy.filter counts", () => {
  it("draws the phone count as N of M and the desktop count with Showing", () => {
    expect(issueInspectorCopy.filter.countShort(7, 1418)).toBe("7 of 1,418");
    expect(issueInspectorCopy.filter.count(7, 1418)).toBe("Showing 7 of 1,418");
  });
});
