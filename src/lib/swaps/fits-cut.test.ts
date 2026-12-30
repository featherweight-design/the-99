import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_VIEW } from "@/test/env-view";

import type { CutsResponse } from "../tuning/cuts-schema";
import { cutFacts } from "../tuning/cuts";
import { buildCutsPack } from "../tuning/cuts-evidence";
import { profile } from "../tuning/cuts-fixture";
import { CUTS_MAX_TOKENS, CUTS_MODEL, TUNING_EFFORT } from "../tuning/limits";

vi.mock("../../db", () => ({ db: {} }));
const reads = vi.hoisted(() => ({ cuts: vi.fn(), pack: vi.fn(), call: vi.fn(), look: vi.fn() }));
vi.mock("../decks/cuts-read", () => ({ readProposedCuts: reads.cuts }));
vi.mock("../decks/cuts-pack-read", async (orig) => ({ ...(await orig<typeof import("../decks/cuts-pack-read")>()), readCutsPack: reads.pack }));
vi.mock("../model/client", () => ({ callModel: reads.call }));
vi.mock("../tuning/second-look-read", () => ({ readLookCards: vi.fn() }));
vi.mock("../tuning/second-look", async (orig) => ({ ...(await orig<typeof import("../tuning/second-look")>()), prepareLook: reads.look }));

const { cuttable, fitsCutPrompt, readFitsCut, stubFitsCut } = await import("./fits-cut");

const facts = cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null, swap: true });
const inputs = { facts, head: { commanderOracleId: "cmd", partnerOracleId: null } };
const pack = { ...buildCutsPack({ facts, commanderName: "Gishath", keyCards: ["ramp1"], intent: null }), comboKept: ["bear0"], hitsKept: ["bear1"], focus: { names: ["Bears"], kept: ["bear2"] } };
const cut = (name: string, reason = "It does the least here."): CutsResponse["cuts"][number] => ({ name, reason, cites: [{ kind: "cost", mv: name.startsWith("ramp") ? 2 : 3 }] });
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const ok = (...names: string[]) => ({ ok: true, value: { cuts: names.map((n) => cut(n)) }, usage });
const card = { oracleId: "incoming", name: "Rampant Growth", typeLine: "Sorcery", text: "Search your library.", mv: 2 };
const onStep = vi.fn();
const ask = () => readFitsCut({ deckId: "d", userId: "u", env: ENV_VIEW, spareBasics: ["forest"], card, onStep });

beforeEach(() => {
  onStep.mockReset();
  reads.cuts.mockReset().mockResolvedValue(inputs);
  reads.pack.mockReset().mockResolvedValue({ pack, name: "Gishath" });
  reads.call.mockReset().mockResolvedValue(ok("bear5"));
  // No second look unless a test gives one.
  reads.look.mockReset().mockResolvedValue(null);
});

describe("fitsCutPrompt", () => {
  it("asks for one card and a spare, with the card coming in", async () => {
    const step = await fitsCutPrompt(inputs as never, card, ENV_VIEW);
    if (step === null || step === "tooBig") throw new Error("no prompt");
    expect(step.pack).toMatchObject({ named: 1, drafted: 2 });
    expect(step.user).toContain("Coming in: Rampant Growth");
  });

  it("has nothing to send for a deck whose every card is kept, and refuses one over the ceiling", async () => {
    reads.pack.mockResolvedValueOnce({ pack: { ...pack, keyCardIds: pack.cards.map((c) => c.oracleId) } });
    expect(await fitsCutPrompt(inputs as never, card, ENV_VIEW)).toBeNull();
    reads.pack.mockResolvedValueOnce({ pack: { ...pack, commander: "x".repeat(80_000) } });
    expect(await fitsCutPrompt(inputs as never, card, ENV_VIEW)).toBe("tooBig");
  });
});

describe("readFitsCut", () => {
  it("takes the first cut Proposed cuts would keep, from its own model, on the deck read with the basics it can spare", async () => {
    reads.call.mockResolvedValue(ok("ramp1", "bear0", "bear1", "bear2", "Rampant Growth", "bear7"));
    expect(await ask()).toEqual({ cut: { oracleId: "bear7", reason: "It does the least here." }, billed: [{ model: CUTS_MODEL, usage, step: "cut", effort: TUNING_EFFORT }] });
    expect(reads.cuts).toHaveBeenCalledWith("d", "u", ENV_VIEW, { spareBasics: ["forest"] });
    expect(reads.call.mock.calls[0][0]).toMatchObject({ model: CUTS_MODEL, maxTokens: CUTS_MAX_TOKENS });
  });

  it("takes the spare when the second look takes the first off, and bills the look", async () => {
    const facts = new Map(["bear5", "bear6"].map((n) => [n, { name: n }]));
    reads.look.mockResolvedValue({ system: "s", user: "u", facts });
    reads.call.mockResolvedValueOnce(ok("bear5", "bear6")).mockResolvedValueOnce({
      ok: true, usage, value: { out: [{ card: "bear5", gives: "sets it off", reason: "missed" }, { card: "bear6", gives: "nothing", reason: "nothing_to_miss" }], flags: [] },
    });
    const found = await ask();
    expect(found.billed.map((b) => b.step)).toEqual(["cut", "look"]);
    expect(found.cut?.oracleId).toBe("bear6");
    // The card coming in is there to be read, for a reason that measures the cut against it.
    expect(reads.look.mock.calls[0][0].deck).toContainEqual(card);
    expect(onStep.mock.calls).toEqual([["weighing"], ["checking"]]);
  });

  it("asks nothing for a deck that is gone", async () => {
    reads.cuts.mockResolvedValueOnce(null);
    expect(await ask()).toEqual({ cut: null, error: "noneMayGo", billed: [] });
    expect(reads.call).not.toHaveBeenCalled();
  });

  it("says why it found none, billed for what it used", async () => {
    reads.call.mockResolvedValueOnce({ ok: false, errorClass: "malformed", usage });
    expect(await ask()).toMatchObject({ cut: null, error: "malformed", billed: [{ usage }] });
    reads.call.mockResolvedValue(ok("ramp1"));
    const none = await ask();
    expect(none).toMatchObject({ cut: null, error: "ungrounded" });
    expect(none.billed.length).toBeGreaterThan(0);
  });
});

describe("stubFitsCut", () => {
  it("stands in without a call: the first nonbasic card that may go", async () => {
    const got = await stubFitsCut({ deckId: "d", userId: "u", env: ENV_VIEW, spareBasics: [], card });
    expect(got.cut?.oracleId).toBe(cuttable(pack).find((c) => c.name !== "Forest")!.oracleId);
    expect(reads.call).not.toHaveBeenCalled();
  });
});
