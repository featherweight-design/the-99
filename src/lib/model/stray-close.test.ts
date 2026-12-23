import { describe, expect, it } from "vitest";

import { withoutStrayClose } from "./stray-close";

describe("withoutStrayClose", () => {
  it.each([
    ["Adds a steady damage source.}", "Adds a steady damage source."],
    ['Drains each opponent."}]', "Drains each opponent."],
    ["Costs only {B/R}}", "Costs only {B/R}"],
    ["}", ""],
  ])("drops the close from %s", (raw, clean) => expect(withoutStrayClose(raw)).toBe(clean));

  it.each(["Lets you cast it for {B/R}", "Wins with [[Devoted Druid]]", 'Says "draw a card"', "Plain words."])("keeps %s as written", (s) => expect(withoutStrayClose(s)).toBe(s));
});
