import { describe, expect, it } from "vitest";
import { sharedPathCalls } from "./shared-paths.mjs";

const named = (src: string) => sharedPathCalls(src).map((c: { text: string }) => c.text);

describe("sharedPathCalls", () => {
  it.each([
    ["Home", 'revalidatePath("/");', "/"],
    ["the deck list", 'revalidatePath("/decks");', "/decks"],
    ["every deck page, by pattern", 'revalidatePath("/decks/[id]", "page");', "/decks/[id]"],
    ["everything under it, by layout", "revalidatePath('/decks', 'layout');", "/decks"],
    ["a path held in a constant", 'const LIST = "/collection";\nrevalidatePath(LIST);', "/collection"],
  ])("reports %s", (_name, src, path) => {
    expect(named(src)).toEqual([path]);
  });

  it("reports an address it cannot read, rather than passing it", () => {
    expect(named("revalidatePath(pathFor(deck));")).toHaveLength(1);
    expect(named("for (const p of somePaths()) revalidatePath(p);")).toEqual(["p"]);
    expect(named("revalidatePath(`/commanders/${slug}`);")).toHaveLength(1);
  });

  it("allows one deck's own page, the pages read live, and pages with no saved list", () => {
    expect(named([
      "revalidatePath(`/decks/${deckId}`);",
      "for (const path of deckSurfaces(deckId)) revalidatePath(path);",
      'revalidatePath("/collection/wishlist");',
      'revalidatePath("/friends");',
      'revalidatePath("/admin", "layout");',
    ].join("\n"))).toEqual([]);
  });

  it("does not read a call quoted in a comment, and still gives the right line", () => {
    expect(sharedPathCalls('// revalidatePath("/decks")\n/* revalidatePath("/")\n */\nrevalidatePath("/decks");'))
      .toMatchObject([{ line: 4, text: "/decks" }]);
  });
});
