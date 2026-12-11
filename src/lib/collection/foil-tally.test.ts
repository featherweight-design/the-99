import { describe, expect, it } from "vitest";

import { foilCountsOf, foilTallyOf, foilTallyOfCounts, foilTallyOfHeld } from "./foil-tally";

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

describe("foilCountsOf", () => {
  it("sums foil and etched copies over every printing, and leaves a key out at 0", () => {
    expect(foilCountsOf([{ finishes: { nonfoil: 2 } }])).toEqual({});
    expect(foilCountsOf([{ finishes: { nonfoil: 1, foil: 1 } }, { finishes: { etched: 2, foil: 1 } }])).toEqual({ foilCopies: 4, foilEtched: 2 });
  });
});

describe("foilTallyOfCounts", () => {
  it("is foilTallyOf with no art rule: card details names a part-foil stack whether or not the picture loaded", () => {
    expect(foilTallyOfCounts({ quantity: 3, foilCopies: 1 })).toEqual({ finish: "foil", part: { n: 1, of: 3 } });
    expect(foilTallyOfCounts({ quantity: 2 })).toBeUndefined();
  });
});

describe("foilTallyOfHeld", () => {
  it("is the tally of a card's printings, as card details reads it", () => {
    expect(foilTallyOfHeld({ quantity: 3, printings: [{ finishes: { nonfoil: 2 } }, { finishes: { foil: 1 } }] })).toEqual({ finish: "foil", part: { n: 1, of: 3 } });
  });

  it("counts a token's foil copies on no printing, as the Collection row does", () => {
    expect(foilTallyOfHeld({ quantity: 4, printings: [{ finishes: {} }], unnamedFoil: 1 })).toEqual({ finish: "foil", part: { n: 1, of: 4 } });
    expect(foilTallyOfHeld({ quantity: 3, printings: [{ finishes: { nonfoil: 1, foil: 1 } }], unnamedFoil: 1 })).toEqual({ finish: "foil", part: { n: 2, of: 3 } });
    expect(foilTallyOfHeld({ quantity: 2, printings: [], unnamedFoil: 2 })).toEqual({ finish: "foil" });
  });
});
