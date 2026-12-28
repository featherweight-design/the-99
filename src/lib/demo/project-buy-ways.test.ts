import { describe, expect, it } from "vitest";

import { swapToolsCopy } from "../copy/swap-tools";
import type { StandInsRead } from "../swaps/gather";
import type { CardRow, StandIn } from "../swaps/stand-ins";
import { projectBuyWays } from "./project-buy-ways";

const card = (name: string): CardRow => ({ oracleId: `id-${name}`, name, typeLine: "Artifact", oracleText: "", keywords: [], cmc: 1, imageUri: null });
const standIn = (name: string, cents: number, free = false): StandIn => ({
  card: card(name), free, soft: 0, cents, foilOnly: false, inclusion: null, synergy: null, shared: ["ramp"], sharedThemes: [], extra: [],
  missing: [], once: [], rung: null, drawbacks: [], givesUp: [], lostMethods: [], staysTapped: false, likeness: 0.5, fit: 0.5,
} as unknown as StandIn);
// Today's price is $200, and the demo's row still draws $150.
const read = (judged: boolean): StandInsRead => ({
  job: { kind: "spell", roles: ["ramp"], mv: 0 }, original: card("Mox Opal"), originalCents: 20000, jobRoles: ["ramp"], judged,
  picks: [standIn("Chrome Mox", 9000), standIn("Ornithopter", 32), standIn("Birds", 9000, true)], more: [], commanders: ["Zimone"], newestAsOf: null,
} as unknown as StandInsRead);
const picksOf = (judged: boolean) => projectBuyWays([{ read: read(judged), shownCents: 15000 }]).cards["id-Mox Opal"];

describe("projectBuyWays", () => {
  it("drops a saved list's pick over half the price the row draws, and keeps a free copy at any price", () => {
    const way = picksOf(true);
    expect(way.picks.map((p) => p.name)).toEqual(["Ornithopter", "Birds"]);
    expect(way.headingNote).toBe(swapToolsCopy.sheet.halfPrice);
    expect(way.picks[0].saves).toBe(swapToolsCopy.sheet.saves("$149.68"));
  });

  it("keeps the rules' own picks as they are: a close land may cost over half", () => {
    expect(picksOf(false).picks.map((p) => p.name)).toEqual(["Chrome Mox", "Ornithopter", "Birds"]);
  });
});
