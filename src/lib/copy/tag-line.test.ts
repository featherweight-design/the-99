import { describe, expect, it } from "vitest";

import { landingCopy } from "./landing";
import { publicPagesCopy } from "./public-pages";
import { pwaCopy } from "./pwa";
import { shellCopy } from "./shell";

// "Let's make sure this is updated everywhere as our new tag line" (Hugh, 2026-12-29): an edit to one place edits them all.
describe("the tag line", () => {
  it("is the same words everywhere the app describes itself", () => {
    const line = landingCopy.meta.description;
    expect(shellCopy.appDescription).toBe(line);
    expect(pwaCopy.description).toBe(line);
    expect(publicPagesCopy.signedOut.body).toBe(`${line}.`);
  });
});
