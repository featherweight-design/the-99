import { describe, expect, it } from "vitest";
import { readDeckLink } from "./deck-link";

describe("readDeckLink", () => {
  it.each([
    "https://archidekt.com/decks/123456",
    " archidekt.com/decks/123456/father_and_son ",
    "http://www.archidekt.com/decks/123456?x=1",
    "https://ARCHIDEKT.com/decks/123456#top",
  ])("reads %s as deck 123456", (text) => {
    expect(readDeckLink(text)).toEqual({ kind: "archidekt", deckId: "123456" });
  });

  it("names a Moxfield address", () => {
    expect(readDeckLink("https://www.moxfield.com/decks/abc")).toEqual({ kind: "moxfield" });
  });

  it.each([
    "",
    "1 Sol Ring",
    "https://archidekt.com/",
    "https://archidekt.com/folders/123",
    "https://archidekt.com.example.com/decks/123",
    "https://example.com/archidekt.com/decks/123",
    "https://archidekt.com@example.com/decks/123",
    "https://archidekt.com/decks/1234567890123",
    "https://archidekt.com/decks/123\n1 Sol Ring",
  ])("reads %j as neither", (text) => {
    expect(readDeckLink(text)).toEqual({ kind: "other" });
  });
});
