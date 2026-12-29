import { describe, expect, it } from "vitest";

import { PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import { deckCutsCopy } from "../copy/deck-cuts";
import { cutFacts } from "./cuts";
import { deck, profile, support } from "./cuts-fixture";
import { buildCutsPack } from "./cuts-evidence";
import { MAX_CUTS_PER_RUN } from "./cuts-ask";
import { AGAIN_LINE, GUARD_LINE, PLAN_LINE, RIVAL_CARDS_LINE, RIVAL_CARDS_SHORT, RIVALS_LINE, UNCAST_LINE, WANTS_LINE, WANTS_SHORT, WINS_HEADING, WINS_LINE } from "./plan-line";
import { buildCutsPrompt, CUTS_PROMPT_VERSION, INCOMING_LINE } from "./cuts-prompt";
import { AMERICAN_LINE } from "./prompt";

const build = (intent: string | null = null, sup = true) =>
  buildCutsPrompt(buildCutsPack({
    facts: cutFacts({ profile: profile(), locked: new Set(), support: sup ? support([["ramp0", 41]]) : null, declaredBracket: null }),
    commanderName: "Gishath", keyCards: ["ramp1"], intent,
  }));

describe("buildCutsPrompt", () => {
  it("tells the model every rule the validator enforces, and writes the last curve bucket as 7+", () => {
    const { system, user } = build();
    expect(system).toContain("promise a result");
    expect(system).toContain("byte-identical");
    expect(user).toMatch(/- cmc 7\+: have/);
    expect(user).not.toMatch(/- cmc 7: have/);
  });

  it("names the player's focus and marks its cards, and says nothing of one on a deck with none", () => {
    const at = (kept: string[]) => buildCutsPrompt({ ...buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, focus: [{ name: "Tokens", oracleIds: ["bear0"] }, { name: "Mill", oracleIds: [] }],
    }), focus: { names: ["Tokens", "Mill"], kept } });
    expect(at(["bear0"]).user).toContain("The player's focus: Tokens and Mill.");
    expect(at(["bear0"]).user).toContain("carries the focus: Tokens");
    expect(at(["bear0"]).system).toContain(deckCutsCopy.prompt.focus(true));
    expect(at([]).system).toContain(deckCutsCopy.prompt.focus(false));
    expect(build().system + build().user).not.toMatch(/focus/);
  });

  it("names the card a swap makes room for, and reads byte for byte as before without one", () => {
    const pack = buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null, swap: true }),
      commanderName: "Gishath", keyCards: [], intent: null,
    });
    const card = { name: "Rampant Growth", typeLine: "Sorcery", mv: 2, text: "Search your library for a basic land card." };
    const swap = buildCutsPrompt(pack, card);
    const plain = buildCutsPrompt(pack);
    expect(swap.user).toContain("Cards over 100: 1\nComing in: Rampant Growth | Sorcery, mv 2 | text: Search your library for a basic land card.");
    expect(swap.system.replace(`${INCOMING_LINE}\n`, "").replace(WANTS_SHORT, WANTS_LINE).replace(RIVAL_CARDS_SHORT, RIVAL_CARDS_LINE)).toBe(plain.system);
    expect(plain.system + plain.user).not.toContain("Coming in");
    // One cut needs fewer notes, and Proposed cuts keeps its own.
    for (const line of [WANTS_SHORT, RIVAL_CARDS_SHORT]) { expect(swap.system).toContain(line); expect(plain.system).not.toContain(line); }
    for (const line of [WANTS_LINE, RIVAL_CARDS_LINE]) { expect(plain.system).toContain(line); expect(swap.system).not.toContain(line); }
  });

  it("has its own version", () => expect(CUTS_PROMPT_VERSION).toBe(16));

  it("asks for American English", () => expect(build().system).toContain(AMERICAN_LINE));

  const wins = { note: null as string | null, text: "Fill the board, then swing.", parts: [{ label: "Fill the board", cards: [{ oracleId: "bear1", name: "bear1" }] }, { label: "Swing", cards: [{ oracleId: "gone", name: "Gone" }] }] };
  const winning = (intent: string | null, intentIsNote = false) => buildCutsPrompt(buildCutsPack({
    facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
    commanderName: "Gishath", keyCards: [], intent, intentIsNote, wins: { ...wins, note: intentIsNote ? intent : null },
  }));

  it("carries how the deck wins with the cards it still holds, and reads a tagline only without it", () => {
    const { system, user } = winning("This deck rocks!");
    expect(user).toContain("How this deck wins: Fill the board, then swing.\n- Fill the board: bear1\n");
    expect(user).not.toContain("Gone");
    expect(user).not.toContain("This deck rocks!");
    expect(system).toContain(WINS_LINE);
    expect(system).toContain("Never cut these cards, which carry how the deck wins: bear1.");
    expect(system).not.toContain(PLAN_LINE);
  });

  it("reads the plan and binds no cut to it once the note has moved on", () => {
    const { system, user } = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: "Mill them out.", intentIsNote: true, wins,
    }));
    expect(user).toContain("How this deck wins: Fill the board");
    expect(system).not.toContain("Never cut these cards");
  });

  it("puts the player's note over the written plan", () => {
    const { system, user } = winning("Make them fight.", true);
    expect(user).toContain("Make them fight.");
    expect(system).toContain(PLAN_LINE);
    expect(system).toMatch(/the player's description says .*then every part of "How this deck wins", then/);
  });

  it("says nothing of a plan on a deck with none", () => {
    const { system, user } = build();
    expect(system + user).not.toContain(WINS_HEADING);
    expect(system).not.toContain(PLAN_LINE);
    expect(build("Big fliers.").system).toContain(PLAN_LINE);
  });

  it("asks for the cuts shown and two stand-ins, says how many it needs, and carries the player-text rule and the cite rules", () => {
    const { system } = build();
    expect(system).toContain("Propose exactly 7 cuts.");
    expect(system).toContain('Before any cut, write "wants"');
    for (const line of [RIVAL_CARDS_LINE, GUARD_LINE, RIVALS_LINE, UNCAST_LINE, AGAIN_LINE]) expect(system).toContain(line);
    expect(system).toContain("The deck needs 2 cuts; name 5 more than that, so the player chooses which 2 to cut. List them strongest case first.");
    expect(system).toContain(PLAYER_TEXT_SYSTEM_RULE);
    expect(system).toMatch(/cites entry/);
    expect(system).toMatch(/Never cut a Key card/);
  });

  it("renders deck facts, key cards and every card, but never an oracle id, price or ownership", () => {
    const { user } = build();
    expect(user).toContain("ramp: 12 of 10");
    expect(user).toContain("Key cards, never to be cut: ramp1.");
    expect(user).toContain("- ramp0 | Creature — Bear, mv 2 | roles: ramp | inclusion 41");
    expect(user).toContain("not on the commander's EDHREC list");
    expect(user).not.toMatch(/price|owned|\$/i);
  });

  it("states a missing list and no intent in words, and wraps an intent as player text", () => {
    expect(build(null, false).user).toContain("No EDHREC list was available");
    expect(build(null).user).toContain("no stated intent");
    expect(build("Big fliers").user).toContain("<<<PLAYER_TEXT>>>");
  });

  it("writes no em dash of its own; only a catalog type line carries one", () => {
    const { system, user } = build("x");
    expect(system).not.toContain("—");
    expect(user.replaceAll(/[A-Za-z ]+ — [A-Za-z ]+, mv/g, "")).not.toContain("—");
  });

  it("gives a card's oracle text on its line, flattened, only when the caller supplied it", () => {
    const pack = buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null,
      texts: new Map([["ramp0", "{T}: Add {G}.\nDraw a card."]]),
    });
    const { user } = buildCutsPrompt(pack);
    expect(user).toContain("- ramp0 | Creature — Bear, mv 2 | text: {T}: Add {G}. / Draw a card. |");
    expect(user).not.toContain("ramp1 | Creature — Bear, mv 2 | text:");
  });
});

describe("the plan in the prompt (v2)", () => {
  const plan = {
    combos: [{ pieces: ["bear1", "bear2"], produces: ["Infinite mana"], usesCommander: true, manaNeeded: 1 }],
    nearCombos: [{ have: "bear3", missing: "Elsewhere", produces: ["Infinite turns"] }],
    commanderText: ["Gishath: Vigilance"], colourNeeds: [{ colour: "G", cards: 50 }], basics: [{ type: "Forest", count: 37 }],
    needs: new Map([["bear1", ["G"]]]),
    comboPieces: new Map([["bear1", "assembled"], ["bear2", "assembled"], ["bear3", "oneShort"]] as const),
  };
  const withPlan = () => buildCutsPrompt(buildCutsPack({
    facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
    commanderName: "Gishath", keyCards: [], intent: null, plan,
  }));

  it("orders the choice: the plan first, then efficiency, with role counts as context only", () => {
    const { system } = withPlan();
    expect(system.indexOf("Find the deck's plan")).toBeLessThan(system.indexOf("least efficient"));
    expect(system).toMatch(/never cut a card for a count alone/);
    expect(system).toMatch(/Lead every reason with the plan or the efficiency fact/);
    expect(system).toMatch(/Do not protect a card because it is new/);
  });

  it("lists the combos, the near misses, the commander's text and the colours", () => {
    const { user } = withPlan();
    expect(user).toContain("- bear1 + bear2 -> Infinite mana, mana needed 1, uses the commander");
    expect(user).toContain("- has bear3, lacks Elsewhere -> Infinite turns");
    expect(user).toContain("- Gishath: Vigilance");
    expect(user).toContain("Nonland cards by the color their cost needs: G 50.");
    expect(user).toContain("Basic lands: Forest 37.");
    expect(user).toContain("| piece of an assembled combo |");
    expect(user).toContain("| needs G");
  });

  it("bars a cut of an assembled combo's piece, unless the player asks for fewer combos", () => {
    expect(withPlan().system).toContain("never cut it. A cut of one is discarded.");
    const asked = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: "Casual, no infinite combos", plan,
    }));
    expect(asked.system).not.toContain("A cut of one is discarded.");
    expect(asked.system).toContain("cut one only when the player's words ask for fewer combos");
  });

  it("puts the role counts under a context-only heading, and leaves per-card role surplus out", () => {
    const { user } = withPlan();
    expect(user).toContain("Context only, never a reason alone. Roles, have of target:");
    expect(user).not.toMatch(/role surplus|at or under target/);
  });

  it("asks for the per-run cap and says the player runs it again, only for a deck past it", () => {
    const big = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile({}, deck(70)), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null,
    }));
    expect(big.system).toContain("Propose exactly 20 cuts.");
    expect(big.system).toContain("The deck is 22 over");
    // At the cap the run names no more than it needs, so nothing is offered to choose between.
    expect(big.system).not.toContain("more than that");
    expect(withPlan().system).not.toContain("run this again");
  });

  it("fills a deck near the cap only up to it: 18 over names 20, two more than it needs", () => {
    const near = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile({}, deck(66)), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null,
    }));
    expect(near.system).toContain(`Propose exactly ${MAX_CUTS_PER_RUN} cuts.`);
    expect(near.system).toContain("The deck needs 18 cuts; name 2 more than that, so the player chooses which 18 to cut.");
    expect(near.system).not.toContain("run this again");
  });

  it("points the model at each card's own line for its combo state, and never forbids 'none' for a long list", () => {
    const capped = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, plan: { ...plan, combos: Array.from({ length: 6 }, () => plan.combos[0]) },
    }));
    expect(capped.user).toContain("Each card's own line says whether it is a piece of a combo, listed here or not.");
    expect(capped.user).not.toContain("never cite combo");
    const empty = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, plan: { ...plan, combos: [], nearCombos: [] },
    }));
    expect(empty.user).not.toContain("may name only the leading combos");
  });

  it("drops the combo and colour cites and the plan wording when no plan was read", () => {
    const { system } = build();
    expect(system).toContain("Cite with one of eight kinds");
    expect(system).not.toMatch(/combo \(state|colour \(colour/);
    expect(system).not.toContain("assembled combo");
    expect(withPlan().system).toContain("Cite with one of ten kinds");
  });

  it("words an empty combo list as what the read covers, never as 'none'", () => {
    const empty = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, plan: { ...plan, combos: [], nearCombos: [] },
    }));
    expect(empty.user).toContain("The deck assembles no infinite or game-ending combo that the read found");
    expect(empty.user).toContain("does not show the deck has none");
    expect(empty.user).toContain("says nothing about the deck's other synergies");
    expect(empty.user).not.toContain("Combos the deck assembles: none");
    const short = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, plan: { ...plan, combos: [] },
    }));
    expect(short.user).toContain("The deck assembles no infinite or game-ending combo that the read found");
    expect(short.user).toContain("Combos one card short:");
    expect(short.user).not.toContain("turned up");
  });

  it("scopes the combo none cite to the card's own line, not to the deck's synergy", () => {
    expect(withPlan().system).toContain("none for a card whose line names no combo");
    expect(withPlan().system).toContain("not about the deck's synergy");
  });

  it("says so when the combo read failed, and omits the whole plan block when none was given", () => {
    const failed = buildCutsPrompt(buildCutsPack({
      facts: cutFacts({ profile: profile(), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, plan: { ...plan, combos: null, nearCombos: null, comboPieces: null },
    }));
    expect(failed.user).toContain("The combo read failed");
    expect(failed.user).toContain("never cite combo.");
    expect(failed.user).not.toContain("Each card's own line says");
    expect(build().user).not.toContain("The deck's plan.");
  });
});
