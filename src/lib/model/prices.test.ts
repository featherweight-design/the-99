import { describe, expect, it } from "vitest";

import { NOTE_INPUT_CEILING_TOKENS, NOTE_MAX_TOKENS, NOTE_MODEL } from "../guided/note-prompt";
import { INTAKE_MODEL, READ_JUDGE_MAX_TOKENS, READ_JUDGE_MODEL, READ_SHORTLIST_INPUT_TOKENS, READ_SHORTLIST_MAX_TOKENS, READ_SHORTLIST_MODEL } from "../intake/limits";
import { SYNOPSIS_MAX_TOKENS_V8 } from "../synopsis/limits";
import { SYNOPSIS_MODEL } from "../synopsis/model";
import { STUB_MODEL } from "../synopsis/stub";
import { CUTS_MAX_TOKENS, CUTS_MODEL, TUNING_MAX_TOKENS, TUNING_MODEL } from "../tuning/limits";
import { costMicroUsd, FEATURE_CALLS, featureWorstCaseMicroUsd, RATES, worstCaseMicroUsd, batchRates, batchCostMicroUsd } from "./prices";

const usage = (inputTokens: number, outputTokens: number, cacheReadTokens = 0, cacheWriteTokens = 0) =>
  ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });

describe("costMicroUsd", () => {
  it("prices input and output per million tokens, as micro-dollars per token", () => {
    // Sonnet 5, $2 / $10: 1,000 in and 500 out is $0.002 + $0.005.
    expect(costMicroUsd("claude-sonnet-5", usage(1_000, 500))).toBe(7_000);
    expect(costMicroUsd("claude-haiku-4-5", usage(1_000, 500))).toBe(3_500);
    expect(costMicroUsd("claude-opus-5", usage(1_000, 500))).toBe(17_500);
  });

  it("prices a cache read at a tenth of input and a cache write at 1.25x", () => {
    expect(costMicroUsd("claude-sonnet-5", usage(0, 0, 1_000, 0))).toBe(200);
    expect(costMicroUsd("claude-sonnet-5", usage(0, 0, 0, 1_000))).toBe(2_500);
  });

  it("rounds a fraction of a micro-dollar up, never down", () => {
    expect(costMicroUsd("claude-haiku-4-5", usage(0, 0, 1, 0))).toBe(1);
  });

  it("throws for a model it has no rate for, rather than pricing it at nothing", () => {
    expect(() => costMicroUsd("claude-imaginary-9", usage(1, 1))).toThrow(/no rate/);
  });

  it("prices the synopsis stub at nothing, because it makes no request", () => {
    expect(costMicroUsd(STUB_MODEL, usage(1_000, 1_000))).toBe(0);
  });

  it("has a rate for every model a feature selects", () => {
    for (const model of [TUNING_MODEL, CUTS_MODEL, SYNOPSIS_MODEL]) expect(RATES[model]).toBeDefined();
  });
});

describe("worstCaseMicroUsd", () => {
  it("is two attempts of the whole input ceiling and the whole reply", () => {
    expect(worstCaseMicroUsd("claude-sonnet-5", 12_000, 8_000)).toBe(2 * (12_000 * 2 + 8_000 * 10));
  });

  it("throws for an unknown model", () => {
    expect(() => worstCaseMicroUsd("nope", 1, 1)).toThrow();
  });
});

describe("FEATURE_CALLS", () => {
  it("prices each feature with its own model, ceiling and max_tokens", () => {
    expect(FEATURE_CALLS.tuning).toEqual({ model: TUNING_MODEL, inputCeilingTokens: 12_000, maxTokens: TUNING_MAX_TOKENS, callsPerWrite: 1 });
    // Measured, not provisional: the largest cuts request was 15,266 input tokens.
    // Its own output ceiling since small items G2 (20 named cuts): the reserve prices the call it makes.
    // Two asks, and one second look over the finished cuts.
    const look = { model: TUNING_MODEL, inputCeilingTokens: 23_000, maxTokens: 8_000 };
    const ask = { model: CUTS_MODEL, inputCeilingTokens: 24_000, maxTokens: CUTS_MAX_TOKENS };
    expect(FEATURE_CALLS.proposed_cuts).toEqual({ ...ask, callsPerWrite: 3, steps: [ask, ask, look] });
    expect(featureWorstCaseMicroUsd("proposed_cuts")).toBe(2 * 2 * (48_000 + 105_000) + 2 * (46_000 + 80_000));
    // Measured 63,360 input tokens at most on the eval (21 candidates), 4,257 output. Two attempts at
    // the ceiling sum past 100,000, so the higher card: 2 x (100,000 x $0.50 + 8,000 x $2.50) per million.
    // Then up to five cut steps, each two attempts under the 100,000 line: 5 x 2 x (24,000 x $0.10 + 10,500 x $0.50) per million.
    const read = { model: "claude-haiku-5-5", inputCeilingTokens: 100_000, maxTokens: 8_000 };
    const cut = { model: "claude-haiku-5-5", inputCeilingTokens: 24_000, maxTokens: 10_500 };
    expect(FEATURE_CALLS.fits_read).toEqual({ ...read, callsPerWrite: 6, steps: [read, cut, cut, cut, cut, cut] });
    expect(featureWorstCaseMicroUsd("fits_read")).toBe(140_000 + 76_500);
    // A retried read at the ceiling settles within it.
    const retried = costMicroUsd("claude-haiku-5-5", { inputTokens: 200_000, outputTokens: 16_000, cacheReadTokens: 0, cacheWriteTokens: 0 });
    expect(retried).toBeLessThanOrEqual(featureWorstCaseMicroUsd("fits_read"));
    const write = { model: SYNOPSIS_MODEL, inputCeilingTokens: 24_000, maxTokens: SYNOPSIS_MAX_TOKENS_V8 };
    expect(FEATURE_CALLS.synopsis).toEqual({ ...write, callsPerWrite: 3, steps: [write, write, { ...write, maxTokens: 8_000 }] });
    // $0.208 at today's Sonnet 5 and an 8,000-token ceiling; $1.088 for the synopsis, whose one
    // write can make the plan's second try (8,000 tokens) and two calls (the first answer and its repair) at Sonnet 5.5's 16,000-token
    // ceiling each, at the same $2 / $10 rate (it was $0.312 at contract 7's 3,000, $0.372 at
    // contract 8's first 4,500 and $0.432 at 6,000).
    expect(featureWorstCaseMicroUsd("tuning")).toBe(208_000);
    expect(featureWorstCaseMicroUsd("synopsis")).toBe(832_000 + 256_000);
    // Suggested changes v2 (plan 2026-10-27, P1): four streamed calls at N=15's ceiling, each both attempts at 37,000 input
    // and 17,800 reply tokens on Sonnet 5.5, each priced as a cache write: 4 x 2 x (37,000 x 1.25 x $2 + 17,800 x $10) = $2.164;
    // and the why call (`v2/why.ts`), which sends no cached prefix, both attempts at 6,000 input and 1,500 reply tokens:
    // 2 x (6,000 x $2 + 1,500 x $10) = $0.054. Total $2.218. v10's `tuning` stays $0.208.
    expect(FEATURE_CALLS.suggested_changes_v2.steps).toEqual([
      ...Array.from({ length: 4 }, () => ({ model: TUNING_MODEL, inputCeilingTokens: 37_000, maxTokens: 17_800, cacheWrite: true })),
      { model: TUNING_MODEL, inputCeilingTokens: 6_000, maxTokens: 1_500 },
      ...Array.from({ length: 4 }, () => look),
    ]);
    // The four list calls and the why, 2,218,000, and four second looks at 252,000.
    expect(featureWorstCaseMicroUsd("suggested_changes_v2")).toBe(2_218_000 + 4 * 252_000);
    // Upgrade this precon (research 2026-11-10): the first call and ONE repair, each at 24,000 input tokens on Sonnet 5.5
    // ($2 in, $10 out) with 5,000 and 2,000 reply tokens, both attempts of each: 2 x (48,000 + 50,000) + 2 x (48,000 + 20,000).
    // No Overview at Start (Hugh, 2026-11-21): the run's worst case is these two steps alone, $0.332.
    expect(FEATURE_CALLS.precon_upgrade.callsPerWrite).toBe(2);
    expect(FEATURE_CALLS.precon_upgrade.steps).toEqual([
      { model: TUNING_MODEL, inputCeilingTokens: 24_000, maxTokens: 5_000 },
      { model: TUNING_MODEL, inputCeilingTokens: 24_000, maxTokens: 2_000 },
    ]);
    expect(featureWorstCaseMicroUsd("precon_upgrade")).toBe(2 * (48_000 + 50_000) + 2 * (48_000 + 20_000));
    // Guided build runs the same steps over a deck of the player's own, no Overview written for it: written out in
    // FEATURE_CALLS, so this holds it to Upgrade's figure rather than an alias.
    // The run is Upgrade's two steps plus the note-to-themes call (PR 4), priced on its own model.
    expect(FEATURE_CALLS.guided_build.steps).toEqual([...FEATURE_CALLS.precon_upgrade.steps!, { model: NOTE_MODEL, inputCeilingTokens: NOTE_INPUT_CEILING_TOKENS, maxTokens: NOTE_MAX_TOKENS }]);
    expect(featureWorstCaseMicroUsd("guided_build")).toBe(featureWorstCaseMicroUsd("precon_upgrade") + worstCaseMicroUsd(NOTE_MODEL, NOTE_INPUT_CEILING_TOKENS, NOTE_MAX_TOKENS));
    expect(featureWorstCaseMicroUsd("guided_build", STUB_MODEL)).toBe(0);
    // The read: two steps under one reservation (rework plan, 2026-10-11). The shortlist's two
    // calls on Haiku 5.5, each on the >100K card because both attempts settle as one prompt:
    // 2 x 2 x (95,000 x $0.50 + 4,000 x $2.50) = $0.230. The judgement on Sonnet 5.5:
    // 2 x (30,000 x $2 + 12,000 x $10) = $0.360. $0.590 in all.
    expect(FEATURE_CALLS.intake.steps).toEqual([
      { model: READ_SHORTLIST_MODEL, inputCeilingTokens: READ_SHORTLIST_INPUT_TOKENS, maxTokens: READ_SHORTLIST_MAX_TOKENS },
      { model: READ_SHORTLIST_MODEL, inputCeilingTokens: READ_SHORTLIST_INPUT_TOKENS, maxTokens: READ_SHORTLIST_MAX_TOKENS },
      { model: READ_JUDGE_MODEL, inputCeilingTokens: 30_000, maxTokens: READ_JUDGE_MAX_TOKENS },
    ]);
    expect(featureWorstCaseMicroUsd("intake")).toBe(590_000);
    // Whatever model the row recorded, the steps price it; only the stub costs nothing.
    expect(featureWorstCaseMicroUsd("intake", INTAKE_MODEL)).toBe(590_000);
  });

  it("prices Haiku 5.5 on the card its prompt's length picks", () => {
    const u = (inputTokens: number) => ({ inputTokens, outputTokens: 1_000, cacheReadTokens: 0, cacheWriteTokens: 0 });
    // Up to 100K: $0.10 / $0.50. Above: $0.50 / $2.50.
    expect(costMicroUsd("claude-haiku-5-5", u(100_000))).toBe(10_500);
    expect(costMicroUsd("claude-haiku-5-5", u(100_001))).toBe(Math.ceil(100_001 * 0.5 + 2_500));
    // A cached prompt is still the prompt: 150K read from the cache is on the dearer card, at 0.1x.
    expect(costMicroUsd("claude-haiku-5-5", { inputTokens: 1_000, outputTokens: 0, cacheReadTokens: 150_000, cacheWriteTokens: 0 })).toBe(Math.ceil((1_000 + 15_000) * 0.5));
  });

  it("prices a cache-writing call's input at the write rate", () => {
    expect(worstCaseMicroUsd("claude-sonnet-5-5", 1_000, 0, { cacheWrite: true })).toBe(2 * 1_250 * 2);
    expect(worstCaseMicroUsd("claude-sonnet-5-5", 1_000, 0)).toBe(2 * 1_000 * 2);
  });

  it("has a rate for every feature's model, so no reservation can be priced at nothing", () => {
    for (const call of Object.values(FEATURE_CALLS)) {
      expect(RATES[call.model]).toBeDefined();
      for (const step of call.steps ?? []) expect(RATES[step.model]).toBeDefined();
    }
  });

  it("prices a reservation at the model it recorded, falling back to the feature's", () => {
    expect(featureWorstCaseMicroUsd("tuning", "claude-opus-5")).toBe(2 * (12_000 * 5 + TUNING_MAX_TOKENS * 25));
    expect(featureWorstCaseMicroUsd("tuning", null)).toBe(featureWorstCaseMicroUsd("tuning"));
  });
});

describe("batch pricing", () => {
  it("prices a dated snapshot id, as the label job stores it, on its base model's card", () => {
    expect(batchRates("claude-haiku-4-5-20251001")).toEqual(batchRates("claude-haiku-4-5"));
    const t = { inTokens: 1_000_000, outTokens: 1_000_000, cacheWriteTokens: 0, cacheReadTokens: 0 };
    expect(batchCostMicroUsd("claude-haiku-4-5-20251001", t)).toBe(batchCostMicroUsd("claude-haiku-4-5", t));
  });

  it("refuses a model with a rate step, whose summed batch meters no one card can price", () => {
    expect(() => batchRates("claude-haiku-5-5")).toThrow(/rate step/);
  });

  it("still refuses a model it has no rate for", () => {
    expect(() => batchRates("claude-unknown-1")).toThrow(/no rate/);
  });
});
