import { describe, expect, it } from "vitest";
import { playerWords } from "./words";

describe("playerWords", () => {
  it("reads the note over the tagline, and the tagline while there is no note", () => {
    expect(playerWords({ winNote: "They fight each other.", intent: "This deck rocks!" })).toBe("They fight each other.");
    expect(playerWords({ winNote: null, intent: "Big fliers." })).toBe("Big fliers.");
    expect(playerWords({ winNote: "  ", intent: "Big fliers." })).toBe("Big fliers.");
    expect(playerWords({ winNote: null, intent: null })).toBeNull();
  });
});
