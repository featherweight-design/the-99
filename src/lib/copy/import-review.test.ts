import { describe, expect, it } from "vitest";
import { importReviewCopy } from "./import-review";

// The upload choice's step label reads `STEP 2 OF 4 · file.txt · <rowsFigure>`, and the paste entry's line under the box
// reads `<recognized>`: a count of one must not read "1 rows" or "1 cards".
describe("import review counts", () => {
  it("rowsFigure is singular at 1, plural at 2 and groups thousands", () => {
    expect(importReviewCopy.review.rowsFigure(1)).toBe("1 row");
    expect(importReviewCopy.review.rowsFigure(2)).toBe("2 rows");
    expect(importReviewCopy.review.rowsFigure(1418)).toBe("1,418 rows");
  });

  it("recognized is singular at 1 and plural at 2", () => {
    expect(importReviewCopy.entry.recognized(1)).toBe("1 card recognized");
    expect(importReviewCopy.entry.recognized(2)).toBe("2 cards recognized");
  });
});
