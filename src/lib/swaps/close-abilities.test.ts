import { describe, expect, it } from "vitest";

import { mendAbility } from "./close-abilities";

const yuriko = { keywords: ["Commander ninjutsu"], oracleText: "Commander ninjutsu {U}{B}" };
const ninja = { keywords: ["Ninjutsu"], oracleText: "Ninjutsu {1}{U}" };

describe("mendAbility", () => {
  it("gives the deck's Ninjas the ninjutsu they have, not their commander's", () => {
    expect(mendAbility("Your Ninjas enter by commander ninjutsu without being cast.", [], [yuriko, ninja])).toBe("Your Ninjas enter by ninjutsu without being cast.");
  });
  it("leaves it to the card that has it, named or spoken of as the commander", () => {
    const own = " enters by commander ninjutsu, past the tax.";
    expect(mendAbility(own, [yuriko], [yuriko, ninja])).toBe(own);
    const spoken = "Your commander's commander ninjutsu is not casting.";
    expect(mendAbility(spoken, [], [yuriko, ninja])).toBe(spoken);
  });
  it("is null when the commander's own ability is said to move other creatures", () => {
    expect(mendAbility("Commander ninjutsu on  puts Ninjas onto the battlefield uncast.", [yuriko], [yuriko, ninja])).toBeNull();
    const own = "Commander ninjutsu puts your commander in uncast, and ninjutsu does the same for your Ninjas.";
    expect(mendAbility(own, [yuriko], [yuriko, ninja])).toBe(own);
  });
  it("is null when no card of the deck has either, and leaves any other sentence alone", () => {
    expect(mendAbility("Your creatures enter by commander ninjutsu.", [], [{ keywords: ["Flying"] }])).toBeNull();
    expect(mendAbility("Your creatures enter by commander ninjutsu.", [], [yuriko])).toBeNull();
    expect(mendAbility("Your Ninjas enter by ninjutsu.", [], [yuriko, ninja])).toBe("Your Ninjas enter by ninjutsu.");
  });
});
