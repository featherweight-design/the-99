import { describe, expect, it } from "vitest";
import { checkPiece, freeSlug, normalizePiece, paragraphs, readMinutes, readiness, slugify, wordCount, type PieceInput } from "./piece-rule";

const base: PieceInput = {
  arcId: "back-to-strixhaven", week: 1, scryfallId: null, title: "", hook: "", writer: "", body: "", artNote: "", sources: [],
};
const source = { title: "The Legends of Secrets of Strixhaven", by: "Wizards", url: "https://magic.wizards.com/en/news/magic-story/x", kind: "read" as const };

describe("piece rules", () => {
  it("normalises the body to paragraphs one blank line apart", () => {
    expect(normalizePiece({ ...base, body: "  One.\r\n\r\n\r\nTwo\nlines.  \n \nThree " }).body).toBe("One.\n\nTwo\nlines.\n\nThree");
    expect(paragraphs("a\n\n\nb")).toEqual(["a", "b"]);
  });

  it("counts words and reading time", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount(" two  words ")).toBe(2);
    expect(readMinutes("word ".repeat(10))).toBe(1);
    expect(readMinutes("word ".repeat(500))).toBe(3);
  });

  it("refuses an unknown arc, a week past the arc, and an over-long title", () => {
    expect(checkPiece(base)).toBeNull();
    expect(checkPiece({ ...base, arcId: "nope" })).toBe("arc");
    expect(checkPiece({ ...base, week: 6 })).toBe("week");
    expect(checkPiece({ ...base, week: 0 })).toBe("week");
    expect(checkPiece({ ...base, title: "x".repeat(71) })).toBe("title");
    expect(checkPiece({ ...base, title: "x".repeat(70) })).toBeNull();
    expect(checkPiece({ ...base, scryfallId: "not-a-uuid" })).toBe("card");
  });

  it("takes only https sources with a title", () => {
    expect(checkPiece({ ...base, sources: [source] })).toBeNull();
    expect(checkPiece({ ...base, sources: [{ ...source, url: "http://magic.wizards.com" }] })).toBe("source");
    expect(checkPiece({ ...base, sources: [{ ...source, url: "javascript:alert(1)" }] })).toBe("source");
    expect(checkPiece({ ...base, sources: [{ ...source, title: "" }] })).toBe("source");
  });

  it("lists what a piece lacks before scheduling, in the checklist's order", () => {
    expect(readiness(base).filter((c) => !c.ok).map((c) => c.key)).toEqual(["title", "hook", "card", "story", "writer", "source"]);
    const done = { ...base, title: "t", hook: "h", scryfallId: "00000000-0000-0000-0000-000000000000", body: "b", writer: "w", sources: [source] };
    expect(readiness(done).every((c) => c.ok)).toBe(true);
  });

  it("slugs a title and finds a free one", () => {
    expect(slugify("Rootha is still chasing the moment")).toBe("rootha-is-still-chasing-the-moment");
    expect(slugify("Dina’s bog & Zimone’s questions")).toBe("dinas-bog-and-zimones-questions");
    expect(slugify("¿¡!")).toBe("piece");
    expect(slugify("Æther and the Ørder")).toBe("aether-and-the-order");
    expect(slugify("a".repeat(80)).length).toBe(60);
    expect(freeSlug("x", new Set(["x", "x-2"]))).toBe("x-3");
    expect(freeSlug("y", new Set(["x"]))).toBe("y");
  });
});
