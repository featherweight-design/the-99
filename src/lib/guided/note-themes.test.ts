import { describe, expect, it } from "vitest";

import { formatTag } from "../decks/notes-body";
import { creatureTypesNamed, isOfTypes, NOTE_TYPES_MAX } from "./note-themes";

const ID = "00000000-0000-4000-8000-000000000001";

describe("creatureTypesNamed", () => {
  it("finds a type by its singular or plural word, in the order the note names them", () => {
    expect(creatureTypesNamed("I want a Shark deck")).toEqual(["Shark"]);
    expect(creatureTypesNamed("lots of sharks, please!")).toEqual(["Shark"]);
    expect(creatureTypesNamed("elves and then dragons")).toEqual(["Elf", "Dragon"]);
    expect(creatureTypesNamed("a Time Lords build")).toContain("Time Lord");
  });
  it("names at most NOTE_TYPES_MAX types", () => {
    expect(creatureTypesNamed("elves dragons sharks goblins")).toHaveLength(NOTE_TYPES_MAX);
  });
  it("reads only words the player typed, not a tagged card's name", () => {
    expect(creatureTypesNamed(`like ${formatTag(ID, "Cat Burglar")} please`)).toEqual([]);
    expect(creatureTypesNamed(`more like ${formatTag(ID, "Shark Typhoon")} but with cats`)).toEqual(["Cat"]);
  });
  it("skips a type the note turns down", () => {
    expect(creatureTypesNamed("no sharks, more elves")).toEqual(["Elf"]);
    expect(creatureTypesNamed("without dragons")).toEqual([]);
  });
  it("names an everyday-word type only when the note says it means a deck of them", () => {
    expect(creatureTypesNamed("a wall of removal")).toEqual([]);
    expect(creatureTypesNamed("a wall deck")).toEqual(["Wall"]);
  });
  it("finds nothing in a note with no type, a blank one, or a partial word", () => {
    expect(creatureTypesNamed("lots of card draw and ramp")).toEqual([]);
    expect(creatureTypesNamed("")).toEqual([]);
    expect(creatureTypesNamed(null)).toEqual([]);
    expect(creatureTypesNamed("sharkskin")).toEqual([]);
  });
});

describe("isOfTypes", () => {
  const shark = { typeLine: "Creature — Shark", keywords: [] };
  it("matches a creature of a named type on its front face", () => {
    expect(isOfTypes(shark, ["Shark"])).toBe(true);
    expect(isOfTypes({ typeLine: "Creature — Shark Fish // Instant", keywords: [] }, ["Fish"])).toBe(true);
    expect(isOfTypes(shark, ["Elf"])).toBe(false);
    expect(isOfTypes(shark, [])).toBe(false);
  });
  it("counts a Changeling and a Kindred card, and not a non-creature that mentions the type", () => {
    expect(isOfTypes({ typeLine: "Creature — Shapeshifter", keywords: ["Changeling"] }, ["Shark"])).toBe(true);
    expect(isOfTypes({ typeLine: "Kindred Sorcery — Shark", keywords: [] }, ["Shark"])).toBe(true);
    expect(isOfTypes({ typeLine: "Instant", keywords: [] }, ["Shark"])).toBe(false);
  });
});
