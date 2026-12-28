import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { swapToolsCopy } from "../copy/swap-tools";
import type { PriceFact } from "../decks/price";
import { freshPicks, savedInputHash, type SavedPick } from "./saved";
import { sheetModel } from "./sheet-model";
import type { StandInsRead } from "./gather";
import { rankStandIns, type Candidate, type CardRow } from "./stand-ins";

const NOW = new Date("2026-12-28T09:00:00Z");
const TEXT = { oracle_id: "a", name: "Card A", mana_cost: "{W}", type_line: "Instant", oracle_text: "Draw a card." };

describe("freshPicks", () => {
  const row = { ...TEXT, picks: [{ id: "x", fit: "close" }] as unknown, input_hash: savedInputHash({ ...TEXT, oracleId: "a" }) };
  it("reads a list written for the card's current text", () => {
    expect(freshPicks(row)).toEqual([{ id: "x", fit: "close" }]);
    // An empty list is an answer: nothing cheaper replaces it.
    expect(freshPicks({ ...row, picks: [] })).toEqual([]);
  });
  it("has no answer once the text moved, or for a malformed list", () => {
    expect(freshPicks({ ...row, oracle_text: "Draw two cards." })).toBeNull();
    expect(freshPicks({ ...row, picks: [{ id: "x", fit: "great" }] })).toBeNull();
    expect(freshPicks({ ...row, picks: { id: "x" } })).toBeNull();
  });
});

const card = (name: string, oracleText: string, cmc = 2, typeLine = "Instant"): CardRow =>
  ({ oracleId: name, name, typeLine, oracleText, keywords: [], cmc, imageUri: null });
const MURDER = card("Murder", "Destroy target creature.", 3);
const TWIN = card("Twin Murder", "Destroy target creature.", 3);
/** No role in its text, and five mana over: only the saved list can offer it. */
const ODD = card("Odd Hex", "Target creature's owner shuffles it into their library.", 8);
const DEAR = card("Dear Hex", "Exile target creature.", 2);
const price = (cents: number): PriceFact => ({ cents, foilCents: null, etchedCents: null, asOf: NOW });

function rank(original: CardRow, saved: SavedPick[] | null, pool = [TWIN, ODD, DEAR]) {
  const prices = new Map([[original.oracleId, price(2000)], ["Twin Murder", price(100)], ["Odd Hex", price(500)], ["Dear Hex", price(1500)]]);
  const candidates = pool.map((c): Candidate => ({ ...c, inclusion: null, synergy: null, owned: 0, free: null, soft: 0 }));
  return rankStandIns(original, candidates, { prices, newestAsOf: NOW }, () => false, null, undefined, saved);
}
const names = (rows: { card: CardRow }[]) => rows.map((r) => r.card.name);

describe("rankStandIns with a saved list", () => {
  it("leads with the list's cards in its order, whatever the rules think of them", () => {
    const read = rank(MURDER, [{ id: "Odd Hex", fit: "close" }, { id: "Twin Murder", fit: "fair" }]);
    expect(names(read.picks)).toEqual(["Odd Hex", "Twin Murder"]);
    // The labels and the wording see no job it shares, so they do not say what it loses.
    expect(read.picks[0].missing).toEqual([]);
  });
  it("keeps a card over half the price for the press", () => {
    const read = rank(MURDER, [{ id: "Dear Hex", fit: "close" }, { id: "Odd Hex", fit: "fair" }]);
    expect(names(read.picks)).toEqual(["Odd Hex"]);
    expect(names(read.more)[0]).toBe("Dear Hex");
  });
  it("lets the list say nothing comes close, where the rules had a pick", () => {
    expect(names(rank(MURDER, null).picks)).toContain("Twin Murder");
    const read = rank(MURDER, []);
    expect(read.picks).toEqual([]);
    expect(names(read.more)).toContain("Twin Murder");
  });
  it("offers picks for a card whose text names no job", () => {
    const top = card("Odd Top", "Look at the top three cards of your library, then put them back in any order.", 1, "Artifact");
    expect(rank(top, null).job.kind).toBe("none");
    const read = rank(top, [{ id: "Odd Hex", fit: "close" }]);
    expect(names(read.picks)).toEqual(["Odd Hex"]);
    const model = sheetModel({ ...read, original: top, commanders: ["Cmd"], newestAsOf: NOW } as StandInsRead);
    expect(model.sentence).toBeNull();
    expect(model.picks.map((p) => p.name)).toEqual(["Odd Hex"]);
  });
  it("says nothing comes close when a card with no named job has none this deck can run", () => {
    const top = card("Odd Top", "Look at the top three cards of your library, then put them back in any order.", 1, "Artifact");
    for (const saved of [[], [{ id: "Off Color", fit: "close" as const }]]) {
      const model = sheetModel({ ...rank(top, saved), original: top, commanders: ["Cmd"], newestAsOf: NOW } as StandInsRead);
      expect(model.sentence).toBeNull();
      expect(model.noneClose).toBe(swapToolsCopy.sheet.noneClose.body("Odd Top"));
    }
  });
});
