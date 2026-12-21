import { describe, expect, it } from "vitest";
import { decksByCard, deckNeedByCard } from "./deck-need";

const row = (deckId: string, oracleId: string, quantity = 1) => ({ deckId, oracleId, quantity });
const slots = [
  { id: "d1", commander: "cmd", partner: null },
  { id: "d2", commander: null, partner: "par" },
];

describe("deckNeedByCard", () => {
  it("counts distinct decks per card", () => {
    expect(deckNeedByCard([row("d1", "a"), row("d2", "a", 3), row("d1", "b")], slots)).toEqual({ a: 2, b: 1 });
  });
  it("leaves a deck's commander and partner out, and rows it does not own", () => {
    expect(deckNeedByCard([row("d1", "cmd"), row("d2", "par"), row("d2", "cmd"), row("gone", "x")], slots)).toEqual({ cmd: 1 });
  });
  it("ignores a row with nothing to buy", () => {
    expect(deckNeedByCard([row("d1", "a", 0)], slots)).toEqual({});
  });
});

describe("decksByCard", () => {
  const named = [
    { id: "d1", name: "Alpha", commander: "cmd", partner: null },
    { id: "d2", name: "Beta", commander: null, partner: "par" },
    { id: "d3", name: "Beta", commander: null, partner: null },
  ];
  const [ALPHA, BETA_2, BETA_3] = named.map(({ id, name }) => ({ id, name }));
  it("lists the decks that need each card, in the order the slots come in", () => {
    expect(decksByCard([row("d3", "a"), row("d1", "a"), row("d2", "a", 2), row("d1", "b")], named)).toEqual({ a: [ALPHA, BETA_2, BETA_3], b: [ALPHA] });
  });
  it("keeps two decks that share a name, each once however many copies it wants", () => {
    expect(decksByCard([row("d2", "a", 3), row("d2", "a", 1), row("d3", "a")], named)).toEqual({ a: [BETA_2, BETA_3] });
  });
  it("skips a commander, a partner, a row with nothing to buy and a deck it does not know", () => {
    expect(decksByCard([row("d1", "cmd"), row("d2", "par"), row("d1", "a", 0), row("gone", "x")], named)).toEqual({});
  });
  it("counts the same decks deckNeedByCard does", () => {
    const rows = [row("d1", "a"), row("d2", "a"), row("d3", "b"), row("d1", "cmd")];
    const needing = decksByCard(rows, named);
    expect(Object.fromEntries(Object.entries(needing).map(([id, n]) => [id, n.length]))).toEqual(deckNeedByCard(rows, named));
  });
});
