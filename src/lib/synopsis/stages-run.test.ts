import { describe, expect, it } from "vitest";

import type { SynopsisFacts } from "./facts";
import { SYNOPSIS_CONTRACT_VERSION_STAGES } from "./limits";
import { landKeepFallback, landKeepNumber, stagesSchemaFor, STAGES_LIMITS, type StagesReply } from "./stages";
import { landFigure } from "./stages-view";
import { applyStagesShape, repairNote, settleStages, stagesPromptOption, stagesRepairTargets } from "./stages-run";
import { buildSynopsisPrompt } from "./prompt";
import { stubReply } from "./stub";
import { validateSynopsisV8 } from "./validate-v8";

// Contract 13's pure rules (`stages-run.ts`): each is shown holding on a reply built to pass, then
// broken one way and shown failing, so a rule that always answers clean cannot hide here.

const FACTS: SynopsisFacts = {
  commanders: ["Meren of Clan Nel Toth"],
  identity: ["B", "G"],
  unproducible: [],
  lands: 37,
  ramp: 10,
  keep: { low: 2, high: 4 },
  sendBack: { none: 0, under: 1, over: 5 },
  commanderManaValues: [4],
  figures: [0, 1, 2, 4, 5, 7, 10, 37],
  cards: [
    { oracleId: "m", name: "Meren of Clan Nel Toth", typeLine: "Legendary Creature", quantity: 1, categories: ["commander"], oracleText: "Whenever another creature you control dies, you get an experience counter.", manaValue: 4 },
    { oracleId: "s", name: "Satyr Wayfinder", typeLine: "Creature", quantity: 1, categories: [], oracleText: "When this enters, reveal the top four cards.", manaValue: 2 },
    { oracleId: "v", name: "Viscera Seer", typeLine: "Creature", quantity: 1, categories: [], oracleText: "Sacrifice a creature: Scry 1.", manaValue: 1 },
    { oracleId: "g", name: "Grave Titan", typeLine: "Creature", quantity: 1, categories: [], oracleText: "Deathtouch.", manaValue: 6 },
    { oracleId: "e", name: "Eternal Witness", typeLine: "Creature", quantity: 1, categories: [], oracleText: "Return a card.", manaValue: 3 },
    { oracleId: "k", name: "Spore Frog", typeLine: "Creature", quantity: 1, categories: [], oracleText: "Sacrifice: prevent damage.", manaValue: 1 },
    { oracleId: "f", name: "Forest", typeLine: "Basic Land", quantity: 18, categories: ["land"], oracleText: null },
    { oracleId: "t", name: "Sakura-Tribe Elder", typeLine: "Creature", quantity: 1, categories: [], oracleText: "Sacrifice: search for a basic land.", manaValue: 2 },
    { oracleId: "l", name: "Sylvan Library", typeLine: "Enchantment", quantity: 1, categories: [], oracleText: "Draw a card at your draw step.", manaValue: 2 },
  ],
  stats: { ramp: 10, commanderCastTurn: 4, interaction: { total: 8, instantSpeed: 3, cheap: 4, cheapInstant: 2, wipes: 1 } },
};
// Refs follow the cards' order: c1 Meren, c2 Satyr, c3 Seer, c4 Titan, c5 Witness, c6 Frog, c7 Forest, c8 Sakura-Tribe Elder, c9 Sylvan Library.

const assessment = ["graveyard_or_zone_hate", "artifact_enchantment_removal", "interaction_speed", "commander_dependence", "win_path", "combo_vulnerability", "mana_and_colors"]
  .map((topic) => (topic === "graveyard_or_zone_hate"
    ? { topic, verdict: "weakness", tier: "moderate", line: "Graveyard hate such as [[Rest in Peace]] shuts off the recursion.", evidence: ["c1"] }
    : { topic, verdict: "not_a_weakness", evidence: [] }));

function goodReply(): StagesReply {
  return {
    plans: { primary: "Grinds value from creatures dying until [[Grave Titan]] takes over the board.", backups: [] },
    overview: "A Golgari recursion deck led by [[Meren of Clan Nel Toth]] that wins by grinding.",
    primer: {
      strategy: [
        { text: "Fill the yard with [[Satyr Wayfinder]] and land [[Meren of Clan Nel Toth]] around turn 4.", evidence: ["c2", "c1"] },
        { text: "Sacrifice to [[Viscera Seer]] each turn so creatures return at your end step.", evidence: ["c3"] },
        { text: "Keep [[Spore Frog]] back to blank an attack while the board grows.", evidence: ["c6"] },
      ],
      mulligan: {
        keep: [{ text: "A cheap creature that feeds the yard early.", evidence: [] }],
        sendBack: [{ text: "Hands with no early creature to sacrifice.", evidence: [] }],
      },
      tips: [
        { text: "[[Eternal Witness]] returns [[Forest]] when you are short of lands.", evidence: ["c5", "c7"] },
        { text: "Hold [[Eternal Witness]] back until a [[Forest]] is destroyed.", evidence: ["c5", "c7"] },
      ],
    },
    keyCards: [
      { card: "Satyr Wayfinder", claims: [], job: "Fills the graveyard for later.", evidence: ["c2"] },
      { card: "Viscera Seer", claims: [], job: "A free outlet for the engine.", evidence: ["c3"] },
      { card: "Spore Frog", claims: [], job: "Fogs a big attack, then returns.", evidence: ["c6"] },
      { card: "Grave Titan", claims: [], job: "Floods the board with bodies.", evidence: ["c4"] },
      { card: "Eternal Witness", claims: [], job: "Returns the best spent card.", evidence: ["c5"] },
    ],
    assessment,
  };
}

const CATALOG = new Map([["rest in peace", { oracleId: "rip", name: "Rest in Peace" }]]);
const LAND = landKeepNumber(FACTS).lands;
const landLine = (text: string, evidence: string[] = []) => ({ text, evidence });

function reply(f: (r: StagesReply) => void = () => undefined): StagesReply {
  const r = { ...goodReply(), landKeep: landLine(`Keep ${LAND} lands: the curve is middling.`, ["c7"]) };
  f(r);
  return r;
}
const checked = (r: StagesReply) => validateSynopsisV8(r, FACTS, CATALOG);
const status = (c: ReturnType<typeof checked>, section: string) => c.verdicts.find((v) => v.section === section);

describe("the land line", () => {
  it("is stored with its evidence when it states the deck's number with a reason", () => {
    const r = reply();
    const c = applyStagesShape(checked(r), r, FACTS);
    expect(c.landKeep).toBe(`Keep ${LAND} lands: the curve is middling.`);
    expect(c.evidence?.landKeep).toEqual(["f"]);
    expect(c.alternate).toBeUndefined();
  });
  it("is stored without the reply's own JSON left after it", () => {
    const r = reply((x) => { x.landKeep = landLine(`Keep ${LAND} lands: the curve is middling.}]}`); });
    expect(applyStagesShape(checked(r), r, FACTS).landKeep).toBe(`Keep ${LAND} lands: the curve is middling.`);
  });

  it("is replaced by the app's own sentence when it states another number, and the row still draws the figure", () => {
    const r = reply((x) => { x.landKeep = landLine(`Keep ${LAND + 1} lands: the curve is middling.`); });
    const c = applyStagesShape(checked(r), r, FACTS);
    expect(c.landKeep).toBe(landKeepFallback(landKeepNumber(FACTS)));
    expect(c.evidence?.landKeep).toEqual([]);
    // The renderer reads the figure off the stored line, so a failed model line must not cost the row its number.
    expect(landFigure(c.landKeep!)).toBe(LAND);
    expect(c.landKeep!.length).toBeLessThanOrEqual(STAGES_LIMITS.landKeep);
  });

  it("is replaced when it cites a ref the deck does not have, or marks a card it does not hold", () => {
    const badRef = reply((x) => { x.landKeep = landLine(`Keep ${LAND} lands: the curve is middling.`, ["c99"]); });
    expect(applyStagesShape(checked(badRef), badRef, FACTS).landKeep).toBe(landKeepFallback(landKeepNumber(FACTS)));
    const badMark = reply((x) => { x.landKeep = landLine(`Keep ${LAND} lands, or [[Sol Ring]]: the curve is middling.`); });
    expect(applyStagesShape(checked(badMark), badMark, FACTS).landKeep).toBe(landKeepFallback(landKeepNumber(FACTS)));
  });

  it("is written by the app when the reply has none, and a passing model line is kept over it", () => {
    const none = reply((x) => { delete x.landKeep; });
    const c = applyStagesShape(checked(none), none, FACTS);
    expect(c.landKeep).toBe(landKeepFallback(landKeepNumber(FACTS)));
    expect(landFigure(c.landKeep!)).toBe(LAND);
    const kept = reply();
    expect(applyStagesShape(checked(kept), kept, FACTS).landKeep).toBe(`Keep ${LAND} lands: the curve is middling.`);
  });

  it("stores a failed or missing line's fallback for every deck the function sees, a stage-less reply included", () => {
    const wrongRange = reply((x) => { x.landKeep = landLine("Keep 2 to 4 lands: the curve is middling.", ["c7"]); });
    const c = applyStagesShape(checked(wrongRange), wrongRange, FACTS);
    expect(c.landKeep).toBeDefined();
    expect(landFigure(c.landKeep!)).toBe(LAND);
  });
});

describe("the alternate line (a precon's)", () => {
  const ALTS = ["Spore Frog"];
  const alt = (text: string, evidence: string[] = ["c6"]) => ({ text, evidence });
  const withAlt = (a: { text: string; evidence: string[] } | undefined) => reply((x) => { if (a) x.alternate = a; });

  it("is stored with its marked cards and evidence when the box has alternates and the line names one", () => {
    const r = withAlt(alt("Lead with [[Spore Frog]] and the plan turns to fogging."));
    const c = applyStagesShape(checked(r), r, FACTS, ALTS);
    expect(c.alternate).toBe("Lead with [[Spore Frog]] and the plan turns to fogging.");
    expect(c.evidence?.alternate).toEqual(["k"]);
    expect(c.cards["spore frog"]).toEqual({ oracleId: "k", name: "Spore Frog" });
    expect(c.landKeep).toBeDefined();
  });

  it("is left out when it names none of the alternates, marks a card the deck lacks, or cites a bad ref", () => {
    const wrong = withAlt(alt("Lead with [[Viscera Seer]] instead."));
    expect(applyStagesShape(checked(wrong), wrong, FACTS, ALTS).alternate).toBeUndefined();
    const absent = withAlt(alt("Lead with [[Spore Frog]] or [[Sol Ring]] instead."));
    expect(applyStagesShape(checked(absent), absent, FACTS, ALTS).alternate).toBeUndefined();
    const badRef = withAlt(alt("Lead with [[Spore Frog]] instead.", ["c99"]));
    expect(applyStagesShape(checked(badRef), badRef, FACTS, ALTS).alternate).toBeUndefined();
  });

  it("names and cites EVERY alternate when the box carries more than one, and gives the line 50 more characters for each further one", () => {
    const two = ["Spore Frog", "Viscera Seer"];
    const both = withAlt(alt("Lead with [[Spore Frog]] or [[Viscera Seer]] and the plan turns to fogging.", ["c6", "c3"]));
    const c = applyStagesShape(checked(both), both, FACTS, two);
    expect(c.alternate).toBe("Lead with [[Spore Frog]] or [[Viscera Seer]] and the plan turns to fogging.");
    expect(c.evidence?.alternate).toEqual(["k", "v"]);
    expect(c.cards["viscera seer"]).toEqual({ oracleId: "v", name: "Viscera Seer" });
    const one = withAlt(alt("Lead with [[Spore Frog]] and the plan turns to fogging.", ["c6"]));
    expect(applyStagesShape(checked(one), one, FACTS, two).alternate).toBeUndefined();
    const uncited = withAlt(alt("Lead with [[Spore Frog]] or [[Viscera Seer]] and the plan turns to fogging.", ["c6"]));
    // A missing ref never drops the line (a ref is evidence, not the line's job): the names are what the check reads.
    expect(applyStagesShape(checked(uncited), uncited, FACTS, two).alternate).toBe("Lead with [[Spore Frog]] or [[Viscera Seer]] and the plan turns to fogging.");
    // 144 is too long for two names plus a reason; 194 is the budget with two alternates.
    const filler = (n: number) => `Lead with [[Spore Frog]] or [[Viscera Seer]]${" and fog".repeat(n)}.`;
    const rendered = (t: string) => t.replace(/\[\[|\]\]/g, "").length;
    let n = 1;
    while (rendered(filler(n + 1)) <= 194) n++;
    expect(rendered(filler(n))).toBeGreaterThan(144);
    const long = withAlt(alt(filler(n), ["c6", "c3"]));
    expect(applyStagesShape(checked(long), long, FACTS, two).alternate).toBe(filler(n));
    const tooLong = withAlt(alt(filler(n + 1), ["c6", "c3"]));
    expect(applyStagesShape(checked(tooLong), tooLong, FACTS, two).alternate).toBeUndefined();
  });

  it("is never stored for a deck whose box has no alternates, whatever the reply carries", () => {
    const r = withAlt(alt("Lead with [[Spore Frog]] instead."));
    expect(applyStagesShape(checked(r), r, FACTS).alternate).toBeUndefined();
    expect(applyStagesShape(checked(r), r, FACTS, []).alternate).toBeUndefined();
  });

  it("reaches the prompt option and the repair targets only for a precon", () => {
    expect(stagesPromptOption(FACTS).alternates).toEqual([]);
    expect(stagesPromptOption(FACTS, ALTS).alternates).toEqual(ALTS);
    // The new tip words are a player's deck's alone: in a precon's request they would mark every stored Overview out of date.
    expect(stagesPromptOption(FACTS).tipPairs).toBe(true);
    expect(stagesPromptOption(FACTS, []).tipPairs).toBe(false);
    // Stage 3 already explains Spore Frog, so an alternate line leading with it repeats a card; the line itself
    // is never rewritten, so the stage that shares it is the repair's target.
    const r = withAlt(alt("Lead with [[Spore Frog]] instead and fog every turn."));
    const forPrecon = stagesRepairTargets(checked(r), r, FACTS, { alternates: ALTS });
    expect(forPrecon.sections).toContain("primer");
    expect(forPrecon.reasons.join(" ")).toMatch(/alternate/);
  });

  it("sends a precon whose written backup was dropped (no mark) to the one repair, not a player's deck", () => {
    const r = reply((x) => { x.plans.backups = ["Fog every turn instead."]; });
    const c = applyStagesShape(checked(r), r, FACTS, []);
    expect(c.backup).toBeUndefined();
    expect(stagesRepairTargets(c, r, FACTS, { alternates: [] }).reasons.join(" ")).toMatch(/backup line was dropped/);
    expect(stagesRepairTargets(c, r, FACTS).reasons.join(" ")).not.toMatch(/backup line was dropped/);
  });

  it("sends a precon whose alternate line was dropped to the one repair; a player\'s deck and a stored line are left alone", () => {
    const r = withAlt(alt("Lead with [[Viscera Seer]] instead."));
    const dropped = applyStagesShape(checked(r), r, FACTS, ALTS);
    expect(dropped.alternate).toBeUndefined();
    const t = stagesRepairTargets(dropped, r, FACTS, { alternates: ALTS });
    expect(t.sections).toContain("overview");
    expect(t.reasons.join(" ")).toMatch(/alternate line was missing/);
    expect(stagesRepairTargets(dropped, r, FACTS).reasons.join(" ")).not.toMatch(/alternate line was missing/);
    const good = withAlt(alt("Lead with [[Spore Frog]] and the plan turns to fogging."));
    const stored = applyStagesShape(checked(good), good, FACTS, ALTS);
    expect(stagesRepairTargets(stored, good, FACTS, { alternates: ALTS }).reasons.join(" ")).not.toMatch(/alternate line was missing/);
  });
});

describe("the Primer's counts", () => {
  it("refuses the Primer with wrong_count unless it has three stage lines and two tips", () => {
    const four = reply((x) => { x.primer.strategy.push({ text: "Win with [[Grave Titan]].", evidence: ["c4"] }); });
    const c = applyStagesShape(checked(four), four, FACTS);
    expect(status(c, "primer")).toMatchObject({ status: "refused", reason: "wrong_count" });
    expect(c.primer).toBeNull();
    expect(c.evidence?.strategy).toEqual([]);
    const ok = reply();
    expect(status(applyStagesShape(checked(ok), ok, FACTS), "primer")?.status).toBe("ok");
  });
});

describe("the explained-once pass on what is stored", () => {
  // goodReply names Satyr Wayfinder, Viscera Seer and Spore Frog in the stages AND as Key cards.
  it("drops the Key cards a stage explains and refuses the section left under its minimum", () => {
    const r = reply();
    const c = applyStagesShape(checked(r), r, FACTS);
    expect(c.keyCards).toHaveLength(5);
    const settled = settleStages(c, FACTS);
    expect(settled.keyCards).toBeNull();
    expect(status(settled, "keyCards")).toMatchObject({ status: "refused", reason: "wrong_count" });
    expect(settled.evidence?.keyCards).toEqual([]);
    // Everything else is untouched.
    expect(settled.primer).toEqual(c.primer);
    expect(settled.landKeep).toBe(c.landKeep);
  });

  it("targets the Key cards for the one repair, with the reason", () => {
    const r = reply();
    const c = applyStagesShape(checked(r), r, FACTS);
    const t = stagesRepairTargets(c, r, FACTS);
    expect(t.sections).toContain("keyCards");
    expect(t.reasons.length).toBeGreaterThan(0);
    expect(repairNote(t.reasons)).toContain("each card is explained in one section only");
  });

  it("leaves a kept Key cards section alone when only the Primer was retried", () => {
    const r = reply();
    const c = applyStagesShape(checked(r), r, FACTS);
    const settled = settleStages(c, FACTS, ["primer"]);
    expect(settled.keyCards).toEqual(c.keyCards);
    expect(status(settled, "keyCards")).toEqual(status(c, "keyCards"));
  });

  it("drops the mark, the listed card and the evidence of a tip card a stage already explains", () => {
    const r = reply((x) => {
      x.primer.tips[0] = { text: "[[Satyr Wayfinder]] pairs with [[Sakura-Tribe Elder]] and [[Sylvan Library]] to smooth every draw.", evidence: ["c2", "c8", "c9"] };
    });
    const c = applyStagesShape(checked(r), r, FACTS);
    expect(c.primer?.tips[0].cards).toContain("Satyr Wayfinder");
    expect(c.evidence?.tips[0]).toContain("s");
    const settled = settleStages(c, FACTS);
    expect(settled.primer?.tips[0].text).not.toContain("[[Satyr Wayfinder]]");
    expect(settled.primer?.tips[0].cards).not.toContain("Satyr Wayfinder");
    expect(settled.evidence?.tips[0]).not.toContain("s");
    expect(settled.evidence?.tips[0]).toEqual(["t", "l"]);
  });

  it("is idempotent, so a section retry can run it over sections it kept", () => {
    const r = reply();
    const once = settleStages(applyStagesShape(checked(r), r, FACTS), FACTS);
    expect(settleStages(once, FACTS)).toEqual(once);
  });
});

describe("the prompt option and the stub", () => {
  it("is the iteration-3 shape with no alternates and the deck's own land number", () => {
    expect(stagesPromptOption(FACTS)).toMatchObject({ alternates: [], shape: 3, landKeep: { lands: LAND } });
  });

  it("writes a contract-13 reply that fits the schema and passes the contract-8 validator", () => {
    const out = stubReply(FACTS, "survived", false, true, true);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(stagesSchemaFor(3, []).safeParse(out.value).success).toBe(true);
    expect((out.value as StagesReply).landKeep?.text).toContain(`${LAND} lands`);
    expect(SYNOPSIS_CONTRACT_VERSION_STAGES).toBe(13);
  });
});

describe("a turn the ramp card beside it cannot pay for", () => {
  it("is taken out of the overview and the stage line, so neither is sent to the repair", () => {
    const facts = { ...FACTS, cards: FACTS.cards.map((c) => (c.name === "Eternal Witness" ? { ...c, manaValue: 4, categories: ["ramp" as const] } : c)) };
    const r = reply((x) => {
      x.overview = "[[Eternal Witness]] brings out [[Meren of Clan Nel Toth]] around turn 4, who wins by grinding.";
      x.primer.strategy[0] = { text: "Cast [[Eternal Witness]], then land [[Meren of Clan Nel Toth]] around turn 4.", evidence: ["c5", "c1"] };
    });
    const c = applyStagesShape(validateSynopsisV8(r, facts, CATALOG), r, facts);
    expect(c.overview).toBe("[[Eternal Witness]] brings out [[Meren of Clan Nel Toth]], who wins by grinding.");
    expect(c.primer?.strategy[0]).toBe("Cast [[Eternal Witness]], then land [[Meren of Clan Nel Toth]].");
    expect(stagesRepairTargets(c, r, facts).reasons.filter((t) => t.includes("gives turn"))).toEqual([]);
  });
});

describe("the tip words a prompt carries", () => {
  const system = (alternates?: readonly string[]) => buildSynopsisPrompt(FACTS, undefined, { v2: true, contract8: true, stages: stagesPromptOption(FACTS, alternates) }).system;
  it("ask a player's deck for two cards in every tip, and leave a precon's prompt as it was", () => {
    expect(system()).toContain('"trick" for a smaller play between its two cards');
    expect(system()).toContain("EVERY tip, a trick included, marks at least 2 different cards");
    expect(system()).not.toContain("one-card play");
    expect(system([])).toContain('"trick" for a one-card play');
    expect(system([])).not.toContain("EVERY tip, a trick included");
  });
});

describe("How this deck wins, in a player's Overview", () => {
  const said = { words: { note: "Win with the graveyard.", tagline: null } };

  it("is asked for only when the caller asks, so a precon's prompt does not change", () => {
    const build = (alternates?: readonly string[], wins?: Parameters<typeof stagesPromptOption>[2]) => buildSynopsisPrompt(FACTS, undefined, { v2: true, contract8: true, stages: stagesPromptOption(FACTS, alternates, wins) });
    expect(build(undefined, said).system).toContain("HOW THIS DECK WINS");
    expect(build(undefined, said).user).toContain("Win with the graveyard.");
    expect(build().system).not.toContain("HOW THIS DECK WINS");
    expect(build([]).system).not.toContain("HOW THIS DECK WINS");
  });

  it("is stored with its cards in the card map, and left out without refusing anything when it does not hold up", () => {
    const wins = { text: "Fill the graveyard. Then bring it all back.", parts: [{ label: "Fill it", cards: ["Satyr Wayfinder"] }, { label: "Bring it back", cards: ["Eternal Witness", "Bog Witch"] }] };
    const reply = goodReply();
    const facts: SynopsisFacts = { ...FACTS, cards: [...FACTS.cards, { oracleId: "w", name: "Bog Witch", typeLine: "Creature", quantity: 1, categories: [], oracleText: null }] };
    const base = checked(reply);
    const stored = applyStagesShape(base, { ...reply, wins }, facts);
    expect(stored.wins?.parts.map((p) => p.cards.map((c) => c.oracleId))).toEqual([["s"], ["e", "w"]]);
    // Bog Witch is named nowhere else in the reply.
    expect(base.cards).not.toHaveProperty("bog witch");
    expect(stored.cards["bog witch"]).toEqual({ oracleId: "w", name: "Bog Witch" });
    const without = applyStagesShape(base, { ...reply, wins: { ...wins, text: "" } }, facts);
    expect(without.wins).toBeUndefined();
    expect(without.verdicts).toEqual(stored.verdicts);
  });
});
