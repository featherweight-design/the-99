import { describe, expect, it, vi } from "vitest";

import {
  SWEEP_BATCH_SIZE, SWEEP_COPIES, liveSweepFetcher, sweepCardFlags, unionFlagRows, type SweepCard, type SweepResponse,
} from "./sweep";

const card = (n: number, over: Partial<SweepCard> = {}): SweepCard => ({
  oracleId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  name: `Card ${n}`,
  gameChanger: false,
  ...over,
});

const reason = (rule: string, ...cards: string[]) => ({ rule, cards, variants: [] });

describe("sweepCardFlags", () => {
  it("batches at 600 and reports the batch count", async () => {
    const cards = Array.from({ length: 1250 }, (_, i) => card(i));
    const fetcher = vi.fn(async (names: string[]) => {
      expect(names.length).toBeLessThanOrEqual(SWEEP_BATCH_SIZE);
      return { reasons: [] };
    });
    const out = await sweepCardFlags(cards, fetcher);
    expect(out.batches).toBe(3);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  // Sequential, not concurrent: 54 batches fired at once is 54 requests in a second against a
  // documented 80/min budget. The test pins the ordering rather than the timing.
  it("issues batches sequentially", async () => {
    const cards = Array.from({ length: 1800 }, (_, i) => card(i));
    let inFlight = 0;
    let maxInFlight = 0;
    await sweepCardFlags(cards, async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight--;
      return { reasons: [] };
    });
    expect(maxInFlight).toBe(1);
  });

  // The shape 8.1.0 answers in: one reason per rule, naming the cards that trigger it.
  it("reads each rule's card names back to oracle ids", async () => {
    const [mld, walker, turn, turnWalker, both] = [1, 2, 3, 4, 5].map((n) => card(n));
    const out = await sweepCardFlags([mld, walker, turn, turnWalker, both], async () => ({
      reasons: [
        reason("extra_turn_cards", turn.name, both.name),
        reason("mass_land_denial", mld.name, both.name),
        reason("two_card_combo"),
        reason("unlikely_extra_turns", turnWalker.name),
        reason("unlikely_mass_land_denial", walker.name),
      ],
    }));
    const f = (massLandDenial: boolean, extraTurn: boolean) => ({ massLandDenial, extraTurn, gameChanger: false });
    expect(out.flags).toEqual(new Map([
      [mld.oracleId, f(true, false)],
      [walker.oracleId, f(true, false)],
      [turn.oracleId, f(false, true)],
      [turnWalker.oracleId, f(false, true)],
      [both.oracleId, f(true, true)],
    ]));
    expect(out.resolved).toBe(5);
    expect(out.unresolved).toBe(0);
  });

  it("matches a two-faced card by its full name or its front face, whatever the case", async () => {
    const kuruk = card(1, { name: "The Legend of Kuruk // Avatar Kuruk" });
    for (const name of [kuruk.name, "the legend of kuruk"]) {
      const out = await sweepCardFlags([kuruk], async () => ({ reasons: [reason("extra_turn_cards", name)] }));
      expect(out.flags.get(kuruk.oracleId)?.extraTurn).toBe(true);
    }
  });

  it("credits a full name over another card's front face", async () => {
    const [plain, faced] = [card(1, { name: "Kuruk" }), card(2, { name: "Kuruk // Avatar Kuruk" })];
    for (const cards of [[plain, faced], [faced, plain]]) {
      const out = await sweepCardFlags(cards, async () => ({ reasons: [reason("extra_turn_cards", "Kuruk")] }));
      expect([...out.flags.keys()]).toEqual([plain.oracleId]);
    }
  });

  it("counts a name this catalog does not hold, and drops it", async () => {
    const a = card(1);
    const out = await sweepCardFlags([a], async () => ({
      reasons: [reason("mass_land_denial", a.name, "Stranger")],
    }));
    expect(out.unresolved).toBe(1);
    expect([...out.flags.keys()]).toEqual([a.oracleId]);
  });

  // Upstream says nothing about one extra-turn card on its own, and counts copies: a batch holding
  // a single one is the ordinary case, and asking for one copy would lose its flag.
  it("asks about enough copies that one card alone clears every count upstream applies", async () => {
    expect(SWEEP_COPIES).toBeGreaterThanOrEqual(7);
    const sent = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ reasons: [] }));
    vi.stubGlobal("fetch", sent);
    try {
      await liveSweepFetcher("test")(["Time Warp"]);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(JSON.parse(String(sent.mock.calls[0][1].body))).toEqual({
      main: [{ card: "Time Warp", quantity: SWEEP_COPIES }],
    });
  });

  // The pre-8.1.0 answer. Read as "no reasons", it would un-flag every card behind a green batch.
  it("throws when an answer carries no reasons rather than reading it as no flags", async () => {
    await expect(
      sweepCardFlags([card(1)], async () => ({ cards: [] }) as SweepResponse),
    ).rejects.toThrow("without `reasons`");
  });

  it("throws on a failed batch rather than returning partial flags", async () => {
    const cards = Array.from({ length: 1200 }, (_, i) => card(i));
    let n = 0;
    await expect(
      sweepCardFlags(cards, async () => {
        if (++n === 2) throw new Error("upstream 503");
        return { reasons: [] };
      }),
    ).rejects.toThrow("upstream 503");
  });

  // Scryfall is authoritative for Game Changers, so a disagreement is reported and never
  // written — a free cross-check between two independent copies of one WotC list.
  it("logs a gameChanger disagreement without writing it", async () => {
    const [a, b, c] = [card(1), card(2, { gameChanger: true }), card(3, { gameChanger: true })];
    const out = await sweepCardFlags([a, b, c], async () => ({
      reasons: [reason("too_many_game_changers", a.name, c.name)],
    }));
    expect(out.gameChangerDisagreements).toEqual([a.name, b.name]);
  });
});

describe("unionFlagRows", () => {
  const id = (n: number) => card(n).oracleId;

  it("records each source per flag, and both when both agree", () => {
    const rows = unionFlagRows(
      new Map([
        [id(1), { massLandDenial: true, extraTurn: false, gameChanger: false }], // sweep only
        [id(3), { massLandDenial: true, extraTurn: false, gameChanger: false }], // both
      ]),
      new Map([
        [id(2), { massLandDenial: true, extraTurn: false, tutor: false }], // rule only
        [id(3), { massLandDenial: true, extraTurn: false, tutor: false }],
      ]),
    );
    const by = new Map(rows.map((r) => [r.oracleId, r]));
    expect(by.get(id(1))!.massLandDenialSources).toEqual(["spellbook_sweep"]);
    expect(by.get(id(2))!.massLandDenialSources).toEqual(["oracle_rule"]);
    expect(by.get(id(3))!.massLandDenialSources).toEqual(["spellbook_sweep", "oracle_rule"]);
  });

  it("keeps the two flags' sources independent", () => {
    const [rows] = [
      unionFlagRows(
        new Map([[id(1), { massLandDenial: false, extraTurn: true, gameChanger: false }]]),
        new Map([[id(1), { massLandDenial: true, extraTurn: false, tutor: false }]]),
      ),
    ];
    expect(rows[0].massLandDenialSources).toEqual(["oracle_rule"]);
    expect(rows[0].extraTurnSources).toEqual(["spellbook_sweep"]);
  });

  // The table's check constraint refuses a flag true with no source, so this is the shape
  // the row must never take — and a card neither source claims gets no row at all.
  it("emits no row for a card neither source claims", () => {
    const rows = unionFlagRows(
      new Map([[id(1), { massLandDenial: false, extraTurn: false, gameChanger: true }]]),
      new Map([[id(1), { massLandDenial: false, extraTurn: false, tutor: false }]]),
    );
    expect(rows).toEqual([]);
  });

  it("never emits a true flag with an empty source list", () => {
    const rows = unionFlagRows(
      new Map([[id(1), { massLandDenial: true, extraTurn: false, gameChanger: false }]]),
      new Map([[id(2), { massLandDenial: false, extraTurn: true, tutor: false }]]),
    );
    for (const r of rows) {
      expect(r.massLandDenial).toBe(r.massLandDenialSources.length > 0);
      expect(r.extraTurn).toBe(r.extraTurnSources.length > 0);
      expect(r.tutor).toBe(r.tutorSources.length > 0);
    }
  });

  // A tutor is claimed by the oracle rule alone, so a card that is ONLY a tutor still gets a
  // row: absence means "no flag applies", and a tutor is a flag now.
  it("emits a row for a card that is only a tutor, sourced to the oracle rule", () => {
    const rows = unionFlagRows(
      new Map(),
      new Map([[id(1), { massLandDenial: false, extraTurn: false, tutor: true }]]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].tutor).toBe(true);
    expect(rows[0].tutorSources).toEqual(["oracle_rule"]);
    expect(rows[0].massLandDenialSources).toEqual([]);
  });
});
