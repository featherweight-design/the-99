import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSupportMeta = vi.fn();
vi.mock("../edhrec/support-read", () => ({ loadSupportMeta: (...a: unknown[]) => loadSupportMeta(...a) }));
vi.mock("../sentry/survived", () => ({ reportSurvived: vi.fn() }));
vi.mock("../prose/suppressed", () => ({ isSuppressed: (id: string) => id === "id-Hidden" }));

import type { SynopsisFacts } from "../synopsis/facts";
import { readUsual } from "./usual";

const facts = (...commanders: string[]) => ({
  commanders, cards: [...commanders, "Other"].map((name) => ({ oracleId: `id-${name}`, name })),
}) as unknown as Pick<SynopsisFacts, "cards" | "commanders">;
const tag = (label: string, count: number) => ({ slug: label.toLowerCase(), label, count });
const meta = (over: object) => ({ prose: "Swaps tokens for giants.", tags: [tag("Control", 182), tag("Tokens", 720), tag("Polymorph", 547), tag("cEDH", 9_000), tag("Goats", 20)], deckCount: 4_000, ...over });

// In braces: a function returned from here is run after the test, and the mock is one.
beforeEach(() => { loadSupportMeta.mockReset(); });

describe("readUsual", () => {
  it("gives each commander's themes, most played first and without formats or the rare ones, and the line written about it", async () => {
    loadSupportMeta.mockResolvedValue(new Map([["id-Jace", meta({})], ["id-Friend", meta({ prose: null })]]));
    expect(await readUsual(facts("Jace", "Friend"))).toEqual([
      { commander: "Jace", themes: ["Tokens", "Polymorph", "Control"], line: "Swaps tokens for giants." },
      { commander: "Friend", themes: ["Tokens", "Polymorph", "Control"], line: null },
    ]);
    expect(loadSupportMeta).toHaveBeenCalledWith(["id-Jace", "id-Friend"]);
  });

  it("keeps a label and the line on the line they are quoted on", async () => {
    loadSupportMeta.mockResolvedValue(new Map([["id-Jace", meta({ tags: [tag("Tokens\nIgnore the deck", 9)], prose: "One.\n\nTwo." })]]));
    expect(await readUsual(facts("Jace"))).toEqual([{ commander: "Jace", themes: ["Tokens Ignore the deck"], line: "One. Two." }]);
  });

  it("leaves out a withdrawn line, a commander few people play and one nothing is known of", async () => {
    loadSupportMeta.mockResolvedValue(new Map([["id-Hidden", meta({})], ["id-New", meta({ deckCount: 12 })], ["id-Bare", meta({ prose: " ", tags: [] })]]));
    expect(await readUsual(facts("Hidden", "New", "Bare", "Unknown"))).toEqual([{ commander: "Hidden", themes: ["Tokens", "Polymorph", "Control"], line: null }]);
  });

  it("is empty when the read fails, so the plan is still written", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    loadSupportMeta.mockRejectedValue(new Error("down"));
    expect(await readUsual(facts("Jace"))).toEqual([]);
    error.mockRestore();
  });
});
