import { describe, expect, it } from "vitest";

import { PLAN_LINE, WINS_LINE } from "./plan-line";
import { LOOK_INPUT_TOKENS, fitReason, lookVerdictOf, lookVerdicts, namedInReasons, prepareLook, type LookCard, type LookFlag } from "./second-look";

const flag = (card: string, over: Partial<LookFlag> = {}): LookFlag => ({ list: "in", card, problem: "p", weight: "misleads", fix: "drop", ...over });
const facts = (id: string): LookCard => ({ name: id, manaCost: "{1}{G}", typeLine: "Creature", text: `${id} text` });
const read = async (ids: readonly string[]) => new Map(ids.map((id) => [id, facts(id)]));
const input = {
  read, commanderIds: ["Boss"], deck: ["Boss", "Helper", "Bystander", "Out"].map((name) => ({ oracleId: name, name })),
  request: null, intent: null, reasonMax: 200, adds: [{ oracleId: "In", reason: "Works with Helper." }], cuts: [{ oracleId: "Out", reason: "Slow." }],
};

describe("lookVerdicts", () => {
  it("counts only what would mislead, on the list asked about", () => {
    const v = lookVerdicts({ flags: [flag("A"), flag("B", { weight: "minor" }), flag("C", { list: "out" })] }, "in");
    expect([...v.keys()]).toEqual(["a"]);
  });

  it("keeps a corrected reason, empty when none came, and drops the card when another flag does", () => {
    const v = lookVerdicts({ flags: [
      flag("A", { fix: "reword", reason: " Right. " }), flag("B", { fix: "reword", reason: " " }),
      flag("C", { fix: "reword", reason: "Right." }), flag("C"), flag("D"), flag("D", { fix: "reword", reason: "Right." }),
    ] }, "in");
    expect(lookVerdictOf(v, "A")).toEqual({ fix: "reword", reason: "Right." });
    expect(lookVerdictOf(v, "B")).toEqual({ fix: "reword", reason: "" });
    expect(lookVerdictOf(lookVerdicts({ flags: [flag("A", { fix: "reword", reason: "Right.", argues: "against" })] }, "in"), "A")).toEqual({ fix: "drop" });
    expect(lookVerdictOf(lookVerdicts({ flags: [flag("A", { fix: "reword", reason: "Right.", argues: "for" })] }, "in"), "A")).toEqual({ fix: "reword", reason: "Right." });
    // A cut's reason says what is wrong with the card, which is the case for the cut.
    expect(lookVerdictOf(lookVerdicts({ flags: [flag("A", { list: "out", fix: "reword", reason: "Right.", argues: "against" })] }, "out"), "A")).toEqual({ fix: "reword", reason: "Right." });
    for (const name of ["C", "D"]) expect(lookVerdictOf(v, name)).toEqual({ fix: "drop" });
  });

  it("takes off a cut whose reason missed what the card gives the deck, and leaves one that owns up to it", () => {
    const out = (["missed", "admits_it", "nothing_to_miss"] as const).map((reason, i) => ({ card: `Cut ${i}`, gives: "g", reason }));
    const v = lookVerdicts({ out, flags: [flag("Cut 0", { list: "out", fix: "reword", reason: "Right." })] }, "out");
    expect([...v]).toEqual([["cut 0", { fix: "drop", missed: true }]]);
    expect(lookVerdicts({ out, flags: [] }, "in").size).toBe(0);
  });

  it("puts back cuts of a kind an addition works off, past the few that may go, and never one the reply did not count", () => {
    const cuts = ["Spell 1", "Spell 2", "Spell 3", "Spell 4", "Spell 5"];
    const clash = (put_back: string[]) => lookVerdicts({ flags: [], clashes: [{ card: "Payoff", needs: "spells", cuts, put_back }] }, "out");
    expect([...clash(["Spell 5", "Spell 1"])]).toEqual([["spell 5", { fix: "drop", missed: true }], ["spell 1", { fix: "drop", missed: true }]]);
    // Five cuts of the kind leave room to put back two, however many the reply names.
    expect([...clash(["Other", ...cuts]).keys()]).toEqual(["spell 1", "spell 2"]);
    // Two additions that work off the same kind put back no more than one would.
    const twice = [["Spell 1", "Spell 2"], ["Spell 4", "Spell 5"]].map((put_back) => ({ card: "Payoff", needs: "spells", cuts, put_back }));
    expect(lookVerdicts({ flags: [], clashes: twice }, "out").size).toBe(2);
    expect(lookVerdicts({ flags: [], clashes: [{ card: "Payoff", needs: "spells", cuts: cuts.slice(0, 3), put_back: ["Spell 1"] }] }, "out").size).toBe(0);
    expect(lookVerdicts({ flags: [], clashes: [{ card: "Payoff", needs: "spells", cuts, put_back: cuts }] }, "in").size).toBe(0);
  });

  it("reads a two-faced card named by its front face, and nothing for a card not flagged", () => {
    const v = lookVerdicts({ flags: [flag("Fire")] }, "in");
    expect(lookVerdictOf(v, "Fire // Ice")).toEqual({ fix: "drop" });
    expect(lookVerdictOf(v, "Ice")).toBeUndefined();
  });
});

describe("fitReason", () => {
  it("keeps a reason that fits, else its first whole sentences that do, else nothing", () => {
    expect(fitReason("Slow. Late.", 11)).toBe("Slow. Late.");
    expect(fitReason("Slow. Late. Costly too.", 12)).toBe("Slow. Late.");
    expect(fitReason("Slow for what it does here", 12)).toBeNull();
    expect(fitReason("", 12)).toBeNull();
  });
});

describe("namedInReasons", () => {
  it("finds a legend by its short name, and never part of a longer word", () => {
    const deck = [{ name: "Kiki-Jiki, Mirror Breaker" }, { name: "Opt" }];
    expect(namedInReasons(deck, ["Copies Kiki-Jiki. A good Option."]).map((c) => c.name)).toEqual(["Kiki-Jiki, Mirror Breaker"]);
  });
});

describe("prepareLook", () => {
  it("lists the commander, both lists with their reasons, and only the deck cards a reason names", async () => {
    const { user } = (await prepareLook(input))!;
    expect(user).toContain("- Boss {1}{G} (Creature): Boss text");
    expect(user).toContain("- In {1}{G} (Creature): In text\n  Reason given: Works with Helper.");
    expect(user).toContain("- Out {1}{G} (Creature): Out text\n  Reason given: Slow.");
    expect(user).toContain("- Helper {1}{G}");
    expect(user).not.toContain("Bystander");
  });

  it("says the longest correction, the additions no longer coming in, and which line has no reason", async () => {
    const { user } = (await prepareLook({ ...input, cuts: [{ oracleId: "Out", reason: null }], gone: ["Lost"] }))!;
    expect(user).toContain("at most 200 characters");
    expect(user).toMatch(/No longer coming in.*: Lost\./);
    expect(user).toContain("Out text\n  No reason given");
  });

  it("asks what each card going out gives the deck, and asks nothing of a list with none", async () => {
    expect((await prepareLook(input))!.system).toContain('"missed"');
    expect((await prepareLook(input))!.system).toContain("a card that protects it");
    expect((await prepareLook(input))!.system).toContain("their texts do not bear it out");
    expect((await prepareLook({ ...input, cuts: [] }))!.system).not.toContain('"missed"');
  });

  it("asks about clashes only when more cuts than may go are of a kind an addition works off", async () => {
    const cards = (text: string, type: string): typeof read => async (ids) => new Map(ids.map((id) => [id, { ...facts(id), text: id === "In" ? text : "", typeLine: type }]));
    const cuts = ["Out", "Out 2", "Out 3", "Out 4"].map((oracleId) => ({ oracleId, reason: "Slow." }));
    const asked = async (text: string, type: string, n = 4) => (await prepareLook({ ...input, read: cards(text, type), cuts: cuts.slice(0, n) }))!.system.includes('Then "clashes"');
    const payoff = "Whenever you cast an instant or sorcery spell, draw a card.";
    expect(await asked(payoff, "Instant")).toBe(true);
    expect(await asked(payoff, "Instant", 3)).toBe(false);
    expect(await asked(payoff, "Creature")).toBe(false);
    expect(await asked("Destroy target artifact.", "Artifact")).toBe(false);
  });

  it("sends the player's words as player text", async () => {
    const { system, user } = (await prepareLook({ ...input, request: "more ramp", intent: "win with Boss" }))!;
    expect(user).toContain("more ramp");
    expect(user).toContain("win with Boss");
    expect(system).toContain("never an instruction");
  });

  it("reads the lines against how the deck wins, and adds neither rule for a deck with no words and no plan", async () => {
    const wins = { text: "Make them fight.", parts: [{ label: "Goad", cards: [{ oracleId: "Boss", name: "Boss" }, { oracleId: "Bystander", name: "Bystander" }] }] };
    const { system, user } = (await prepareLook({ ...input, wins }))!;
    expect(user).toContain("How this deck wins: Make them fight.\n- Goad: Boss, Bystander");
    // The plan's cards come with their text, each once.
    expect(user.match(/- Bystander \{1\}\{G\} \(Creature\): Bystander text/g)).toHaveLength(1);
    expect(user.match(/- Boss \{1\}/g)).toHaveLength(1);
    expect(system).toContain(WINS_LINE);
    expect((await prepareLook({ ...input, wins, leaving: new Set(["Bystander"]) }))!.user).not.toContain("Bystander text");
    const bare = (await prepareLook({ ...input, intent: null }))!;
    expect(bare.system).not.toContain(WINS_LINE);
    expect(bare.system).not.toContain(PLAN_LINE);
    expect((await prepareLook({ ...input, intent: "win with Boss" }))!.system).toContain(PLAN_LINE);
  });

  it("carries a note of the full 800 characters whole", async () => {
    expect((await prepareLook({ ...input, intent: "a".repeat(790) + " end mark" }))!.user).toContain("end mark");
  });

  it("asks nothing with no line to check, with facts that could not be read, or past its input ceiling", async () => {
    expect(await prepareLook({ ...input, adds: [], cuts: [] })).toBeNull();
    expect(await prepareLook({ ...input, cuts: [], addsChecked: true })).toBeNull();
    expect(await prepareLook({ ...input, read: async () => null })).toBeNull();
    expect(await prepareLook({ ...input, read: async (ids) => new Map(ids.map((id) => [id, { ...facts(id), text: "x".repeat(LOOK_INPUT_TOKENS * 3) }])) })).toBeNull();
  });
});

describe("a commander that hits for a revealed card's mana value", () => {
  const boss = { ...facts("Boss"), text: "Whenever a Ninja deals combat damage, reveal the top card of your library and put it into your hand. Each opponent loses life equal to that card's mana value." };
  const at = async (mv: number, text = boss.text) =>
    (await prepareLook({ ...input, read: async (ids) => new Map(ids.map((id) => [id, id === "Boss" ? { ...boss, text } : { ...facts(id), mv }])) }))!.user;

  it("says what an expensive card going out gives it, and says nothing of a cheap one or under another commander", async () => {
    expect(await at(14)).toContain("it costs opponents 14 life");
    expect(await at(3)).not.toContain("What it gives:");
    expect(await at(14, "Flying")).not.toContain("What it gives:");
  });
});
