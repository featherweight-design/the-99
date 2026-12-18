import { describe, expect, it } from "vitest";
import { guessSet } from "./story-match";

const SETS = [
  { code: "neo", name: "Kamigawa: Neon Dynasty" },
  { code: "ktb", name: "Kamigawa: Titanbreach" },
  { code: "sos", name: "Secrets of Strixhaven" },
  { code: "stx", name: "Strixhaven: School of Mages" },
  { code: "m", name: "Mh" },
];

describe("guessSet", () => {
  it("picks the set a post title names", () => {
    expect(guessSet("Kamigawa: Titanbreach | Episode 1", SETS)).toBe("ktb");
    expect(guessSet("Planeswalker’s Guide to Secrets of Strixhaven", SETS)).toBe("sos");
  });
  it("prefers the longest name the title holds, ignoring case", () => {
    expect(guessSet("SECRETS OF STRIXHAVEN: THE LEGENDS", [...SETS, { code: "x", name: "Secrets" }])).toBe("sos");
    expect(guessSet("Strixhaven: School of Mages, revisited", [...SETS, { code: "y", name: "Strixhaven" }])).toBe("stx");
  });
  it("guesses nothing when no set fits, and ignores names under four letters", () => {
    expect(guessSet("Tales of the Multiverse", SETS)).toBeNull();
    expect(guessSet("Mh notes", SETS)).toBeNull();
  });
});
