import { describe, expect, it } from "vitest";

import {
  buildFitsReadPrompt, fitsReadCandidates, jobCounts, FITS_READ_SENTENCE_MAX_CHARS, FITS_READ_TOP, validFitsRead,
  type FitsReadInputs, type FitsReadReply,
} from "./fits-read";
import { leadingThemes, planText } from "./fits-read-load";
import type { FitDeck, FitsRead } from "./fits";
import type { Job } from "../labels/types";
import { id, SUBJECT, KRENKO, card, deck, goblins, kratos, omnath, subject, inputs } from "./fits-read.fixture";

const pick = (over: Partial<FitsReadReply["picks"][number]> = {}): FitsReadReply["picks"][number] => ({
  deck: "D1", basis: [], sentence: "Every loyalty turn adds a body for {C1} to double.", cites: [{ key: "C1", job: "tokens" }], ...over,
});

function run(picks: FitsReadReply["picks"], layout: "per-press" | "cached-decks" = "per-press", inp = inputs()) {
  const prompt = buildFitsReadPrompt(inp, layout);
  return { prompt, ...validFitsRead({ reply: { picks }, prompt, inputs: inp }) };
}

describe("fitsReadCandidates", () => {
  const fit = (id: string): FitDeck => ({ id, name: id, commanders: [], need: null, reason: null });
  const read = (legal: boolean): Pick<FitsRead, "card" | "fits"> => ({
    card: { oracleId: SUBJECT, name: "x", colorIdentity: [], commanderLegal: legal, role: "other" },
    fits: [fit("a"), fit("b")],
  });
  it("is loadFits' open set, in its order", () => {
    expect(fitsReadCandidates(read(true)).map((f) => f.id)).toEqual(["a", "b"]);
  });
  it("is empty when the card is not commander-legal", () => {
    expect(fitsReadCandidates(read(false))).toEqual([]);
  });
});

describe("buildFitsReadPrompt", () => {
  it("per-press: rules alone in the system prompt, candidates' blocks in the user message, no deck names", () => {
    const p = buildFitsReadPrompt(inputs(), "per-press");
    expect(p.cacheSystem).toBe(false);
    expect(p.system).not.toContain("Krenko");
    expect(p.user).toContain("D1\nCommander C1 Krenko, Mob Boss");
    expect(p.user).not.toContain("deck-goblins");
    expect(p.user).not.toContain("Omnath");
    expect([...p.deckOf]).toEqual([["D1", "deck-goblins"], ["D2", "deck-kratos"]]);
    expect(p.user).toContain("Key cards: C4.");
    // The cut is asked for apart (`fits-cut.ts`), so nothing here speaks of one.
    expect(`${p.system}\n${p.user}`).not.toMatch(/\bcut\b/i);
  });
  it("gives the Key cards their text, and leaves it out rather than pass the ceiling", () => {
    const base = inputs();
    const withKey = (oracleText: string) => ({ ...base, decks: base.decks.map((d) => ({ ...d, list: d.list.map((c) => (d.keyCardIds.includes(c.oracleId) ? { ...c, oracleText } : { ...c, oracleText: "Only a list card." })) })) });
    const p = buildFitsReadPrompt(withKey("When this enters,\ndraw a card."), "per-press");
    expect(p.user).toContain("Key cards: C4.\nC4 text: When this enters, / draw a card.\nList:");
    expect(p.user).not.toContain("Only a list card.");
    expect(buildFitsReadPrompt(withKey("x".repeat(400_000)), "per-press").user).not.toContain("C4 text:");
  });
  it("cached-decks: every deck in a byte-stable system prompt, the candidates by key in the user message", () => {
    const a = buildFitsReadPrompt(inputs(), "cached-decks");
    const b = buildFitsReadPrompt(inputs(["deck-kratos"]), "cached-decks");
    expect(a.cacheSystem).toBe(true);
    expect(a.system).toContain("Omnath");
    expect(a.system).toContain("Plan: none written.\nCards by job: ramp 1, tokens 1.");
    expect(a.system).toBe(b.system);
    expect(a.user).toContain("Candidate decks: D1, D2.");
    expect(b.user).toContain("Candidate decks: D2.");
  });
});

describe("validFitsRead", () => {
  it("keeps a pick citing a deck card by key, with its cites resolved and its cut left to the cut step", () => {
    const r = run([pick()]);
    expect(r.drops).toEqual({});
    expect(r.picks).toEqual([{
      deckId: "deck-goblins",
      parts: [{ text: "Every loyalty turn adds a body for " }, { card: KRENKO }, { text: " to double." }],
      cut: null,
      cites: [{ oracleId: KRENKO, job: "tokens" }],
    }]);
  });

  it("says picks, a no-fit when the model named no deck, and failed when every named deck failed (F5)", () => {
    expect(run([pick()]).outcome).toBe("picks");
    expect(run([]).outcome).toBe("noFit");
    expect(run([pick({ deck: "D9" })]).outcome).toBe("failed");
  });

  it("1: drops a deck key never shown, a shown non-candidate, and a repeat", () => {
    expect(run([pick({ deck: "D9" })]).drops).toEqual({ unknownDeck: 1 });
    // Cached layout shows Omnath (D3) but it is not a candidate.
    expect(run([pick({ deck: "D3", sentence: "Lands {C9} love it.", cites: [] })], "cached-decks").drops).toEqual({ notCandidate: 1 });
    expect(run([pick(), pick()]).drops).toEqual({ duplicateDeck: 1 });
  });

  it("2: drops a card key from another deck, in the sentence or a cite, or by name", () => {
    // C6 is Kratos, D2's commander.
    expect(run([pick({ sentence: "Pairs with {C6}." })]).drops).toEqual({ cardOutsideDeck: 1 });
    expect(run([pick({ cites: [{ key: "C7", job: "spellslinger" }] })]).drops).toEqual({ cardOutsideDeck: 1 });
    expect(run([pick({ sentence: "With {C1} and Guttersnipe it drains." })]).drops).toEqual({ cardOutsideDeck: 1 });
    // The card itself may be named by key.
    expect(run([pick({ sentence: "{C9} makes a goblin for {C1}." })]).drops).toEqual({});
  });

  it("2: a card of the deck's written outright, any case or as a possessive, is drawn as that card", () => {
    const r = run([pick({ sentence: "Ajani unrelenting's tokens join Goblin Instigator's for {C1}." })]);
    expect(r.drops).toEqual({});
    expect(r.picks[0].parts).toEqual([
      { card: SUBJECT }, { text: "'s tokens join " }, { card: id(11) }, { text: "'s for " }, { card: KRENKO }, { text: "." },
    ]);
    // Another deck's card is still refused, possessive or not.
    expect(run([pick({ sentence: "With {C1} and Guttersnipe's drain." })]).drops).toEqual({ cardOutsideDeck: 1 });
  });

  it("7: drops a keyword credited to a card whose text and keywords lack it, and keeps a true one", () => {
    const base = inputs();
    const flyer = { ...base.decks[0].list[0], oracleText: "Flying. When this enters, create a Goblin.", keywords: ["Flying"] };
    const ground = { ...base.decks[0].list[0], oracleText: "When this enters, create a Goblin.", keywords: [] };
    const withFirst = (c: typeof flyer) => ({ ...base, decks: [{ ...base.decks[0], list: [c, ...base.decks[0].list.slice(1)] }, ...base.decks.slice(1)] });
    const line = pick({ sentence: "{C2} has flying, so {C1} swings over blockers." });
    expect(run([line], "per-press", withFirst(ground)).drops).toEqual({ keywordClaim: 1 });
    expect(run([line], "per-press", withFirst(flyer)).drops).toEqual({});
    // A card loaded without its text decides nothing.
    expect(run([line]).drops).toEqual({});
    // Checked against the card the key named, not another card that shares its name.
    const twin = { ...flyer, oracleId: id(99) };
    const shared = { ...withFirst(ground), decks: [...withFirst(ground).decks.slice(0, 1), { ...kratos, list: [twin, ...kratos.list] }, omnath] };
    expect(run([line], "per-press", shared).drops).toEqual({ keywordClaim: 1 });
  });

  it("4: drops a quote the deck's plan does not hold", () => {
    expect(run([pick({ sentence: "It helps the deck \"go wide with goblins\" through {C1}." })]).drops).toEqual({ falseQuote: 1 });
    expect(run([pick({ sentence: "It helps the deck \"Go wide with goblins\"." })]).drops).toEqual({});
    expect(run([pick({ sentence: "It helps the deck “swing with haste” turn after turn." })]).drops).toEqual({});
    // A quote that wraps the whole plan in words of its own is not in the plan.
    expect(run([pick({ sentence: "It helps the deck \"Go wide with goblins, then swing with haste. and draw cards\"." })]).drops).toEqual({ falseQuote: 1 });
  });

  it("4: a deck with no plan has nothing to quote", () => {
    const inp = inputs(["deck-goblins"]);
    inp.decks = [{ ...goblins, plan: null }, kratos, omnath];
    expect(run([pick({ sentence: "It helps the deck \"Go wide with goblins\"." })], "per-press", inp).drops).toEqual({ falseQuote: 1 });
  });

  it("5: keeps a sentence that names no card when cards of the deck stand behind it, and never draws them", () => {
    const r = run([pick({ basis: ["C1", "C2"], sentence: "It makes a body every turn, and this deck pays off each one.", cites: [] })]);
    expect(r.drops).toEqual({});
    expect(r.picks[0].parts).toEqual([{ text: "It makes a body every turn, and this deck pays off each one." }]);
    // The card asked about is not the deck's, and another deck's card is refused.
    expect(run([pick({ basis: ["C9"], sentence: "It makes a body every turn.", cites: [] })]).drops).toEqual({ noCitation: 1 });
    expect(run([pick({ basis: ["C6"], sentence: "It makes a body every turn.", cites: [] })]).drops).toEqual({ cardOutsideDeck: 1 });
  });

  it("5: drops a sentence with nothing of the deck behind it", () => {
    expect(run([pick({ sentence: "It makes tokens every turn." })]).drops).toEqual({ noCitation: 1 });
    // The card itself alone is not a citation of the deck.
    expect(run([pick({ sentence: "{C9} makes tokens every turn." })]).drops).toEqual({ noCitation: 1 });
  });

  it("6: drops a digit, a percentage, a score word, a rank, a stray brace, or an over-long sentence", () => {
    expect(run([pick({ sentence: "Adds 2 bodies for {C1}." })]).drops).toEqual({ figureOrScore: 1 });
    expect(run([pick({ sentence: "A great partner for {C1}." })]).drops).toEqual({ figureOrScore: 1 });
    expect(run([pick({ sentence: "The top pick for {C1}." })]).drops).toEqual({ figureOrScore: 1 });
    expect(run([pick({ sentence: "Feeds {C1} and {D2}." })]).drops).toEqual({ malformed: 1 });
    // A quote the parse did not take is never drawn unchecked: unclosed, or spanning a card token.
    expect(run([pick({ sentence: 'With {C1}, the plan says "invented text.' })]).drops).toEqual({ malformed: 1 });
    expect(run([pick({ sentence: 'The plan says "goes wide with {C1} and more".' })]).drops).toEqual({ malformed: 1 });
    const long = `Feeds {C1} ${"and keeps feeding ".repeat(20)}`.slice(0, FITS_READ_SENTENCE_MAX_CHARS + 10);
    expect(run([pick({ sentence: long })]).drops).toEqual({ tooLong: 1 });
    // A few words over what the prompt asks for is still a pick: refused, it failed a run it was the only deck of (2026-12-29).
    const over = `Feeds {C1} ${"and keeps feeding ".repeat(20)}`.slice(0, 260).trim();
    expect(run([pick({ sentence: over })]).drops).toEqual({});
  });

  it("7: drops a cite whose job the card's labels lack", () => {
    expect(run([pick({ cites: [{ key: "C1", job: "removal" }] })]).drops).toEqual({ jobMismatch: 1 });
    // The card itself is checked against its own labels.
    expect(run([pick({ cites: [{ key: "C9", job: "draw" }] })]).drops).toEqual({});
    expect(run([pick({ cites: [{ key: "C9", job: "ramp" }] })]).drops).toEqual({ jobMismatch: 1 });
  });

  it("keeps at most the top, the rest counted", () => {
    const decks = Array.from({ length: FITS_READ_TOP + 1 }, (_, i) => deck(`d${i}`, `Cmd ${i}`, id(100 + i), [card(200 + i, `Card ${i}`)]));
    const inp: FitsReadInputs = { card: subject, decks, candidates: decks.map((d) => ({ deckId: d.deckId, need: null, inclusion: null })) };
    const prompt = buildFitsReadPrompt(inp, "per-press");
    const picks = decks.map((_, i) => pick({ deck: `D${i + 1}`, sentence: `Feeds {C${2 * i + 1}}.`, cites: [] }));
    const r = validFitsRead({ reply: { picks }, prompt, inputs: inp });
    expect(r.picks).toHaveLength(FITS_READ_TOP);
    expect(r.drops).toEqual({ tooMany: 1 });
  });
});

describe("a deck the reply weighed as no real fit", () => {
  const weigh = (fits: Record<string, "several" | "anywhere">, picks: FitsReadReply["picks"]) => {
    const prompt = buildFitsReadPrompt(inputs(), "per-press");
    return validFitsRead({ reply: { weighed: Object.entries(fits).map(([deck, fit]) => ({ deck, here: "h", fit })), picks }, prompt, inputs: inputs() });
  };
  it("is left out, and a read that named no other found no fit rather than failed", () => {
    expect(weigh({ D1: "several" }, [pick()]).outcome).toBe("picks");
    expect(weigh({ D1: "anywhere" }, [pick()])).toEqual({ outcome: "noFit", picks: [], returned: 0, drops: { weakFit: 1 } });
  });
  it("is left out when it was never weighed, and a deck never shown is still an invention", () => {
    expect(weigh({ D2: "several" }, [pick()]).drops).toEqual({ weakFit: 1 });
    expect(weigh({ D1: "several" }, [pick({ deck: "D9" })])).toMatchObject({ outcome: "failed", drops: { unknownDeck: 1 } });
  });
  it("does not count toward a thin read, which would refund a sound one", () => {
    expect(weigh({ D1: "several", D2: "anywhere" }, [pick(), pick({ deck: "D2" })])).toMatchObject({ returned: 1, drops: { weakFit: 1 } });
  });
});

describe("planText, leadingThemes and jobCounts", () => {
  it("draws marks as names and appends the strategy", () => {
    expect(planText({ overview: "Go wide with [[Krenko, Mob Boss]].", primer: { strategy: ["Cast [[Sol Ring]]."], mulligan: { keep: [], sendBack: [] }, tips: [] } }))
      .toBe("Go wide with Krenko, Mob Boss. Strategy: Cast Sol Ring.");
    expect(planText({ overview: null, primer: null })).toBeNull();
  });
  it("counts theme labels over the deck, most first, roles ignored", () => {
    const job = (space: "role" | "theme", kind: string) => ({ space, kind }) as unknown as Job;
    const labels = new Map([
      ["a", [job("theme", "tokens"), job("role", "draw")]],
      ["b", [job("theme", "tokens"), job("theme", "haste")]],
    ]);
    expect(leadingThemes([{ oracleId: "a" }, { oracleId: "b" }], labels)).toEqual([{ kind: "tokens", n: 2 }, { kind: "haste", n: 1 }]);
  });
  it("counts every job over the deck and its commander, most first, a card once a job and lands left out", () => {
    const d = deck("d", "Lead", id(40), [card(41, "A", ["tokens", "draw", "draw"]), card(42, "B", ["draw"]), card(43, "C", ["land"])]);
    expect(jobCounts(d)).toEqual([{ kind: "draw", n: 2 }, { kind: "tokens", n: 2 }]);
  });
  it("gives the counts beside a written plan too", () => {
    expect(buildFitsReadPrompt(inputs(), "per-press").user).toContain("Plan (the deck's written Overview): Go wide with goblins, then swing with haste.\nCards by job: ");
  });
});
