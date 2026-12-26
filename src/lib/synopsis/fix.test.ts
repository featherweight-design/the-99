import { describe, expect, it } from "vitest";

import type { WinAsk } from "../how-deck-wins/plan";
import type { FactCard, SynopsisFacts } from "./facts";
import { COMBO_RULES, FACT_BLOCKS, fixPartsOf, fixPrompt, fixSchema, RULE_LINES, withFix, type FixPart } from "./fix";
import { buildSynopsisPrompt } from "./prompt";
import type { StagesReply } from "./stages";
import { stagesPromptOption } from "./stages-run";
import type { CheckedSynopsis, RefusalReason, SectionId } from "./types";

const card = (name: string, more: Partial<FactCard> = {}): FactCard => ({ oracleId: name.toLowerCase(), name, typeLine: "Creature", quantity: 1, categories: [], oracleText: `${name} does a thing.`, ...more });
const facts: SynopsisFacts = {
  commanders: ["Boss"], identity: ["R"], unproducible: [], lands: 36, ramp: 10, keep: { low: 2, high: 4 }, sendBack: { none: 0, under: 1, over: 5 },
  commanderManaValues: [4], figures: [2, 4, 10, 36],
  cards: [card("Boss", { categories: ["commander"] }), card("Early"), card("Mid"), card("Close"), card("Key"), card("Tip"), card("Partner"), card("Spare"), card("Hut", { typeLine: "Land", categories: ["land"] })],
  combos: [{ pieces: ["Tip", "Partner"], produces: ["Infinite mana"], manaNeeded: 0 }] as never,
  nearCombos: [{ have: "Key", missing: "Lock", produces: ["Infinite mana"] }] as never,
  stats: { ramp: 10, commanderCastTurn: 4, interaction: { total: 8, instantSpeed: 3, cheap: 4, cheapInstant: 2, wipes: 1 } },
};
const line = (text: string, ...evidence: string[]) => ({ text, evidence });
const first = {
  plans: { primary: "Boss wins.", backups: [] },
  overview: "[[Boss]] leads.",
  primer: {
    strategy: [line("[[Early]] first.", "c2"), line("[[Mid]] next.", "c3"), line("[[Close]] last.", "c4")],
    mulligan: { keep: [line("[[Early]] starts it.", "c2")], sendBack: [line("No [[Mid]].", "c3")] },
    tips: [line("[[Tip]] is good alone.", "c6"), line("[[Partner]] with [[Boss]].", "c7", "c1")],
  },
  keyCards: [{ card: "Key", claims: [], job: "Holds the door.", evidence: ["c5"] }],
  assessment: [], landKeep: line("Keep 2 lands."), tipKinds: ["plan", "trick"],
} as unknown as StagesReply;
const SECTIONS: SectionId[] = ["overview", "primer", "keyCards", "weaknesses"];
/** A Primer refused for a tip is one whose other lines passed, unless `tipsAlone` is false. */
const checked = (refused: Partial<Record<SectionId, RefusalReason>>, wins: boolean = true, tipsAlone = String(refused.primer).startsWith("tip")) => ({
  verdicts: SECTIONS.map((section) => (refused[section] ? { section, status: "refused", reason: refused[section], failed: 0, total: 1, ...(section === "primer" && tipsAlone ? { tipsAlone } : {}) } : { section, status: "ok", failed: 0, total: 1 })),
  ...(wins ? { wins: { text: "Boss wins.", parts: [] } } : {}), cards: {},
}) as unknown as CheckedSynopsis;
const none = { sections: [] as SectionId[], reasons: [] as string[] };
const ask: WinAsk = { words: { note: null, tagline: null }, keep: { text: "Boss wins.", parts: [] } };
const prompt = (parts: FixPart[], reason: RefusalReason = "tip_too_few_cards", f = facts) => fixPrompt(f, checked({ primer: reason }), first, parts, none, ask);

describe("fixPartsOf", () => {
  it("asks for the tips alone when a tip is the first thing wrong with the Primer", () => {
    expect(fixPartsOf(checked({ primer: "tip_too_few_cards" }), first, ["primer"], none)).toEqual(["tips"]);
    expect(fixPartsOf(checked({ primer: "tip_not_in_deck", keyCards: "wrong_count" }), first, ["primer", "keyCards"], none)).toEqual(["tips", "keyCards"]);
  });

  it("asks for the whole Primer for any other reason, or when a later check found more in it", () => {
    expect(fixPartsOf(checked({ primer: "over_budget" }), first, ["primer"], none)).toEqual(["primer"]);
    expect(fixPartsOf(checked({ primer: "tip_too_few_cards" }), first, ["primer"], { sections: ["primer"] })).toEqual(["primer"]);
    expect(fixPartsOf(checked({ primer: "tip_too_few_cards" }, true, false), first, ["primer"], none)).toEqual(["primer"]);
    expect(fixPartsOf(checked({}), first, ["primer"], { sections: ["primer"] })).toEqual(["primer"]);
  });

  it("asks for the whole Primer when it has the wrong number of stage lines, which no check says beside a bad tip", () => {
    const four = { primer: { ...first.primer, strategy: [...first.primer.strategy, line("[[Spare]] too.", "c8")] } };
    expect(fixPartsOf(checked({ primer: "tip_too_few_cards" }), four, ["primer"], none)).toEqual(["primer"]);
  });

  it("asks for the whole Primer when its stage lines take a Key card the section cannot spare", () => {
    const keys = (names: string[]) => ({ ...checked({ primer: "tip_too_few_cards" }), keyCards: names.map((name) => ({ card: name, claims: [], job: "Works." })) });
    expect(fixPartsOf(keys(["Key", "A", "B", "C", "D"]), first, ["primer"], none)).toEqual(["tips"]);
    expect(fixPartsOf(keys(["Early", "A", "B", "C", "D"]), first, ["primer"], none)).toEqual(["primer"]);
  });

  it("leaves Weaknesses, and a plan to be asked for again, to the whole correction", () => {
    expect(fixPartsOf(checked({ weaknesses: "wrong_count" }), first, ["weaknesses"], none)).toBeNull();
    expect(fixPartsOf(checked({ primer: "over_budget" }, false), first, ["primer"], none)).toBeNull();
  });
});

describe("the rules a part goes with", () => {
  const whole = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, ask) });

  // A reworded rule would otherwise go out with every part, or a part would lose one, and nothing would say so.
  it("names one line of the first request's rules, or one block of its facts, with every opening", () => {
    const lines = whole.system.split("\n");
    for (const opening of [...RULE_LINES.map(([o]) => o), ...COMBO_RULES]) expect([opening, lines.filter((l) => l.startsWith(opening)).length]).toEqual([opening, 1]);
    const blocks = whole.user.split("\n\n");
    for (const [opening] of FACT_BLOCKS) expect([opening, blocks.filter((b) => b.startsWith(opening)).length]).toEqual([opening, 1]);
  });

  it("sends only the rules of what is rewritten", () => {
    const tips = prompt(["tips"]).system;
    expect(tips).toContain("- primer.tips: ");
    for (const other of ["- overview: ", "- primer.strategy: ", "- keyCards: ", "- assessment: ", "- win_path: "]) expect(tips).not.toContain(other);
    const primer = prompt(["primer"], "over_budget").system;
    for (const own of ["- primer.tips: ", "- primer.strategy: ", "- primer.mulligan.keep "]) expect(primer).toContain(own);
    expect(tips).toContain("EACH CARD IS EXPLAINED ONCE.");
    expect(tips.length).toBeLessThan(whole.system.length / 2);
  });

  it("leaves out how to write about a combo when the deck has none, but not the rule against claiming one", () => {
    const { system } = prompt(["tips"], "tip_too_few_cards", { ...facts, combos: [] });
    for (const opening of COMBO_RULES) expect(system).not.toContain(opening);
    expect(system).toContain("do not claim the deck has a combo");
  });
});

describe("fixPrompt", () => {
  it("gives rules text only for cards the rewrite may use, and lists no land it did not name", () => {
    const { user } = prompt(["tips"]);
    for (const free of ["Tip", "Partner", "Spare", "Boss"]) expect(user).toContain(`${free} does a thing.`);
    for (const explained of ["Early", "Mid", "Close", "Key"]) {
      expect(user).not.toContain(`${explained} does a thing.`);
      expect(user).toContain(`: ${explained} (Creature)`);
    }
    expect(user).not.toContain("Hut");
    // The refs are the whole deck's, whatever is left off the list.
    expect(user).toContain("- c8: Spare (Creature): Spare does a thing.");
  });

  it("lists a land the facts name, and a spell with a land on its back", () => {
    const more = { ...facts, cards: [...facts.cards, card("Gate", { typeLine: "Land" }), card("Bolt // Cave", { typeLine: "Instant // Land" })], combos: [{ pieces: ["Tip", "Gate"], produces: ["Infinite mana"], manaNeeded: 0 }] as never };
    const { user } = prompt(["tips"], "tip_too_few_cards", more);
    expect(user).toContain("Gate does a thing.");
    expect(user).toContain("Bolt // Cave does a thing.");
  });

  it("shows a Key card that was dropped neither as standing nor as explained", () => {
    const { user } = fixPrompt(facts, { ...checked({ primer: "tip_too_few_cards" }), keyCards: [] }, first, ["tips"], none, ask);
    expect(user).toContain("Key does a thing.");
    expect(user).not.toContain("Holds the door.");
  });

  it("names a card sent back that a standing line explains, and gives it no text", () => {
    const clash = { ...first, keyCards: [...first.keyCards, { card: "Early", claims: [], job: "Starts it.", evidence: ["c2"] }] } as StagesReply;
    const { user } = fixPrompt(facts, checked({}), clash, ["keyCards"], { reasons: ["keyCards: 4 Key cards, not 5 to 8"] }, ask);
    expect(user).toContain("write about other cards instead of: Early.");
    expect(user).not.toContain("Early does a thing.");
    expect(user).toContain("Key does a thing.");
  });

  it("lets a rewritten overview read every card", () => {
    expect(prompt(["overview"], "over_budget").user).toContain("Early does a thing.");
  });

  it("shows what stands, what was sent back with its refs, and why", () => {
    const { user } = prompt(["tips"]);
    const [, sent] = user.split("What was sent back");
    expect(user).toContain("\"strategy\":[\"[[Early]] first.\"");
    expect(user).toContain("Key: Holds the door.");
    expect(sent).toContain(JSON.stringify({ tips: first.primer.tips }));
    expect(sent).toContain("primer: a tip marked fewer than two different cards");
    expect(user).toContain("Boss wins.");
  });

  it("names an overlong line with its count", () => {
    const long = { ...first, primer: { ...first.primer, strategy: [line(`[[Early]] ${"x".repeat(200)}.`, "c2"), ...first.primer.strategy.slice(1)] } };
    expect(fixPrompt(facts, checked({ primer: "over_budget" }), long, ["primer"], none, ask).user).toContain("strategy step 1 is 207 characters");
    // Beside a bad tip, only a tip can be shortened.
    expect(fixPrompt(facts, checked({ primer: "tip_too_few_cards" }), long, ["tips"], none, ask).user).not.toContain("strategy step 1 is");
  });
});

describe("the reply", () => {
  it("holds the parts asked for and nothing else", () => {
    const schema = fixSchema(["tips", "keyCards"]);
    expect(schema.safeParse({ tips: first.primer.tips, tipKinds: ["plan", "plan"], keyCards: first.keyCards }).success).toBe(true);
    expect(schema.safeParse({ tips: first.primer.tips, tipKinds: ["plan", "plan"] }).success).toBe(false);
  });

  it("is laid over the first answer, which stands everywhere else", () => {
    const tips = [line("[[Tip]] feeds [[Partner]].", "c6", "c7"), first.primer.tips[1]];
    const out = withFix(first, { tips, tipKinds: ["plan", "plan"] });
    expect(out).toEqual({ ...first, primer: { ...first.primer, tips }, tipKinds: ["plan", "plan"] });
  });
});
