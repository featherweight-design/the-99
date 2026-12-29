import { describe, expect, it } from "vitest";

import { deckCutsCopy } from "../copy/deck-cuts";
import { cutFacts } from "./cuts";
import { buildCutsPack } from "./cuts-evidence";
import { deck, profile, row } from "./cuts-fixture";
import { buildCutsPrompt } from "./cuts-prompt";
import { validateCuts } from "./cuts-validate";
import { revealHits } from "./plan-line";

const REVEALS = "Whenever a Ninja you control deals combat damage to a player, reveal the top card of your library and put that card into your hand. Each opponent loses life equal to that card's mana value.";
const EXILES = "{T}: Exile the top card of your library. When you exile a nonland card this way, this deals damage equal to the exiled card's mana value to any target.";
const cards = [
  { oracleId: "big", typeLine: "Sorcery", mv: 10 }, { oracleId: "edge", typeLine: "Instant", mv: 7 },
  { oracleId: "small", typeLine: "Instant", mv: 6 }, { oracleId: "land", typeLine: "Land", mv: 9 },
];

describe("revealHits", () => {
  it("names the expensive nonland cards of a deck whose commander hits for a revealed card's mana value", () => {
    expect(revealHits(REVEALS, cards)).toEqual(["big", "edge"]);
    expect(revealHits(EXILES, cards)).toEqual(["big", "edge"]);
  });

  it.each([
    ["a payoff on a cast spell", "Whenever you cast a noncreature spell, this deals damage equal to that spell's mana value to any target."],
    ["damage to its own player", "Exile the top card of your library. This deals damage to you equal to that card's mana value."],
    ["a card from elsewhere", "Whenever this attacks, exile a card at random from your graveyard. Each opponent loses life equal to that card's mana value."],
    ["a top card with no payoff", "You may play cards from the top of your library."],
  ])("names none for %s", (_, text) => expect(revealHits(text, cards)).toEqual([]));
});

describe("the cards a Proposed cuts run keeps for their mana value", () => {
  const plan = { combos: null, nearCombos: null, comboPieces: null, commanderText: [`Boss: ${REVEALS}`], colourNeeds: [], basics: [], needs: new Map<string, string[]>() };
  const packOf = (big: number) => buildCutsPack({
    facts: cutFacts({
      profile: profile({}, deck(50 - big, Array.from({ length: big }, (_, i) => row({ oracleId: `big${i}`, typeLine: "Sorcery", cmc: 9 })))),
      locked: new Set(), support: null, declaredBracket: null,
    }),
    commanderName: "Boss", keyCards: [], intent: null, plan,
  });

  it("holds them, unless that leaves the run too little to name", () => {
    expect(packOf(2).hitsKept).toEqual(["big0", "big1"]);
    expect(packOf(48).hitsKept).toBeUndefined();
  });

  it("tells the model so, and discards a cut of one", () => {
    const pack = packOf(2);
    expect(buildCutsPrompt(pack).system).toContain(deckCutsCopy.prompt.keepHits(["big0", "big1"]));
    const out = validateCuts({ reply: { cuts: [{ name: "big0", reason: "It costs nine.", cites: [{ kind: "cost", mv: 9 }] }] }, pack, resolveName: (name) => ({ oracleId: name }) });
    expect(out.dropped).toEqual([{ position: 0, rule: "planCard", name: "big0" }]);
  });
});
