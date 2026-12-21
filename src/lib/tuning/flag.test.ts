import { describe, expect, it } from "vitest";

import { HUB_TOOLS } from "./flag";

describe("the Tuning hub", () => {
  // No Tuning tool has a switch, and neither has the Analysis tab they mount on: all three are always listed, in the
  // hub's fixed order.
  it("lists all three tools, Mana Balance between the other two", () => {
    expect(HUB_TOOLS).toEqual(["suggested", "mana", "cuts"]);
  });
});
