import { afterEach, describe, expect, it } from "vitest";
import { noteNavTarget, skewReloadTarget } from "./nav-target";

afterEach(() => {
  for (const id of ["a", "b"]) noteNavTarget(id, null);
});

describe("skewReloadTarget", () => {
  it("is null with no navigation pending, so a reload stays in place", () => {
    expect(skewReloadTarget()).toBeNull();
  });

  it("is the pending link's href, query included", () => {
    noteNavTarget("a", "/decks?sort=new");
    expect(skewReloadTarget()).toBe("/decks?sort=new");
  });

  it("is the latest press when one link replaces another, and null once the last settles", () => {
    noteNavTarget("a", "/friends");
    noteNavTarget("b", "/");
    expect(skewReloadTarget()).toBe("/");
    noteNavTarget("b", null);
    expect(skewReloadTarget()).toBe("/friends");
    noteNavTarget("a", null);
    expect(skewReloadTarget()).toBeNull();
  });

  it("takes an absolute address on this origin as a path", () => {
    noteNavTarget("a", `${window.location.origin}/decks?x=1#top`);
    expect(skewReloadTarget()).toBe("/decks?x=1#top");
  });

  it("never takes a route handler, which is a download and not a page", () => {
    noteNavTarget("a", "/api/export");
    expect(skewReloadTarget()).toBeNull();
  });

  it("never takes an address off this origin", () => {
    noteNavTarget("a", "https://example.com/x");
    expect(skewReloadTarget()).toBeNull();
    for (const href of ["//example.com/x", "/\\example.com/x", "/\t/example.com/x"]) {
      noteNavTarget("a", href);
      expect(skewReloadTarget()).toBeNull();
    }
  });
});
