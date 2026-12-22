import { describe, expect, it } from "vitest";
import { deckOpenHref } from "./address";

describe("deckOpenHref", () => {
  it("opens a deck whose drafted run is going on the wait's shape", () => {
    expect(deckOpenHref("d1", { status: "running", draft: true })).toBe("/decks/d1?guided=building");
  });

  it("opens every other deck as itself", () => {
    expect(deckOpenHref("d1", { status: "running" })).toBe("/decks/d1");
    expect(deckOpenHref("d1", { status: "short", draft: true })).toBe("/decks/d1");
    expect(deckOpenHref("d1", null)).toBe("/decks/d1");
    expect(deckOpenHref("d1")).toBe("/decks/d1");
  });
});
