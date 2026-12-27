import { describe, expect, it } from "vitest";

import { FEATURE_CALLS } from "../model/prices";
import { cutsAsk, cutsDrafted, cutsNamed, EXTRA_CUTS_NAMED, MAX_CUTS_PER_RUN, OUTPUT_CEILING_TOKENS, OUTPUT_MARGIN, WORST_TOKENS_PER_CUT } from "./cuts-ask";

describe("the per-run cap", () => {
  it("is 20, derived from the cuts ceiling and the worst measured tokens per cut with the margin kept free", () => {
    expect(MAX_CUTS_PER_RUN).toBe(20);
    expect(MAX_CUTS_PER_RUN * WORST_TOKENS_PER_CUT).toBeLessThanOrEqual(OUTPUT_CEILING_TOKENS * (1 - OUTPUT_MARGIN));
    expect((MAX_CUTS_PER_RUN + 1) * WORST_TOKENS_PER_CUT).toBeGreaterThan(OUTPUT_CEILING_TOKENS * (1 - OUTPUT_MARGIN));
  });

  it("reads the ceiling the model call is actually held to", () => {
    expect(OUTPUT_CEILING_TOKENS).toBe(FEATURE_CALLS.proposed_cuts.maxTokens);
  });

  it("asks for the overage up to the cap, and nothing for a deck not over", () => {
    // Never cut a request short: the needed count rises with the cap, so a deck 18 over needs 18 from one run.
    expect([cutsAsk(-3), cutsAsk(0), cutsAsk(9), cutsAsk(15), cutsAsk(18), cutsAsk(20), cutsAsk(47)]).toEqual([0, 0, 9, 15, 18, 20, 20]);
  });

  it("names three more than the deck needs, held to the same cap, and nothing for a deck not over", () => {
    expect(EXTRA_CUTS_NAMED).toBe(3);
    expect([cutsNamed(-3), cutsNamed(0), cutsNamed(1), cutsNamed(3), cutsNamed(17), cutsNamed(18), cutsNamed(20), cutsNamed(47)]).toEqual([0, 0, 4, 6, 20, 20, 20, 20]);
  });

  it("asks the model for two more than it shows, held to the same cap", () => {
    expect([cutsDrafted(-3), cutsDrafted(0), cutsDrafted(1), cutsDrafted(5), cutsDrafted(16), cutsDrafted(47)]).toEqual([0, 0, 6, 10, 20, 20]);
  });

  it("never names fewer than the deck needs", () => {
    for (let over = 0; over <= 60; over++) expect(cutsNamed(over)).toBeGreaterThanOrEqual(cutsAsk(over));
  });
});
