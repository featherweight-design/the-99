import { describe, expect, it } from "vitest";

import { deckCutsCopy } from "../copy/deck-cuts";
import { cutFacts } from "./cuts";
import { buildCutsPack } from "./cuts-evidence";
import { deck, profile, row } from "./cuts-fixture";
import { buildCutsPrompt } from "./cuts-prompt";
import { validateCuts } from "./cuts-validate";
import { prizedSpells } from "./prized-spells";

const spell = (over = {}) => ({ oracleId: "a", typeLine: "Instant", mv: 1, rank: 400, cents: 900, ...over });

describe("prizedSpells", () => {
  it("names a cheap, widely played spell that costs real money, and a one-mana staple whatever its price", () => {
    expect(prizedSpells([spell(), spell({ oracleId: "b", rank: 11, cents: 140 }), spell({ oracleId: "c", mv: 2, rank: 60, cents: 2800 })])).toEqual(["a", "b", "c"]);
  });

  it.each([
    ["a dearer spell", { mv: 3 }],
    ["a permanent", { typeLine: "Artifact" }],
    ["a price that is only scarcity", { rank: 7000, cents: 1100 }],
    ["one few pay for", { cents: 120 }],
    ["a two-mana staple that is cheap to buy", { mv: 2, rank: 26, cents: 170 }],
    ["a card with no rank", { rank: null }],
    ["a card with no price", { cents: null }],
  ])("names none for %s", (_, over) => expect(prizedSpells([spell(over)])).toEqual([]));
});

describe("the prized spells of a Proposed cuts run", () => {
  const packOf = (prized?: string[]) => buildCutsPack({
    facts: cutFacts({ profile: profile({}, deck(49, [row({ oracleId: "held", typeLine: "Sorcery", cmc: 1 })])), locked: new Set(), support: null, declaredBracket: null }),
    commanderName: "Boss", keyCards: [], intent: null, ...(prized ? { prized } : {}),
  });

  it("are told to the model, and a cut of one is discarded", () => {
    const pack = packOf(["held"]);
    expect(pack.prizedKept).toEqual(["held"]);
    expect(buildCutsPrompt(pack).system).toContain(deckCutsCopy.prompt.keepPrized(["held"]));
    const out = validateCuts({ reply: { cuts: [{ name: "held", reason: "It costs life.", cites: [{ kind: "cost", mv: 1 }] }] }, pack, resolveName: (name) => ({ oracleId: name }) });
    expect(out.dropped).toEqual([{ position: 0, rule: "planCard", name: "held" }]);
  });

  it("leave the pack as it was with none", () => expect(packOf().prizedKept).toBeUndefined());
});
