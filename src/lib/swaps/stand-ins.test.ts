import { describe, expect, it } from "vitest";

import type { PriceFact } from "../decks/price";
import type { Job as LabelJob } from "../labels/types";
import {
  freeAfterTake, jobOf, landRung, MANA_OVER, rankStandIns, sameJob, STAND_IN_PICKS, STAND_INS_MORE, type Candidate, type CardRow,
  type StandIns,
} from "./stand-ins";

const NOW = new Date("2026-09-21T09:00:00Z");
const STALE = new Date("2026-09-14T09:00:00Z");

let n = 0;
const card = (name: string, typeLine: string, oracleText: string, cmc = 0): CardRow => ({
  oracleId: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  name, typeLine, oracleText, keywords: [], cmc, imageUri: null,
});
const cand = (c: CardRow, over: Partial<Candidate> = {}): Candidate => ({
  ...c, inclusion: null, synergy: null, owned: 0, free: null, soft: 0, ...over,
});
/** Every row the read carries, in order: the picks, then the rest. */
const rows = (g: StandIns) => [...g.picks, ...g.more];
const names = (g: StandIns) => rows(g).map((s) => s.card.name);
/** No creature types: these cases turn on roles, prices and the ladder, never on tribal. */
const rank = (o: CardRow, c: Candidate[], p: Parameters<typeof rankStandIns>[2]) => rankStandIns(o, c, p, () => false, null);
const fact = (cents: number | null, asOf = NOW, foilCents: number | null = null): PriceFact =>
  ({ cents, foilCents, etchedCents: null, asOf });

const PLATEAU = card("Plateau", "Land — Mountain Plains", "({T}: Add {R} or {W}.)");
const FOUNDRY = card("Sacred Foundry", "Land — Mountain Plains", "({T}: Add {R} or {W}.)\nAs this land enters, you may pay 2 life. If you don't, it enters tapped.");
const RETREAT = card("Clifftop Retreat", "Land", "This land enters tapped unless you control a Mountain or a Plains.\n{T}: Add {R} or {W}.");
const MOUNTAIN = card("Mountain", "Basic Land — Mountain", "({T}: Add {R}.)");
const TOWER = card("Command Tower", "Land", "{T}: Add one mana of any color in your commander's color identity.");
const FOOTHILLS = card("Wooded Foothills", "Land", "{T}, Pay 1 life, Sacrifice this land: Search your library for a Mountain or Forest card, put it onto the battlefield, then shuffle.");
const WILDS = card("Evolving Wilds", "Land", "{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.");
const SCALDING = card("Scalding Tarn", "Land", "{T}, Pay 1 life, Sacrifice this land: Search your library for an Island or Mountain card, put it onto the battlefield, then shuffle.");
const VAULT = card("Mana Vault", "Artifact", "Mana Vault doesn't untap during your untap step.\n{T}: Add {C}{C}{C}.", 1);
const SOL_RING = card("Sol Ring", "Artifact", "{T}: Add {C}{C}.", 1);
const SIGNET = card("Arcane Signet", "Artifact", "{T}: Add one mana of any color in your commander's color identity.", 2);
const ROCK_ZERO = card("Mox Amber", "Legendary Artifact", "{T}: Add one mana of any color among legendary creatures and planeswalkers you control.", 0);
const DRAW_TWO = card("Night's Whisper", "Sorcery", "You draw two cards and you lose 2 life.", 2);
const PATH = card("Swords to Plowshares", "Instant", "Exile target creature. Its controller gains life equal to its power.", 1);
const COMMAND = card("Kolaghan's Command", "Instant", "Choose two — • Return target creature card from your graveyard to your hand. • Target player discards a card. • Destroy target artifact. • Kolaghan's Command deals 2 damage to any target.", 3);
const GRAVE_PACT = card("Grave Pact", "Enchantment", "Whenever a creature you control dies, each other player sacrifices a creature.", 4);
const STRIP = card("Strip Mine", "Land", "{T}: Add {C}.\n{T}, Sacrifice this land: Destroy target land.");

describe("jobOf", () => {
  it("reads a land's colors, a fetch's types, and a spell's roles at its mana value", () => {
    expect(jobOf(PLATEAU)).toEqual({ kind: "land", colors: ["W", "R"] });
    expect(jobOf(FOOTHILLS)).toEqual({ kind: "fetch", types: ["mountain", "forest"], basicOnly: false });
    expect(jobOf(VAULT)).toEqual({ kind: "spell", roles: ["ramp"], mv: 1 });
  });

  it("reads a double-faced spell by its FRONT face: a land back face is not ramp", () => {
    const awakening = card("Agadeem's Awakening // Agadeem, the Undercrypt", "Sorcery // Land",
      "Return from your graveyard to the battlefield any number of target creature cards that each have a different mana value X or less.\n//\nAs Agadeem, the Undercrypt enters, you may pay 3 life. If you don't, it enters tapped.\n{T}: Add {B}.", 3);
    expect(jobOf(awakening)).toEqual({ kind: "none" });
    expect(sameJob(jobOf(VAULT), { ...awakening, cmc: 1 })).toBeNull();
  });

  it("gives no job to a card with no role, or a land that neither makes a color nor fetches", () => {
    expect(jobOf(GRAVE_PACT)).toEqual({ kind: "none" });
    expect(jobOf(STRIP)).toEqual({ kind: "none" });
  });
});

describe("sameJob", () => {
  it("takes a land that makes every color the original makes, and not one that makes some", () => {
    const job = jobOf(PLATEAU);
    expect(sameJob(job, FOUNDRY)).not.toBeNull();
    expect(sameJob(job, TOWER)).not.toBeNull();
    expect(sameJob(job, MOUNTAIN)).toBeNull();
    expect(sameJob(job, SOL_RING)).toBeNull();
  });

  it("takes a fetch that finds every type the original finds, a basic-land fetch included", () => {
    const job = jobOf(FOOTHILLS);
    expect(sameJob(job, WILDS)).not.toBeNull();
    expect(sameJob(job, SCALDING)).toBeNull();
    expect(sameJob(job, PLATEAU)).toBeNull();
  });

  it("takes a spell sharing ANY role at up to two more mana, and names what it shares", () => {
    const job = jobOf(COMMAND);
    expect(job).toMatchObject({ kind: "spell", mv: 3 });
    expect(sameJob(job, PATH)).toEqual({ shared: ["removal"] });
    expect(sameJob(jobOf(VAULT), SOL_RING)).toEqual({ shared: ["ramp"] });
    // Mana value 2 against Vault's 1: the budget version of a card is often the slower one.
    expect(sameJob(jobOf(VAULT), SIGNET)).toEqual({ shared: ["ramp"] });
    expect(sameJob(jobOf(VAULT), { ...SIGNET, cmc: VAULT.cmc + MANA_OVER + 1 })).toBeNull();
    expect(sameJob(jobOf(VAULT), ROCK_ZERO)).toEqual({ shared: ["ramp"] });
    expect(sameJob(jobOf(VAULT), DRAW_TWO)).toBeNull();
  });
});

describe("freeAfterTake", () => {
  it("is free when a copy is spare after the take, and a buy when none is", () => {
    expect(freeAfterTake(SOL_RING, 1, 1)).toBe(true);
    expect(freeAfterTake(SOL_RING, 1, 0)).toBe(false);
    expect(freeAfterTake(SOL_RING, 2, -1)).toBe(false);
    expect(freeAfterTake(SOL_RING, 0, null)).toBe(false);
  });

  it("always counts a basic as free, since a basic is never on Shopping", () => {
    expect(freeAfterTake(MOUNTAIN, 0, null)).toBe(true);
  });
});

describe("rankStandIns", () => {
  // A free copy is priced at 0, so within a rung it wins a tie on synergy and nothing more (the addendum
  // audit's ruling 2). Command Tower is rung 1; the check land and the shock share rung 2, by price.
  it("offers free copies and buys cheaper than the original in one list, on the ladder", () => {
    const priced = {
      newestAsOf: NOW,
      prices: new Map([
        [PLATEAU.oracleId, fact(29384)],
        [FOUNDRY.oracleId, fact(1500)],
        [RETREAT.oracleId, fact(90)],
        [TOWER.oracleId, fact(30)],
      ]),
    };
    const g = rank(PLATEAU, [cand(FOUNDRY), cand(RETREAT), cand(TOWER, { owned: 1, free: 1 })], priced);
    expect(g.originalCents).toBe(29384);
    expect(names(g)).toEqual(["Command Tower", "Clifftop Retreat", "Sacred Foundry"]);
    expect(rows(g)[0].free).toBe(true);
    expect(rows(g)[1].drawbacks).toEqual([{ kind: "entersTappedUnless", condition: "you control a mountain or a plains" }]);
  });

  it("never offers a buy that is not cheaper, not stocked now, or never stocked", () => {
    const priced = {
      newestAsOf: NOW,
      prices: new Map([
        [VAULT.oracleId, fact(3000)],
        [SOL_RING.oracleId, fact(3500)],
        [ROCK_ZERO.oracleId, fact(100, STALE)],
      ]),
    };
    const g = rank(VAULT, [cand(SOL_RING), cand(ROCK_ZERO), cand(card("Unpriced Rock", "Artifact", "{T}: Add {C}.", 1))], priced);
    expect(rows(g)).toEqual([]);
  });

  it("gives a sold-out original free copies only (F5)", () => {
    const priced = {
      newestAsOf: NOW,
      prices: new Map([[VAULT.oracleId, fact(3000, STALE)], [SOL_RING.oracleId, fact(100)]]),
    };
    const g = rank(VAULT, [cand(SOL_RING), cand(ROCK_ZERO, { owned: 1, free: 1 })], priced);
    expect(g.originalCents).toBeNull();
    expect(rows(g).map((r) => [r.card.name, r.free])).toEqual([["Mox Amber", true]]);
  });

  // Three-picks round (Dec 27, 2026): the words decide first, then how widely a card is played.
  it("orders spells by how alike their text is, then by how many decks play them, then by price", () => {
    const orig = card("Orig", "Sorcery", "Draw three cards, then put two cards from your hand on top of your library in any order.", 3);
    const alike = card("Alike", "Sorcery", "Draw two cards, then put a card from your hand on top of your library.", 3);
    const other = card("Other", "Sorcery", "Draw a card for each Forest you control.", 3);
    const known = card("Known", "Sorcery", "Draw a card for each Forest you control.", 3);
    const dear = card("Dear", "Sorcery", "Draw a card for each Forest you control.", 3);
    const priced = { newestAsOf: NOW, prices: new Map([
      [orig.oracleId, fact(3000)], [alike.oracleId, fact(900)], [other.oracleId, fact(20)], [known.oracleId, fact(500)], [dear.oracleId, fact(40)],
    ]) };
    const g = rank(orig, [cand(dear), cand(other), cand(known, { rank: 50 }), cand(alike)], priced);
    expect(names(g)).toEqual(["Alike", "Known", "Other", "Dear"]);
  });

  it("offers every type of card in one list, and says which of the original's jobs each keeps", () => {
    const orig = card("Counter Caller", "Creature — Elf Druid",
      "When this creature enters, search your library for a basic land card, put it onto the battlefield tapped, then shuffle.\nPut a +1/+1 counter on each other creature you control.", 4);
    const plain = card("Plain Ramp", "Sorcery", "Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.", 3);
    const creature = card("Growing Ramp", "Creature — Elf", "When this creature enters, search your library for a basic land card, put it onto the battlefield tapped, then shuffle.\nPut a +1/+1 counter on target creature.", 3);
    const priced = { newestAsOf: NOW, prices: new Map([[orig.oracleId, fact(3000)], [plain.oracleId, fact(50)], [creature.oracleId, fact(900)]]) };
    const g = rank(orig, [cand(plain), cand(creature)], priced);
    expect(names(g)).toEqual(["Growing Ramp", "Plain Ramp"]);
    expect(rows(g)[0].sharedThemes).toContain("counters");
    expect(rows(g)[1].missing).toContain("counters");
  });

  it("reads the tribal theme only through the catalog's creature types", () => {
    const orig = card("Elf Lord", "Creature — Elf", "{T}: Add {G} for each Elf you control.\nOther Elves you control get +1/+1.", 3);
    const other = card("Elf Friend", "Creature — Elf", "{T}: Add {G}.\nElves you control have haste.", 1);
    const priced = { newestAsOf: NOW, prices: new Map([[orig.oracleId, fact(3000)], [other.oracleId, fact(90)]]) };
    const typed = rankStandIns(orig, [cand(other)], priced, (w) => w === "Elf", { keyType: "Elf", isSubtype: () => false, held: new Set(), heldTypes: new Set() });
    expect(rows(typed)[0].sharedThemes).toContain("tribal");
    expect(rows(rank(orig, [cand(other)], priced))[0].sharedThemes).not.toContain("tribal");
  });

  // Addendum §1a: a land that makes a job color only by sacrificing itself is offered, on the last rung.
  it("offers a one-shot land on the last rung, naming the color it makes once", () => {
    const highlands = card("Ravaged Highlands", "Land", "This land enters tapped.\n{T}: Add {R}.\n{T}, Sacrifice this land: Add one mana of any color.");
    const tapped = card("Boros Guildgate", "Land — Gate", "This land enters tapped.\n{T}: Add {R} or {W}.");
    const priced = { newestAsOf: NOW, prices: new Map([[PLATEAU.oracleId, fact(40000)], [highlands.oracleId, fact(15)], [tapped.oracleId, fact(90)]]) };
    const g = rank(PLATEAU, [cand(highlands, { synergy: 0.9 }), cand(tapped)], priced);
    expect(names(g)).toEqual(["Boros Guildgate", "Ravaged Highlands"]);
    expect(rows(g)[1]).toMatchObject({ rung: 4, once: ["W"] });
    expect(rows(g)[0].once).toEqual([]);
  });

  // v2 item 2: lands on the ladder, never the alphabet or price alone. Plateau's stand-ins in HD - Gishath were
  // an alphabetical wall of $0.15 lands.
  it("orders land stand-ins by rung, then how often this commander's decks play them, then price", () => {
    const L = (name: string, text: string) => card(name, "Land", text);
    const tapped = L("Aaa Tapped", "This land enters tapped.\n{T}: Add {R} or {W}.");
    const check = L("Bbb Check", "This land enters tapped unless you control a Mountain or a Plains.\n{T}: Add {R} or {W}.");
    const clean = L("Ccc Clean", "{T}: Add {R} or {W}.");
    const cleanPlayed = L("Ddd Clean Played", "{T}: Add {R} or {W}.");
    const paid = L("Aaa Paid", "{T}: Add {C}.\n{1}, {T}: Add one mana of any color.");
    const priced = {
      newestAsOf: NOW,
      prices: new Map([
        [PLATEAU.oracleId, fact(40000)], [tapped.oracleId, fact(15)], [check.oracleId, fact(15)],
        [clean.oracleId, fact(15)], [cleanPlayed.oracleId, fact(900)], [paid.oracleId, fact(10)],
      ]),
    };
    const g = rank(PLATEAU, [
      cand(tapped, { inclusion: 90 }), cand(check), cand(clean), cand(cleanPlayed, { inclusion: 30 }), cand(paid, { inclusion: 95 }),
    ], priced);
    // The paid land is cheapest, first by name and the most played, and still last: it is utility mana.
    expect(names(g)).toEqual(["Ddd Clean Played", "Ccc Clean", "Bbb Check", "Aaa Tapped", "Aaa Paid"]);
  });

  it("prices a foil-only stand-in at its foil figure", () => {
    const priced = {
      newestAsOf: NOW,
      prices: new Map([[VAULT.oracleId, fact(3000)], [SOL_RING.oracleId, fact(null, NOW, 700)]]),
    };
    const g = rank(VAULT, [cand(SOL_RING)], priced);
    expect(rows(g)[0]).toMatchObject({ cents: 700, foilOnly: true });
  });

  it("offers nothing for a card with no job", () => {
    const g = rank(GRAVE_PACT, [cand(SOL_RING, { owned: 1, free: 1 })], { newestAsOf: NOW, prices: new Map() });
    expect(g.job).toEqual({ kind: "none" });
    expect(rows(g)).toEqual([]);
  });

  it("leads with three picks and keeps the next ten, in one order", () => {
    const many = Array.from({ length: 20 }, (_, i) => card(`Rock ${String(i).padStart(2, "0")}`, "Artifact", VAULT.oracleText!.replace("Mana Vault", "This artifact"), 1));
    const g = rank(VAULT, many.map((c) => cand(c, { owned: 1, free: 1 })), { newestAsOf: NOW, prices: new Map([[VAULT.oracleId, fact(3000)]]) });
    expect(g.picks).toHaveLength(STAND_IN_PICKS);
    expect(g.more).toHaveLength(STAND_INS_MORE);
    expect(names(g)).toEqual(many.slice(0, STAND_IN_PICKS + STAND_INS_MORE).map((c) => c.name));
  });

  it("carries what a utility land gives up onto each of its stand-ins (H3)", () => {
    const cradle = card("Gaea's Cradle", "Legendary Land", "{T}: Add {G} for each creature you control.");
    const forest = card("Forest", "Basic Land — Forest", "({T}: Add {G}.)");
    const g = rank(cradle, [cand(forest)], { newestAsOf: NOW, prices: new Map([[cradle.oracleId, fact(90000)]]) });
    expect(rows(g)[0].givesUp).toEqual([{ kind: "named", label: "its extra mana" }]);
  });
});

// v2 item 2 and Hugh's Q1: the ladder is read from the parsed drawbacks, never from a name.
describe("landRung", () => {
  it("puts a land with no cost first", () => expect(landRung([])).toBe(1));
  it("puts a condition or a life price second: check, fast, shock, pain, pay life", () => {
    expect(landRung([{ kind: "entersTappedUnless", condition: "you control a Mountain" }])).toBe(2);
    expect(landRung([{ kind: "damage", amount: 1, colors: ["R", "W"] }])).toBe(2);
    expect(landRung([{ kind: "life", amount: 1, colors: ["R"] }])).toBe(2);
    expect(landRung([{ kind: "lifeFetch", amount: 1 }])).toBe(2);
  });
  it("puts utility mana fourth, ahead of everything else it costs", () => {
    expect(landRung([], "utility")).toBe(4);
    expect(landRung([{ kind: "entersTapped" }], "utility")).toBe(4);
    expect(landRung([], "free", "utility")).toBe(4);
    expect(landRung([], "conditional")).toBe(2);
    expect(landRung([], "free", "condition")).toBe(2);
  });
  it("puts entering tapped third, whatever else it costs", () => {
    expect(landRung([{ kind: "entersTapped" }])).toBe(3);
    expect(landRung([{ kind: "entersTapped" }, { kind: "basicOnly" }])).toBe(3);
  });
  it("moves nothing for finding only basics", () => expect(landRung([{ kind: "basicOnly" }])).toBe(1));
});

// What the sheet stands behind (three-picks round, Dec 27, 2026): close, cheap, and used the same way.
describe("which stand-ins are picks", () => {
  const TUTOR = card("Demonic Tutor", "Sorcery", "Search your library for a card, put that card into your hand, then shuffle.", 2);
  const SLOW = card("Diabolic Tutor", "Sorcery", "Search your library for a card, put that card into your hand, then shuffle.", 4);
  const price = (o: CardRow, cents: number, c: CardRow, its: number) => ({ newestAsOf: NOW, prices: new Map([[o.oracleId, fact(cents)], [c.oracleId, fact(its)]]) });
  const removal = card("Pricey Answer", "Instant", "Destroy target creature. Draw a card.", 3);

  it("is a card at half the price or less, or a free copy", () => {
    const orig = card("Pricey Loop", "Sorcery", "Return target creature card from your graveyard to the battlefield. Draw two cards.", 4);
    const alike = card("Cheap Loop", "Sorcery", "Return target creature card from your graveyard to the battlefield. Draw two cards.", 4);
    expect(rank(orig, [cand(alike)], price(orig, 1000, alike, 500)).picks).toHaveLength(1);
    const dear = card("Dear Loop", "Sorcery", alike.oracleText!, 4);
    const over = rank(orig, [cand(alike), cand(dear)], { newestAsOf: NOW, prices: new Map([[orig.oracleId, fact(1000)], [alike.oracleId, fact(500)], [dear.oracleId, fact(501)]]) });
    expect(over.picks.map((r) => r.card.name)).toEqual(["Cheap Loop"]);
    expect(over.more.map((r) => r.card.name)).toEqual(["Dear Loop"]);
    expect(rank(orig, [cand(alike, { owned: 1, free: 1 })], price(orig, 1000, alike, 501)).picks).toHaveLength(1);
  });

  it("is a land at over half the price when none costs less, never `nothing cheaper comes close`", () => {
    const land = card("Dear Dual", "Land", "{T}: Add {R} or {W}.");
    expect(rank(PLATEAU, [cand(land)], price(PLATEAU, 90000, land, 46000)).picks).toHaveLength(1);
  });

  it("is never a land with a catch its lines don't name", () => {
    const orchard = card("Gift Land", "Land", "{T}: Add one mana of any color.\nWhenever you tap this land for mana, target opponent creates a 1/1 colorless Spirit creature token.");
    const g = rank(PLATEAU, [cand(orchard)], price(PLATEAU, 40000, orchard, 100));
    expect(g.picks).toEqual([]);
    expect(names(g)).toEqual(["Gift Land"]);
  });

  it("never loses a job the deck counts on", () => {
    const half = card("Half Answer", "Instant", "Destroy target creature.", 3);
    const g = rank(removal, [cand(half)], price(removal, 3000, half, 50));
    expect(g.picks).toEqual([]);
    expect(g.more[0].missing).toContain("draw");
  });

  it("does not count a card's own indestructible as the protection it gives", () => {
    const gives = card("Pricey Shield", "Artifact", "Draw a card.\nCreatures you control have indestructible.", 3);
    const own = card("Tough Lump", "Artifact", "Indestructible\nDraw a card.", 3);
    const g = rank(gives, [cand(own)], price(gives, 3000, own, 50));
    expect(g.picks).toEqual([]);
    expect(g.more[0].sharedThemes).not.toContain("protection");
    expect(g.more[0].missing).toContain("protection");
  });

  it("is not a card whose text is nothing like the original's", () => {
    const far = card("Far Off", "Creature", "Flying\nWhenever this creature deals combat damage to a player, draw a card.", 3);
    const orig = card("Pricey Draw", "Sorcery", "Draw two cards and you lose 2 life.", 3);
    const g = rank(orig, [cand(far)], price(orig, 3000, far, 50));
    expect(g.picks).toEqual([]);
    expect(g.more).toHaveLength(1);
  });

  it("is never a land on the ladder's last rung", () => {
    const paid = card("Paid Land", "Land", "{T}: Add {C}.\n{1}, {T}: Add one mana of any color.");
    const g = rank(PLATEAU, [cand(paid)], price(PLATEAU, 40000, paid, 10));
    expect(g.picks).toEqual([]);
    expect(names(g)).toEqual(["Paid Land"]);
  });

  it("marks a land that stays tapped, which is never a pick", () => {
    const sticky = card("Sticky Land", "Land", "{T}: Add {R} or {W}. This land doesn't untap during your next untap step.");
    const g = rank(PLATEAU, [cand(sticky)], price(PLATEAU, 40000, sticky, 10));
    expect(g.picks).toEqual([]);
    expect(g.more[0].staysTapped).toBe(true);
  });

  it("reads a search's text as alike when only the mana differs", () => {
    const labels = new Map([TUTOR, SLOW].map((c) => [c.oracleId, [{
      space: "role", kind: "tutor", restrictedTo: null, affects: "self", to: null, method: null, trigger: "none", recurrence: "oneShot", threshold: null, modal: false,
    } as unknown as LabelJob]]));
    const g = rankStandIns(TUTOR, [cand(SLOW)], price(TUTOR, 4000, SLOW, 70), () => false, null, labels);
    expect(g.picks.map((r) => [r.card.name, r.likeness > 0.9, r.shared])).toEqual([["Diabolic Tutor", true, ["tutor"]]]);
  });
});
