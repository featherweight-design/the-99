import { describe, expect, it } from "vitest";

import { swapToolsCopy } from "../copy/swap-tools";
import type { StandInsRead } from "./gather";
import { abilitiesLost, listWords, loadingStatus, rulesText, sheetModel } from "./sheet-model";
import type { CardRow, StandIn } from "./stand-ins";

const copy = swapToolsCopy.sheet;
const card = (name: string, typeLine = "Instant", oracleText = "", cmc = 2): CardRow =>
  ({ oracleId: `id-${name}`, name, typeLine, oracleText, keywords: [], cmc, imageUri: null });
const standIn = (name: string, over: Partial<StandIn> = {}): StandIn => ({
  card: card(name), free: false, soft: 0, owned: 0, cents: 300, foilOnly: false, inclusion: null,
  synergy: null, shared: ["removal"], sharedThemes: [], extra: [], missing: [], once: [], rung: null, drawbacks: [], givesUp: [],
  credit: 1, advisory: 0, lostMethods: [], staysTapped: false, likeness: 0.5, fit: 0.5, ...over,
} as StandIn);
const read = (over: Partial<StandInsRead>): StandInsRead => ({
  job: { kind: "spell", roles: ["removal"], mv: 2 }, originalCents: 1500, jobRoles: ["removal"], picks: [], more: [],
  original: card("Anguished Unmaking"), commanders: ["Gishath"], newestAsOf: new Date(), ...over,
} as StandInsRead);
/** One pick's lines, against an original. */
const pick = (over: Partial<StandInsRead>, s: StandIn) => sheetModel(read({ ...over, picks: [s] })).picks[0];

describe("the stand-ins sheet's model", () => {
  it("joins words the way the copy reads them", () => {
    expect(listWords(["white"], "and")).toBe("white");
    expect(listWords(["white", "red"], "and")).toBe("white and red");
    expect(listWords(["Plains", "Island", "Swamp"], "or")).toBe("Plains, Island, or Swamp");
  });

  it("prints the front face's text as one paragraph, with no reminder text", () => {
    expect(rulesText({ oracleText: "Haste (It can attack at once.)\nWhen this creature enters, draw a card.\n//\n{T}: Add {G}." }))
      .toBe("Haste. When this creature enters, draw a card.");
    expect(rulesText({ oracleText: null })).toBe("");
  });

  it("leads with the picks, says what each saves, and keeps the rest behind a press", () => {
    const m = sheetModel(read({
      picks: [standIn("Path", { cents: 250 }), standIn("Swords", { free: true, cents: null })],
      more: [standIn("Chaos Warp"), standIn("Terminate")],
    }));
    expect(m.heading).toBe(copy.closestTo("Anguished Unmaking"));
    expect(m.headingNote).toBe(copy.halfPrice);
    // A pick over half the price drops the note that says otherwise.
    expect(sheetModel(read({ picks: [standIn("Path", { cents: 800 })] })).headingNote).toBe("");
    // A free copy saves the whole price and says `free` instead.
    expect(m.picks.map((p) => [p.name, p.saves])).toEqual([["Path", copy.saves("$12.50")], ["Swords", null]]);
    expect(m.more.map((r) => r.name)).toEqual(["Chaos Warp", "Terminate"]);
    expect(m.seeMore).toBe(copy.seeMore(2));
    expect(m).toMatchObject({ lead: null, noneClose: null, sentence: null, foot: true });
  });

  it("draws no press when the picks are all there is", () => {
    expect(sheetModel(read({ picks: [standIn("Path")] })).seeMore).toBeNull();
  });

  // Hugh's Q2: no % on a stand-in, so a card this commander's decks play often is said in words.
  it("says a commander's decks often play a pick from 20% up, by the name players use, a pair as A + B", () => {
    const at = (inclusion: number | null, commanders: string[]) => pick({ commanders }, standIn("Path", { inclusion })).played;
    expect(at(20, ["Kaervek the Merciless"])).toBe(copy.oftenPlayed("Kaervek"));
    expect(at(60, ["Kaalia of the Vast"])).toBe(copy.oftenPlayed("Kaalia"));
    expect(at(41.6, ["Yuriko, the Tiger's Shadow"])).toBe(copy.oftenPlayed("Yuriko"));
    expect(at(41.6, ["Tymna the Weaver", "Thrasios, Triton Hero"])).toBe(copy.oftenPlayed("Tymna + Thrasios"));
    expect(at(19.9, ["Gishath"])).toBeNull();
    expect(at(null, ["Gishath"])).toBeNull();
  });
});

describe("what a spell keeps and costs", () => {
  it("names the jobs kept and lost once each, never the same word in both", () => {
    const p = pick({}, standIn("Path", { shared: ["removal", "draw"], sharedThemes: ["etbDraw"], missing: ["draw", "haste", "finisher"] }));
    expect(p.keeps).toEqual([copy.keeps.jobs(`${copy.job.removal} and ${copy.job.draw}`)]);
    expect(p.costs).toEqual([copy.costs.loses(`${copy.job.haste} and ${copy.job.finisher}`)]);
  });

  it("calls evasion by the keyword both cards grant, and by the family's word when they differ", () => {
    const original = card("Hoof", "Creature", "Creatures you control gain trample.");
    const keeps = (text: string) => pick({ original }, standIn("A", { card: card("A", "Sorcery", text), shared: ["evasion"] })).keeps;
    expect(keeps("Creatures you control gain trample.")).toEqual([copy.keeps.jobs(copy.evasionWord.trample)]);
    expect(keeps("Creatures you control gain flying.")).toEqual([copy.keeps.jobs(copy.job.evasion)]);
  });

  it("says what a search still finds, where it goes instead, and its extra cost, in that order after the mana", () => {
    const original = card("Demonic Tutor", "Sorcery", "Search your library for a card, put that card into your hand, then shuffle.");
    const tutor = (text: string, cmc = 2) => pick({ original }, standIn("T", { card: card("T", "Sorcery", text, cmc), shared: ["tutor"] }));
    expect(tutor("Search your library for a card, put that card into your hand, then shuffle.", 4))
      .toMatchObject({ keeps: [copy.keeps.findsAny], costs: [copy.costs.moreMana(2)] });
    const top = tutor("As an additional cost to cast this spell, sacrifice a creature.\nSearch your library for a card, then shuffle and put that card on top.", 3);
    expect(top.costs).toEqual([
      copy.costs.moreMana(1), copy.costs.goesTo(copy.place.top, copy.usual.hand), copy.costs.alsoHaveTo("sacrifice a creature"),
    ]);
    expect(tutor("Search your library for an Equipment card, reveal it, put it into your hand, then shuffle.").keeps)
      .toEqual([copy.keeps.finds("an Equipment card")]);
  });

  it("falls back to the job's own word for a tutor whose text searches nothing", () => {
    expect(pick({}, standIn("T", { shared: ["tutor"] })).keeps).toEqual([copy.keeps.jobs(copy.job.tutor)]);
  });

  it("says which answer a labelled removal pick does not give (Q3), after the jobs it loses", () => {
    expect(pick({}, standIn("Unsummon", { lostMethods: ["exile"], missing: ["draw"] })).costs)
      .toEqual([copy.costs.loses(copy.job.draw), copy.method.exile]);
  });
});

describe("what a land keeps and costs", () => {
  const WR = { job: { kind: "land", colors: ["W", "R"] }, original: card("Plateau", "Land — Mountain Plains", "", 0) } as Partial<StandInsRead>;
  const land = (name: string, over: Partial<StandIn> = {}, text = "") =>
    standIn(name, { card: card(name, "Land", text, 0), shared: [], rung: 2, ...over });

  it("says it makes the original's one, two or more colors", () => {
    const keeps = (colors: ("W" | "U" | "B")[]) => pick({ ...WR, job: { kind: "land", colors } }, land("A")).keeps;
    expect(keeps(["B"])).toEqual([copy.keeps.oneColor("black")]);
    expect(keeps(["W", "B"])).toEqual([copy.keeps.bothColors]);
    expect(keeps(["W", "U", "B"])).toEqual([copy.keeps.allColors]);
  });

  it("says how it enters, in the card's own condition with its land types capitalized and its counts as figures", () => {
    const costs = (condition: string) => pick(WR, land("A", { drawbacks: [{ kind: "entersTappedUnless", condition }] })).costs;
    expect(costs("you control a mountain or a plains")).toEqual([copy.costs.entersTappedUnless("you control a Mountain or a Plains")]);
    expect(costs("you control two or more other lands")).toEqual([copy.costs.entersTappedUnless("you control 2 or more other lands")]);
    expect(costs("it's your first, second, or third turn of the game")).toEqual([copy.costs.entersTappedUnless(copy.costs.early)]);
    expect(costs("you revealed a soldier card this way or you control a soldier")).toEqual([copy.costs.entersTappedUnless(copy.costs.revealed("Soldier"))]);
    expect(pick(WR, land("A", { drawbacks: [{ kind: "entersTapped" }] })).costs).toEqual([copy.costs.entersTapped]);
  });

  it("says a life or damage cost once for colored mana, or names the colors when it is only some", () => {
    const costs = (colors: ("W" | "U" | "B" | "R" | "G")[]) => pick(WR, land("A", { drawbacks: [{ kind: "damage", amount: 1, colors }] })).costs;
    expect(costs(["R", "W"])).toEqual([copy.costs.life(1, copy.costs.coloredMana)]);
    expect(costs(["R"])).toEqual([copy.costs.life(1, "red")]);
    // Murmuring Bosk for Gaea's Cradle: only the colors the original never made cost life.
    expect(costs(["B"])).toEqual([]);
  });

  it("says what a color waits for: every color, or the one", () => {
    const tainted = "{T}: Add {C}.\n{T}: Add {R} or {W}. Activate only if you control a Swamp.";
    expect(pick(WR, land("Peak", {}, tainted)).costs).toEqual([copy.costs.needs("a Swamp", copy.costs.coloredMana)]);
    const verge = "{T}: Add {R}.\n{T}: Add {W}. Activate only if you control a Mountain or a Plains.";
    expect(pick(WR, land("Verge", {}, verge)).costs).toEqual([copy.costs.needs("a Mountain or a Plains", "white")]);
  });

  it("names what a utility land did that it does not, and counts what no pattern names (H3, ruling 6)", () => {
    expect(pick(WR, land("A", { givesUp: [{ kind: "named", label: "its channel ability" }] })).costs).toEqual([copy.costs.losesAbilities("its channel ability")]);
    expect(abilitiesLost([{ kind: "named", label: copy.job.draw }, { kind: "quoted", text: "At the beginning…" }, { kind: "quoted", text: "Another…" }]))
      .toEqual([copy.costs.losesAbilities(`${copy.job.draw} and ${copy.otherAbilities(2, true)}`)]);
    expect(abilitiesLost([])).toEqual([]);
  });

  it("reads a fetch by the types it finds, a basic-only one saying so first", () => {
    const p = pick({ job: { kind: "fetch", types: ["mountain", "forest"], basicOnly: false }, original: card("Wooded Foothills", "Land") },
      land("Evolving Wilds", { drawbacks: [{ kind: "entersTapped" }, { kind: "basicOnly" }] }));
    expect(p.keeps).toEqual([copy.keeps.finds("a Mountain or Forest card")]);
    expect(p.costs).toEqual([copy.costs.basicOnly, copy.costs.entersTapped]);
  });

  it("keeps the one catch a row must not hide: a land that stays tapped", () => {
    const m = sheetModel(read({ ...WR, more: [land("Sticky", { staysTapped: true, rung: 4 }), land("Fine")] }));
    expect(m.more.map((r) => r.note)).toEqual([copy.costs.staysTapped, null]);
  });
});

describe("when nothing comes close", () => {
  it("says so by the card's short name, and offers the cards that do part of its job", () => {
    const m = sheetModel(read({ original: card("Birgi, God of Storytelling // Harnfel, Horn of Bounty", "Legendary Creature"), more: [standIn("A"), standIn("B")] }));
    expect(m.noneClose).toBe(copy.noneClose.body("Birgi"));
    expect(m.seeMore).toBe(copy.seePart(2));
    expect(m.foot).toBe(true);
    const nothing = sheetModel(read({}));
    expect(nothing).toMatchObject({ noneClose: copy.noneClose.body("Anguished Unmaking"), seeMore: null, foot: false, sentence: null });
  });

  it("counts one card as one", () => {
    expect(copy.seePart(1)).toMatch(/^See 1 card that does /);
  });

  it("says why there are no stand-ins for a card with no role, spell or land", () => {
    expect(sheetModel(read({ job: { kind: "none" }, original: card("Smothering Tithe", "Enchantment") })).sentence).toBe(copy.noRole("Smothering Tithe"));
    expect(sheetModel(read({ job: { kind: "none" }, original: card("Strip Mine", "Land") })).sentence).toBe(copy.noRoleLand("Strip Mine"));
    // The front face decides: a spell whose back face is a land is a spell.
    expect(sheetModel(read({ job: { kind: "none" }, original: card("Some Spell // Some Land", "Sorcery // Land") })).sentence)
      .toBe(copy.noRole("Some Spell // Some Land"));
  });

  it("says a card whose every job is limited to cards the deck doesn't play has no job here (E1)", () => {
    const lord = sheetModel(read({ jobRoles: [], original: card("Wolf Lord", "Creature — Wolf") }));
    expect(lord).toMatchObject({ picks: [], more: [], noneClose: null, foot: false, sentence: copy.noJobHere("Wolf Lord") });
  });

  it("lists free copies only for a sold-out original, cites no price, and never calls it worth keeping (F5)", () => {
    const some = sheetModel(read({ originalCents: null, picks: [standIn("Swords", { free: true })] }));
    expect(some).toMatchObject({ lead: copy.leadSoldOut, headingNote: "" });
    expect(some.picks[0].saves).toBeNull();
    expect(sheetModel(read({ originalCents: null, more: [standIn("Swords", { free: true })] }))).toMatchObject({ lead: copy.leadSoldOut, noneClose: null });
    expect(sheetModel(read({ originalCents: null })).sentence).toBe(copy.soldOutNone("Anguished Unmaking"));
  });
});

it("names a spell's job while loading, and waits for the read on a land", () => {
  expect(loadingStatus("ramp")).toBe(copy.loadingSpells("ramp"));
  expect(loadingStatus("land")).toBeNull();
  expect(loadingStatus("other")).toBeNull();
});
