import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { UploadPreview } from "../../app/collection/actions";
import { ReviewScreen } from "./review-screen";
import { importReviewCopy } from "../../lib/copy/import-review";

const preview = (over: Partial<UploadPreview>): UploadPreview => ({
  uploadId: "u",
  matchedCardCount: 1,
  unmatchedRows: [{ name: "X", setCode: "abc", line: 2, quantity: 1 }],
  skippedByDesignCount: 1,
  parseErrors: [{ line: 3, reason: "bad" }],
  currentCollectionCount: 1,
  filename: "c.csv",
  rowCount: 1,
  ...over,
});

const text = (p: UploadPreview) => {
  const { container } = render(
    <ReviewScreen preview={p} onCancel={() => {}} onContinue={() => {}} />,
  );
  return container.textContent ?? "";
};

describe("ReviewScreen counts", () => {
  it("says 1 row and 1 card, never 1 rows or 1 cards", () => {
    const t = text(preview({}));
    expect(t).not.toMatch(/\b1\s*(rows|cards|unreadable lines|token and emblem rows)/);
    expect(t).toMatch(/ · 1 row/);
    expect(t).toMatch(/card matched to the Oracle database/);
    expect(t).not.toMatch(/cards matched/);
    expect(t).toMatch(/1\s*unreadable line(?!s)/);
    expect(t).toContain(`1${importReviewCopy.stats.notInCatalog(1)}`);
    expect(t).not.toMatch(/\b1\s*names not in/);
    expect(t).toMatch(/1\s*token and emblem row skipped/);
    expect(t).toMatch(/1\s*row read/);
    expect(t).toMatch(/replaces your current 1 card\./);
  });

  const oneSkipped = { skippedByDesignCount: 0, parseErrors: [] };

  it("says 1 row will be skipped, and skips 1 row, on a replace", () => {
    const t = text(preview({ ...oneSkipped, currentCollectionCount: 7 }));
    expect(t).toMatch(/1 row will be skipped/);
    expect(t).toMatch(/Importing 1 card and skipping 1\. This replaces your current 7 cards/);
    expect(t).not.toMatch(/\b1\s*rows/);
  });

  it("says importing 1 card and skipping 1 on a first import", () => {
    const t = text(preview({ ...oneSkipped, currentCollectionCount: 0 }));
    expect(t).toMatch(/Importing 1 card and skipping 1\./);
    expect(t).not.toMatch(/\b1\s*(rows|cards)/);
  });

  it("keeps the plural for more than one", () => {
    const t = text(preview({ rowCount: 5, matchedCardCount: 4, currentCollectionCount: 3, skippedByDesignCount: 2 }));
    expect(t).toMatch(/5 rows/);
    expect(t).toMatch(/4 cards/);
  });
});

// Landing PR 7b: why the skipped rows stay out, said only when the skipped ledger is all that was left out.
describe("ReviewScreen · why the skipped rows stay out", () => {
  const WHY = importReviewCopy.skippedWhy;
  it("says it when only tokens, emblems, and art cards were left out", () => {
    expect(text(preview({ skippedByDesignCount: 4, unmatchedRows: [], parseErrors: [] }))).toContain(WHY);
  });
  it("never says it over an unmatched name or an unreadable line, since not everything else came in", () => {
    expect(text(preview({ skippedByDesignCount: 4, parseErrors: [] }))).not.toContain(WHY);
    expect(text(preview({ skippedByDesignCount: 4, unmatchedRows: [] }))).not.toContain(WHY);
  });
  it("says nothing when no row was skipped by design", () => {
    expect(text(preview({ skippedByDesignCount: 0, unmatchedRows: [], parseErrors: [] }))).not.toContain(WHY);
  });
});

// A whole ManaBox collection file also carries the player's lists, which stay out of the collection.
describe("ReviewScreen · ManaBox lists left out", () => {
  const LINE = importReviewCopy.listsLeftOut(47);
  it("says how many cards the lists held, on a first import and on a replace", () => {
    expect(text(preview({ listCardCount: 47, currentCollectionCount: 0 }))).toContain(LINE);
    expect(text(preview({ listCardCount: 47, currentCollectionCount: 7 }))).toContain(LINE);
  });
  it("takes the place of the line that says everything else is going in", () => {
    const t = text(preview({ listCardCount: 47, skippedByDesignCount: 4, unmatchedRows: [], parseErrors: [] }));
    expect(t).toContain(LINE);
    expect(t).not.toContain(importReviewCopy.skippedWhy);
  });
  it("draws nothing when the file had no lists", () => {
    const { container } = render(<ReviewScreen preview={preview({ listCardCount: 0 })} onCancel={() => {}} onContinue={() => {}} />);
    expect(container.querySelector("[data-lists-left-out]")).toBeNull();
    expect(container.textContent).not.toContain("ManaBox");
  });
});
