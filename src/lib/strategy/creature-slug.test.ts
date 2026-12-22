import { describe, expect, it } from "vitest";

import { isCreatureSlug } from "./creature-slug";

describe("isCreatureSlug", () => {
  it("knows a creature type's plural and no other theme word", () => {
    for (const slug of ["elves", "dragons", "zombies", "faeries", "allies", "merfolk"]) expect(isCreatureSlug(slug), slug).toBe(true);
    for (const slug of ["aristocrats", "stompy", "infect", "storm", "lands-matter"]) expect(isCreatureSlug(slug), slug).toBe(false);
  });
});
