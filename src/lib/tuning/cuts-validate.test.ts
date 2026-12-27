import { describe, expect, it } from "vitest";
import { deckCutsCopy } from "../copy/deck-cuts";

import { cutFacts } from "./cuts";
import { profile, row, support, deck } from "./cuts-fixture";
import { buildCutsPack, type CutsPack } from "./cuts-evidence";
import type { CutCite, CutsResponse } from "./cuts-schema";
import { MAX_CUTS_PER_RUN } from "./cuts-ask";
import { citeHolds, cutsToLookAt, cutsToShow, validateCuts, withSecondLook } from "./cuts-validate";

// 102 cards, 2 over. bear1 is off the list, ramp0 is at 41 percent, one bear is a Game Changer.
const mk = (intent: string | null = "Big fliers"): CutsPack =>
  buildCutsPack({
    facts: cutFacts({
      profile: profile({ gameChangerIds: new Set(["bear2"]) }, deck(50, [row({ oracleId: "x" })].slice(0, 0))),
      locked: new Set(), support: support([["ramp0", 41], ["ramp1", 50]]), declaredBracket: 2,
    }),
    commanderName: "Gishath", keyCards: ["ramp1"], intent,
  });

const resolve = (name: string) => (name === "Nope" ? null : { oracleId: name });
const run = (cuts: CutsResponse["cuts"], pack = mk()) => validateCuts({ reply: { cuts }, pack, resolveName: resolve });
const c = (name: string, cites: CutCite[], reason = "Off the list.") => ({ name, reason, cites });
const OFF: CutCite = { kind: "offList" };

describe("validateCuts", () => {
  it("keeps a well-formed cut", () => {
    const { kept, dropped, report } = run([c("bear1", [OFF])]);
    expect(kept.map((k) => k.oracleId)).toEqual(["bear1"]);
    expect(dropped).toEqual([]);
    expect(report).toMatchObject({ askedCount: 1, survivedCount: 1, keptCount: 1, over: 2 });
  });

  it("drops a name that does not resolve", () => {
    expect(run([c("Nope", [OFF])]).dropped[0]).toMatchObject({ rule: "cardExists", name: "Nope" });
  });

  it("drops a card not in the deck pack (commander, locked, or elsewhere)", () => {
    expect(run([c("cmd", [OFF])]).dropped[0].rule).toBe("notInDeck");
  });

  it("drops a Key card", () => {
    expect(run([c("ramp1", [{ kind: "inclusion", pct: 50 }])]).dropped[0].rule).toBe("keyCard");
  });

  it("drops a duplicate", () => {
    const r = run([c("bear1", [OFF]), c("bear1", [OFF])]);
    expect(r.kept).toHaveLength(1);
    expect(r.dropped[0]).toMatchObject({ rule: "duplicate", position: 1 });
  });

  // Two over: the deck needs 2 cuts, the run shows 5 and asks for 7.
  const eight = ["bear1", "bear3", "bear4", "bear5", "bear6", "bear7", "bear8", "bear9"].map((n) => c(n, [OFF]));

  it("keeps the stand-ins for the second look, and says what the deck needs and the run shows", () => {
    const r = run(eight.slice(0, 7));
    expect(r.kept.map((k) => k.oracleId)).toEqual(["bear1", "bear3", "bear4", "bear5", "bear6", "bear7", "bear8"]);
    expect(r.dropped).toEqual([]);
    expect(r.report).toMatchObject({ survivedCount: 7, keptCount: 7, over: 2, named: 5 });
  });

  it("caps the count at the cuts asked for and names the extras", () => {
    const r = run(eight);
    expect(r.kept).toHaveLength(7);
    expect(r.dropped).toEqual([{ position: 7, rule: "tooMany", name: "bear9" }]);
    expect(r.report).toMatchObject({ survivedCount: 8, keptCount: 7 });
  });

  it("reports every drop at the reply's own index, a tooMany one included", () => {
    const r = run([c("nope", [OFF]), ...eight]);
    expect(r.dropped.map((d) => [d.rule, d.position])).toEqual([["notInDeck", 0], ["tooMany", 8]]);
  });

  describe("cite equality", () => {
    const pack = mk();
    const card = (id: string) => pack.cards.find((x) => x.oracleId === id)!;

    it("inclusion pct must equal the card's", () => {
      expect(citeHolds({ kind: "inclusion", pct: 41 }, card("ramp0"), pack)).toBe(true);
      expect(citeHolds({ kind: "inclusion", pct: 40 }, card("ramp0"), pack)).toBe(false);
      expect(run([c("ramp0", [{ kind: "inclusion", pct: 40 }])]).report.softened?.[0]).toMatchObject({ rule: "citeMismatch", cite: "inclusion" });
    });

    it("offList only for an off-list card", () => {
      expect(citeHolds(OFF, card("ramp0"), pack)).toBe(false);
      expect(citeHolds(OFF, card("bear1"), pack)).toBe(true);
    });

    it("role have and target must equal the pack's, and the card must fill the role", () => {
      expect(citeHolds({ kind: "role", role: "ramp", have: 12, target: 10 }, card("ramp0"), pack)).toBe(true);
      expect(citeHolds({ kind: "role", role: "ramp", have: 11, target: 10 }, card("ramp0"), pack)).toBe(false);
      expect(citeHolds({ kind: "role", role: "ramp", have: 12, target: 9 }, card("ramp0"), pack)).toBe(false);
      expect(citeHolds({ kind: "role", role: "ramp", have: 12, target: 10 }, card("bear1"), pack)).toBe(false);
    });

    it("curve cmc and have must equal the card's crowding fact", () => {
      const withCurve = pack.cards.find((x) => x.curve);
      if (withCurve?.curve) {
        const { cmc, have } = withCurve.curve;
        expect(citeHolds({ kind: "curve", cmc, have }, withCurve, pack)).toBe(true);
        expect(citeHolds({ kind: "curve", cmc, have: have + 1 }, withCurve, pack)).toBe(false);
      }
      expect(citeHolds({ kind: "curve", cmc: 3, have: 30 }, { ...card("bear1"), curve: undefined }, pack)).toBe(false);
    });

    it("a flag must be one the card bears", () => {
      const flagged = pack.cards.find((x) => x.flags);
      expect(flagged?.flags).toContain("gameChanger");
      expect(citeHolds({ kind: "flag", flag: "gameChanger" }, flagged!, pack)).toBe(true);
      expect(citeHolds({ kind: "flag", flag: "combo" }, flagged!, pack)).toBe(false);
      expect(citeHolds({ kind: "flag", flag: "gameChanger" }, card("bear1"), pack)).toBe(false);
    });

    it("intent only if one was given", () => {
      expect(citeHolds({ kind: "intent" }, card("bear1"), pack)).toBe(true);
      expect(citeHolds({ kind: "intent" }, card("bear1"), mk(null))).toBe(false);
    });

    it("one false cite removes that cite and the model's words, and keeps the cut with the cites that held", () => {
      const r = run([c("bear1", [OFF, { kind: "inclusion", pct: 5 }], "Nobody plays it.")]);
      expect(r.dropped).toEqual([]);
      expect(r.kept).toHaveLength(1);
      expect(r.kept[0].cites).toEqual([OFF]);
      expect(r.kept[0].reason).toBe(deckCutsCopy.unchecked);
      expect(r.report.softened).toEqual([{ position: 0, name: r.kept[0].name, rule: "citeMismatch", cite: "inclusion", failed: { kind: "inclusion", pct: 5 } }]);
    });

    it("one false cite the reason never leaned on goes alone, and the reason stays", () => {
      const said = "It does little once the game goes long.";
      const r = run([c("bear1", [OFF, { kind: "inclusion", pct: 5 }], said)]);
      expect(r.kept[0]).toMatchObject({ reason: said, cites: [OFF] });
      expect(r.report.softened).toMatchObject([{ rule: "citeMismatch", cite: "inclusion" }]);
    });

    it("a cut with no cite that held shows the card's own counts, never the claim", () => {
      const r = run([c("bear1", [{ kind: "inclusion", pct: 5 }])]);
      expect(r.kept).toHaveLength(1);
      expect(r.kept[0].cites).toContainEqual({ kind: "cost", mv: card("bear1").mv });
      expect(r.kept[0].cites.every((x) => citeHolds(x, card("bear1"), pack))).toBe(true);
      expect(r.kept[0].cites).not.toContainEqual({ kind: "inclusion", pct: 5 });
    });

    it("the card's own counts are its cost, its curve slot and its first role with a target", () => {
      // A card with a crowded curve slot, and one with a role the deck has a target for: both fallbacks are pinned.
      const open = (x: (typeof pack.cards)[number]) => !pack.keyCardIds.includes(x.oracleId);
      const curved = pack.cards.find((x) => x.curve && open(x))!;
      const roled = pack.cards.find((x) => open(x) && x.roles.some((role) => pack.roles.some((f) => f.role === role)))!;
      expect(curved).toBeDefined();
      expect(roled).toBeDefined();
      const own = (x: typeof curved) => { const r = run([c(x.oracleId, [{ kind: "inclusion", pct: 999 }])]); expect(r.dropped).toEqual([]); return r.kept[0].cites; };
      expect(own(curved)).toContainEqual({ kind: "curve", cmc: curved.curve!.cmc, have: curved.curve!.have });
      const fact = pack.roles.find((f) => roled.roles.includes(f.role))!;
      expect(own(roled)).toContainEqual({ kind: "role", role: fact.role, have: fact.have, target: fact.target });
      expect(own(roled)[0]).toEqual({ kind: "cost", mv: roled.mv });
    });

    it("a cut that was not softened carries no softened entry", () => {
      expect(run([c("bear1", [OFF])]).report.softened).toBeUndefined();
    });

    it("a card that is not a valid cut is still dropped whatever its cites say", () => {
      expect(run([c("Nope", [OFF])]).dropped[0].rule).toBe("cardExists");
      expect(run([c("nobody", [OFF])]).dropped[0].rule).toBe("notInDeck");
      expect(run([c("ramp1", [OFF])]).dropped[0].rule).toBe("keyCard");
    });
  });

  it("replaces a reason that names a bracket or promises a result, and keeps the cut and its cites", () => {
    const a = run([c("bear1", [OFF], "Too strong for a bracket 2 deck.")]);
    expect([a.dropped, a.kept[0].reason, a.kept[0].cites, a.report.softened?.[0].rule]).toEqual([[], deckCutsCopy.unchecked, [OFF], "noBracketClaim"]);
    const b = run([c("bear1", [OFF], "Cutting it will make the deck stronger.")]);
    expect([b.dropped, b.kept[0].reason, b.report.softened?.[0].rule]).toEqual([[], deckCutsCopy.unchecked, "noResultClaim"]);
    // Only that sentence goes when the rest can stand, and a stronger card is no promise.
    const rest = "It does little for the way this deck attacks.";
    expect(run([c("bear1", [OFF], `${rest} It suits a bracket 2 table.`)]).kept[0].reason).toBe(rest);
    expect(run([c("bear1", [OFF], "The slot could hold a stronger creature.")]).kept[0].reason).toBe("The slot could hold a stronger creature.");
  });
});

describe("the per-run cap", () => {
  const big = () => buildCutsPack({
    facts: cutFacts({ profile: profile({}, deck(70)), locked: new Set(), support: null, declaredBracket: null }),
    commanderName: "Gishath", keyCards: [], intent: null,
  });
  it("asks for no more than the cap of a deck 22 over, and keeps no more than that", () => {
    const pack = big();
    // A far-over deck needs and names 20 (small items G2): no room under the cap for spares.
    expect([pack.over, pack.ask, pack.named]).toEqual([22, 20, 20]);
    const cuts = Array.from({ length: 22 }, (_, i) => c(`bear${i}`, [{ kind: "cost", mv: 3 }]));
    const r = run(cuts, pack);
    expect(r.kept).toHaveLength(MAX_CUTS_PER_RUN);
    expect(r.dropped.map((d) => d.rule)).toEqual(Array(22 - MAX_CUTS_PER_RUN).fill("tooMany"));
    expect(r.report).toMatchObject({ over: MAX_CUTS_PER_RUN, named: MAX_CUTS_PER_RUN, keptCount: MAX_CUTS_PER_RUN });
  });
});

describe("the plan cites (prompt v2)", () => {
  const plan = {
    combos: [{ pieces: ["bear1", "bear3"], produces: ["Infinite mana"], usesCommander: false, manaNeeded: 0 }],
    nearCombos: [{ have: "bear5", missing: "Elsewhere", produces: ["Infinite mana"] }],
    commanderText: [], colourNeeds: [{ colour: "G", cards: 40 }], basics: [],
    needs: new Map([["bear1", ["G"]], ["bear2", ["G"]]]),
    comboPieces: new Map<string, "assembled" | "oneShort">([["bear1", "assembled"], ["bear3", "assembled"], ["bear5", "oneShort"]]),
  };
  const withPlan = (p: typeof plan | null = plan): CutsPack =>
    buildCutsPack({
      facts: cutFacts({ profile: profile({}, deck(50)), locked: new Set(), support: null, declaredBracket: null }),
      commanderName: "Gishath", keyCards: [], intent: null, ...(p ? { plan: p } : {}),
    });
  const card = (pack: CutsPack, id: string) => pack.cards.find((x) => x.oracleId === id)!;

  it("holds a combo cite only for the state the card is in", () => {
    const pack = withPlan();
    expect(citeHolds({ kind: "combo", state: "assembled" }, card(pack, "bear1"), pack)).toBe(true);
    expect(citeHolds({ kind: "combo", state: "oneShort" }, card(pack, "bear5"), pack)).toBe(true);
    expect(citeHolds({ kind: "combo", state: "assembled" }, card(pack, "bear5"), pack)).toBe(false);
    expect(citeHolds({ kind: "combo", state: "none" }, card(pack, "bear2"), pack)).toBe(true);
    expect(citeHolds({ kind: "combo", state: "none" }, card(pack, "bear1"), pack)).toBe(false);
  });

  it("drops a cut of a card the player's focus keeps", () => {
    const pack: CutsPack = { ...withPlan(null), focus: { names: ["Tokens"], kept: ["bear2"] } };
    const r = validateCuts({ reply: { cuts: [c("bear2", [{ kind: "cost", mv: 3 }]), c("bear5", [{ kind: "cost", mv: 3 }])] }, pack, resolveName: resolve });
    expect(r.dropped).toEqual([{ position: 0, rule: "focusCard", name: "bear2" }]);
    expect(r.kept.map((k) => k.oracleId)).toEqual(["bear5"]);
  });

  it("drops a cut of a card the deck's plan names", () => {
    const pack: CutsPack = { ...withPlan(null), wins: { plan: { text: "Swing.", parts: [] }, kept: ["bear2"] } };
    const r = validateCuts({ reply: { cuts: [c("bear2", [{ kind: "cost", mv: 3 }]), c("bear5", [{ kind: "cost", mv: 3 }])] }, pack, resolveName: resolve });
    expect(r.dropped).toEqual([{ position: 0, rule: "planCard", name: "bear2" }]);
    expect(r.kept.map((k) => k.oracleId)).toEqual(["bear5"]);
  });

  it("drops a cut of an assembled combo's piece, and keeps one of a combo a card short", () => {
    const pack = withPlan();
    const r = validateCuts({ reply: { cuts: [c("bear1", [{ kind: "cost", mv: 3 }]), c("bear5", [{ kind: "cost", mv: 3 }])] }, pack, resolveName: resolve });
    expect(r.dropped).toEqual([{ position: 0, rule: "comboPiece", name: "bear1" }]);
    expect(r.kept.map((k) => k.oracleId)).toEqual(["bear5"]);
  });

  it("refuses 'in no combo' when the combo read failed or there was no plan", () => {
    const failed = withPlan({ ...plan, combos: null as never, nearCombos: null as never, comboPieces: null as never });
    expect(citeHolds({ kind: "combo", state: "none" }, card(failed, "bear2"), failed)).toBe(false);
    const bare = withPlan(null);
    expect(citeHolds({ kind: "combo", state: "none" }, card(bare, "bear2"), bare)).toBe(false);
  });

  // Mutant Menace, 2026-10-31: the one-short list sat at its cap of 3, so every "none" and every
  // piece of an omitted combo failed, and half the cut rows lost their reasons.
  it("checks a combo cite against every combo the deck holds when both lists are at their cap", () => {
    const near = plan.nearCombos[0];
    const full = withPlan({
      ...plan,
      combos: Array.from({ length: 6 }, () => plan.combos[0]),
      nearCombos: [near, near, near],
      // bear4 is a held piece of a near combo the capped list left out.
      comboPieces: new Map([...plan.comboPieces, ["bear4", "oneShort"]]),
    });
    expect(citeHolds({ kind: "combo", state: "none" }, card(full, "bear2"), full)).toBe(true);
    expect(citeHolds({ kind: "combo", state: "oneShort" }, card(full, "bear4"), full)).toBe(true);
    expect(citeHolds({ kind: "combo", state: "none" }, card(full, "bear4"), full)).toBe(false);
  });

  it("keeps the model's reason on a cut whose only combo cite is 'none', with both lists at their cap", () => {
    const near = plan.nearCombos[0];
    const full = withPlan({ ...plan, combos: Array.from({ length: 6 }, () => plan.combos[0]), nearCombos: [near, near, near] });
    const r = validateCuts({
      reply: { cuts: [{ name: "bear2", reason: "Serves no part of the plan.", cites: [{ kind: "combo", state: "none" }] }] },
      pack: full, resolveName: resolve,
    });
    expect([r.kept[0].reason, r.report.softened]).toEqual(["Serves no part of the plan.", undefined]);
  });

  it("holds a cost cite only at the card's mana value", () => {
    const pack = withPlan();
    expect(citeHolds({ kind: "cost", mv: 3 }, card(pack, "bear1"), pack)).toBe(true);
    expect(citeHolds({ kind: "cost", mv: 4 }, card(pack, "bear1"), pack)).toBe(false);
  });

  it("holds a colour cite only for a colour the card needs, at the deck's figure", () => {
    const pack = withPlan();
    expect(citeHolds({ kind: "colour", colour: "G", cards: 40 }, card(pack, "bear1"), pack)).toBe(true);
    expect(citeHolds({ kind: "colour", colour: "G", cards: 39 }, card(pack, "bear1"), pack)).toBe(false);
    expect(citeHolds({ kind: "colour", colour: "R", cards: 40 }, card(pack, "bear1"), pack)).toBe(false);
    expect(citeHolds({ kind: "colour", colour: "G", cards: 40 }, card(pack, "bear3"), pack)).toBe(false);
  });

  it("holds a tapped cite only for a land that enters tapped", () => {
    const pack = withPlan();
    expect(citeHolds({ kind: "tapped" }, card(pack, "bear1"), pack)).toBe(false);
  });

  it("holds a tapped cite for a rock that enters tapped, not for a card that taps others", () => {
    const pack = withPlan();
    const saying = (text: string) => ({ ...card(pack, "bear1"), text });
    expect(citeHolds({ kind: "tapped" }, saying("This artifact enters tapped.\n{T}: Add {R}."), pack)).toBe(true);
    expect(citeHolds({ kind: "tapped" }, saying("Creatures your opponents control enter tapped."), pack)).toBe(false);
  });

  it("holds a tapped cite for a land whose text enters it tapped, always or under a condition", () => {
    const pack = buildCutsPack({
      facts: cutFacts({
        profile: profile({}, deck(50, [
          row({ oracleId: "temple", typeLine: "Land", cmc: 0, manaCost: null, oracleText: "This land enters tapped." }),
          row({ oracleId: "check", typeLine: "Land", cmc: 0, manaCost: null, oracleText: "This land enters tapped unless you control a Forest." }),
          row({ oracleId: "plain", typeLine: "Land", cmc: 0, manaCost: null, oracleText: "{T}: Add {G}." }),
        ])),
        locked: new Set(), support: null, declaredBracket: null,
      }),
      commanderName: "Gishath", keyCards: [], intent: null,
      texts: new Map([["temple", "This land enters tapped."], ["check", "This land enters tapped unless you control a Forest."], ["plain", "{T}: Add {G}."]]),
    });
    expect(citeHolds({ kind: "tapped" }, card(pack, "temple"), pack)).toBe(true);
    expect(citeHolds({ kind: "tapped" }, card(pack, "check"), pack)).toBe(true);
    expect(citeHolds({ kind: "tapped" }, card(pack, "plain"), pack)).toBe(false);
  });
});

describe("withSecondLook", () => {
  const pack = mk();
  const checked = run([c("bear1", [OFF]), c("bear3", [OFF]), c("bear4", [OFF])], pack);

  it("takes a flagged cut off, corrects a wrong reason, and counts the list again", () => {
    const next = withSecondLook(checked, (cut) => cut.name === "bear1" ? { fix: "drop" } : cut.name === "bear3" ? { fix: "reword", reason: "Slow for what it does." } : undefined, pack);
    expect(next.kept.map((k) => [k.position, k.name, k.reason])).toEqual([[0, "bear3", "Slow for what it does."], [1, "bear4", "Off the list."]]);
    expect(next.dropped).toEqual([{ position: 0, rule: "secondLook", name: "bear1" }]);
    expect(next.report).toMatchObject({ keptCount: 2, survivedCount: 3, reworded: 1, drops: next.dropped });
  });

  it("keeps the cut with its reason withheld when the corrected one breaks a rule or never came", () => {
    for (const reason of ["Cut it to reach bracket 2.", ""]) {
      const next = withSecondLook(checked, (cut) => (cut.name === "bear1" ? { fix: "reword", reason } : undefined), pack);
      expect(next.kept.map((k) => k.reason)).toEqual([deckCutsCopy.unchecked, "Off the list.", "Off the list."]);
      expect(next.report.softened).toMatchObject([{ position: 0, name: "bear1", rule: "secondLook" }]);
      expect(next.report).not.toHaveProperty("reworded");
    }
  });

  it("numbers what it drops by the reply's own lines, as every other drop is", () => {
    const later = run([c("nope", [OFF]), c("bear1", [OFF]), c("bear3", [OFF]), c("bear4", [OFF])], pack);
    const next = withSecondLook(later, (cut) => (cut.name === "bear1" ? { fix: "drop" } : undefined), pack);
    expect(next.dropped.map((d) => [d.rule, d.position])).toEqual([["notInDeck", 0], ["secondLook", 1]]);
  });

  it("takes off every cut the look faults, though fewer are left than the deck needs", () => {
    const next = withSecondLook(checked, (cut) => (cut.name === "bear4" ? undefined : { fix: "drop" }), pack);
    expect(next.kept.map((k) => [k.name, k.reason])).toEqual([["bear4", "Off the list."]]);
    expect(next.dropped.map((d) => d.name)).toEqual(["bear1", "bear3"]);
  });

  it("asks for a reason where the cut's own was withheld, and takes the one the look writes", () => {
    const withheld = { ...checked, kept: checked.kept.map((k) => (k.name === "bear1" ? { ...k, reason: deckCutsCopy.unchecked } : k)) };
    expect(cutsToLookAt(withheld.kept).map((k) => k.reason)).toEqual([null, "Off the list.", "Off the list."]);
    const next = withSecondLook(withheld, (cut) => (cut.name === "bear1" ? { fix: "reword", reason: "Slow." } : undefined), pack);
    expect(next.kept[0].reason).toBe("Slow.");
  });
});

describe("cutsToShow", () => {
  const pack = mk();
  const all = ["bear1", "bear3", "bear4", "bear5", "bear6", "bear7", "bear8"].map((n) => c(n, [OFF]));

  it("shows the cuts the run names, in order, and none of the stand-ins past them", () => {
    const shown = cutsToShow(run(all, pack), pack);
    expect(shown.kept.map((k) => [k.position, k.name])).toEqual([[0, "bear1"], [1, "bear3"], [2, "bear4"], [3, "bear5"], [4, "bear6"]]);
    expect(shown.report).toMatchObject({ keptCount: 5, drops: [{ position: 5, rule: "tooMany" }, { position: 6, rule: "tooMany" }] });
  });

  it("never shows a cut without a reason: a stand-in takes its place, or the list is shorter", () => {
    const bad = c("bear1", [OFF], "Too strong for a bracket 2 deck.");
    const shown = cutsToShow(run([bad, ...all.slice(1)], pack), pack);
    expect(shown.kept.map((k) => k.name)).toEqual(["bear3", "bear4", "bear5", "bear6", "bear7"]);
    expect(shown.dropped[0]).toEqual({ position: 0, rule: "noReason", name: "bear1" });
    expect(cutsToShow(run([bad], pack), pack).kept).toEqual([]);
  });
});
