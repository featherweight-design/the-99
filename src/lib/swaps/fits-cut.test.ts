import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_VIEW } from "@/test/env-view";

import type { CutsResponse } from "../tuning/cuts-schema";
import { cutFacts } from "../tuning/cuts";
import { buildCutsPack } from "../tuning/cuts-evidence";
import { profile } from "../tuning/cuts-fixture";
import { CUTS_MAX_TOKENS } from "../tuning/limits";
import { FITS_CUT_DEADLINE_MS, FITS_READ_EFFORT, FITS_READ_MODEL } from "./fits-read-limits";
import { STUB_MODEL } from "./fits-read-stub";

vi.mock("../../db", () => ({ db: {} }));
const reads = vi.hoisted(() => ({ cuts: vi.fn(), pack: vi.fn(), call: vi.fn() }));
vi.mock("../decks/cuts-read", () => ({ readProposedCuts: reads.cuts }));
vi.mock("../decks/cuts-pack-read", async (orig) => ({ ...(await orig<typeof import("../decks/cuts-pack-read")>()), readCutsPack: reads.pack }));
vi.mock("../model/client", () => ({ callModel: reads.call }));

const { chosenCut, cuttable, readFitsCut } = await import("./fits-cut");

const facts = cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null, swap: true });
const pack = { ...buildCutsPack({ facts, commanderName: "Gishath", keyCards: ["ramp1"], intent: null }), comboKept: ["bear0"], hitsKept: ["bear1"], focus: { names: ["Bears"], kept: ["bear2"] } };
const cut = (name: string, reason = "It does the least here."): CutsResponse["cuts"][number] => ({ name, reason, cites: [{ kind: "cost", mv: name.startsWith("ramp") ? 2 : 3 }] });
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const ask = (over: { model?: string; left?: () => number } = {}) => readFitsCut({
  deckId: "d", userId: "u", env: ENV_VIEW, spareBasics: ["forest"], model: FITS_READ_MODEL, left: () => 100_000,
  card: { name: "Rampant Growth", typeLine: "Sorcery", oracleText: "Search your library.", mv: 2 }, ...over,
});

beforeEach(() => {
  reads.cuts.mockReset().mockResolvedValue({});
  reads.pack.mockReset().mockResolvedValue({ pack, name: "Gishath" });
  reads.call.mockReset().mockResolvedValue({ ok: true, value: { cuts: [cut("bear5")] }, usage });
});

describe("chosenCut", () => {
  it("is the first cut Proposed cuts would keep: past a Key card, a combo piece, a revealed hit, a focus card and a card not in the deck", () => {
    expect(chosenCut({ cuts: ["ramp1", "bear0", "bear1", "bear2", "Rampant Growth", "bear7", "bear8"].map((n) => cut(n)) }, pack)).toBe("bear7");
  });

  it("takes a cut whose reason holds before an earlier one whose reason was withheld, and that one when no reason holds", () => {
    const wrong = { ...cut("bear7", "It costs nine mana."), cites: [{ kind: "cost" as const, mv: 9 }] };
    expect(chosenCut({ cuts: [wrong, cut("bear8")] }, pack)).toBe("bear8");
    expect(chosenCut({ cuts: [wrong] }, pack)).toBe("bear7");
    expect(chosenCut({ cuts: [cut("ramp1")] }, pack)).toBeNull();
  });
});

describe("readFitsCut", () => {
  it("reads the deck as a swap with the basics it can spare, and asks the read's model with Proposed cuts' reply ceiling", async () => {
    expect(await ask()).toEqual({ cut: "bear5", billed: { model: FITS_READ_MODEL, usage, step: "cut", effort: FITS_READ_EFFORT } });
    expect(reads.cuts).toHaveBeenCalledWith("d", "u", ENV_VIEW, { spareBasics: ["forest"] });
    const [req] = reads.call.mock.calls[0];
    expect(req).toMatchObject({ model: FITS_READ_MODEL, maxTokens: CUTS_MAX_TOKENS, deadlineMs: FITS_CUT_DEADLINE_MS });
    expect(req.user).toContain("Coming in: Rampant Growth");
  });

  it("asks nothing for a deck that is gone, holds no card that may go, or, a failure, is over the input ceiling", async () => {
    reads.cuts.mockResolvedValueOnce(null);
    expect(await ask()).toEqual({ cut: null });
    reads.pack.mockResolvedValueOnce({ pack: { ...pack, keyCardIds: pack.cards.map((c) => c.oracleId) } });
    expect(await ask()).toEqual({ cut: null });
    reads.pack.mockResolvedValueOnce({ pack: { ...pack, commander: "x".repeat(80_000) } });
    expect(await ask()).toEqual({ cut: null, error: "ungrounded" });
    expect(reads.call).not.toHaveBeenCalled();
  });

  it("says why it found none: no time left, a failed call, or no cut that passed, each billed for what it used", async () => {
    expect(await ask({ left: () => 5_000 })).toEqual({ cut: null, error: "timeout" });
    expect(reads.call).not.toHaveBeenCalled();
    reads.call.mockResolvedValueOnce({ ok: false, errorClass: "malformed", usage });
    expect(await ask()).toMatchObject({ cut: null, error: "malformed", billed: { usage } });
    reads.call.mockResolvedValueOnce({ ok: true, value: { cuts: [cut("ramp1")] }, usage });
    expect(await ask()).toMatchObject({ cut: null, error: "ungrounded", billed: { usage } });
  });

  it("stands in without a call: the first nonbasic card that may go", async () => {
    expect(await ask({ model: STUB_MODEL })).toEqual({ cut: cuttable(pack).find((c) => c.name !== "Forest")!.oracleId });
    expect(reads.call).not.toHaveBeenCalled();
  });
});
