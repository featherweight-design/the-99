import { describe, expect, it } from "vitest";

import { foilTallyOf } from "./foil-tally";

const art = "https://cards.example/t.jpg";

describe("foilTallyOf", () => {
  it("says nothing for a card with no foil copy, or no art", () => {
    expect(foilTallyOf({ quantity: 2, imageUri: art })).toBeUndefined();
    expect(foilTallyOf({ quantity: 2, imageUri: null, foilCopies: 2 })).toBeUndefined();
  });
  it("is the glint alone when every copy is foil, and etched when every foil copy is", () => {
    expect(foilTallyOf({ quantity: 2, imageUri: art, foilCopies: 2 })).toEqual({ finish: "foil" });
    expect(foilTallyOf({ quantity: 2, imageUri: art, foilCopies: 2, foilEtched: 2 })).toEqual({ finish: "etched" });
  });
  it("counts the foil copies when only some are, across printings", () => {
    expect(foilTallyOf({ quantity: 2, imageUri: art, foilCopies: 1 })).toEqual({ finish: "foil", part: { n: 1, of: 2 } });
    expect(foilTallyOf({ quantity: 3, imageUri: art, foilCopies: 2, foilEtched: 2 })).toEqual({ finish: "etched", part: { n: 2, of: 3 } });
    // Foil and etched mixed: the words say foil.
    expect(foilTallyOf({ quantity: 4, imageUri: art, foilCopies: 3, foilEtched: 1 })).toEqual({ finish: "foil", part: { n: 3, of: 4 } });
  });
  it("falls back to the drawn printing's finish when the payload carries no count", () => {
    expect(foilTallyOf({ quantity: 2, imageUri: art, foil: "etched" })).toEqual({ finish: "etched" });
  });
});
