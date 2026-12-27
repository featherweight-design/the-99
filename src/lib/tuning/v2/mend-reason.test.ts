import { describe, expect, it } from "vitest";
import { mendReason } from "./mend-reason";

const breaks = (text: string) => /BAD/.test(text);
const GOOD = "It deals 2 damage to each opponent every turn.";

describe("mendReason", () => {
  it("returns a sound reason as it is", () => expect(mendReason("Cheap.", breaks)).toBe("Cheap."));

  it("takes out only the sentence that breaks the rule, wherever it stands", () => {
    expect(mendReason(`BAD claim. ${GOOD}`, breaks)).toBe(GOOD);
    expect(mendReason(`${GOOD} BAD claim.`, breaks)).toBe(GOOD);
  });

  it("takes a sentence that leans on the one it lost", () => {
    expect(mendReason(`${GOOD} BAD claim. That makes it a finisher. It also blocks.`, breaks)).toBe(`${GOOD} It also blocks.`);
  });

  it("is null when nothing worth reading is left", () => {
    expect(mendReason("BAD claim.", breaks)).toBeNull();
    expect(mendReason("BAD claim. It is cheap.", breaks)).toBeNull();
  });
});
