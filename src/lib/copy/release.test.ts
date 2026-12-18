import { describe, expect, it } from "vitest";
import { releaseCopy, smallNumber } from "./release";

describe("release copy (Set release R9, R11)", () => {
  it("spells small counts and keeps larger ones as digits", () => {
    expect([smallNumber(1), smallNumber(4), smallNumber(10), smallNumber(12)]).toEqual(["one", "four", "ten", "12"]);
  });

  it("names the reader's fitting decks and the Commander decks on Home", () => {
    expect(releaseCopy.home.line(4, 4)).toBe("New cards in the colours of four of your decks, four Commander decks and the story.");
    expect(releaseCopy.home.line(1, 1)).toBe("New cards in the colours of one of your decks, one Commander deck and the story.");
    expect(releaseCopy.home.line(0, 4)).toBe("Four Commander decks, and the story.");
    expect(releaseCopy.home.line(undefined, 0)).toBe("New cards, and the story.");
  });

  it("words the push the same way, with the no-deck body R11 draws", () => {
    expect(releaseCopy.push.body(4, 4)).toBe("New cards in the colours of four of your decks, and four Commander decks.");
    expect(releaseCopy.push.body(0, 4)).toBe("Four new Commander decks, and the story.");
    expect(releaseCopy.push.title("Nauctis: The Sunken Realm")).toBe("Nauctis: The Sunken Realm is out");
  });

  it("names the precons and how many come as a Premium edition", () => {
    expect(releaseCopy.precons.line(4, 4)).toBe("Four decks, each with a Premium edition.");
    expect(releaseCopy.precons.line(4, 1)).toBe("Four decks, one with a Premium edition.");
    expect(releaseCopy.precons.line(4, 0)).toBe("Four decks.");
    expect(releaseCopy.precons.line(1, 1)).toBe("One deck, with a Premium edition.");
  });
});
