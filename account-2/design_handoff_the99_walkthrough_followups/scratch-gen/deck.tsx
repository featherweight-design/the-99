import { G, app, both, done, card, DECK, SUGS, NEW, CARDS, commander, img, crop, fact, slug } from "./fx";
import { BuilderShell } from "../src/components/decks/builder-shell";
import { recommendedMix } from "../src/lib/decks/mix";
import { provenanceForm } from "../src/lib/cards/price-fact";
import { SwapToolsProvider } from "../src/lib/swaps/context";
import { GotItProvider } from "../src/components/decks/got-it";
import { ChangeCommanderProvider } from "../src/components/decks/change-commander-context";
import { creditsCopy } from "../src/lib/copy/credits";
import { synopsisCopy } from "../src/lib/copy/synopsis";
import { ChangeCommanderSheet } from "../src/components/decks/change-commander-sheet";

const V = (number: number, note: string | null, adds: number, removes: number, days: number): any => ({
  id: "v" + number, number, committedAt: new Date(NEW.getTime() - days * 864e5), note, commanderOracleId: "krenko", partnerOracleId: null,
  commanderSince: new Date("2026-09-01"), partnerSince: null, cardCount: 99, adds, removes, manaValue: 2.9 + number / 10, gamesHeld: number, commanderName: "Krenko, Mob Boss", partnerName: null,
});
const VERSIONS = [V(3, "Cut the slow artifacts for more goblins", 6, 4, 3), V(2, "After game night: more removal", 3, 3, 17), V(1, null, 0, 0, 40)];
const dc = (name: string, typeLine: string, from: number, to: number, own = true, price = 300, manaCost = "{2}{R}"): any => ({
  oracleId: "o-" + slug(name), name, typeLine, manaCost, layout: "normal", from, to, ownedNow: own ? to : 0, buy: own ? 0 : to, imageUri: img(name), printedName: null, price: fact(price) });
const DIFF = { newestAsOf: NEW,
  in: [dc("Goblin Chieftain", "Creature — Goblin", 0, 1, true, 210, "{1}{R}{R}"), dc("Siege-Gang Commander", "Creature — Goblin", 0, 1, true, 180, "{3}{R}{R}"), dc("Legion Warboss", "Creature — Goblin Soldier", 0, 1, false, 450),
       dc("Skullclamp", "Artifact — Equipment", 0, 1, true, 220, "{1}"), dc("Jeska's Will", "Sorcery", 0, 1, false, 1260), dc("Impact Tremors", "Enchantment", 0, 1, true, 150, "{1}{R}")],
  out: [dc("Mind Stone", "Artifact", 1, 0, true, 90, "{2}"), dc("Thought Vessel", "Artifact", 1, 0, true, 110, "{2}"), dc("Fellwar Stone", "Artifact", 1, 0, true, 80, "{2}"), dc("Wheel of Fortune", "Sorcery", 1, 0, true, 9000, "{2}{R}")] };

const shell = (over: any = {}) => (
  <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
  <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">
  <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={SUGS} degraded={false} firstRun={false}
    commanderIdentity={["R"]} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} {...over} />
  </GotItProvider></SwapToolsProvider></ChangeCommanderProvider>
);
const ONLY = process.argv[2] ?? "";
// Full pages, for measuring and the sticky boards
both("PAGE", "/decks/d1", () => shell(), { d: { full: true }, p: { full: true } });
// 8.1 sticky: scrolled into the list
G.__PINNED = true;
both("STK", "/decks/d1", () => shell(), { d: { scroll: 1150 }, p: { scroll: 1650 } });
G.__TABSHIDE = true; app("STKH-phone", "phone", "/decks/d1", () => shell(), { scroll: 1650 }); G.__TABSHIDE = undefined;
G.__PINNED = undefined;
// 8.4 To buy box
both("SHOP", "/decks/d1", () => shell({ initialBody: "shopping" }), { d: { scroll: 700 }, p: { scroll: 1030 } });
G.__LIMITOPEN = true;
both("SHOPL", "/decks/d1", () => shell({ initialBody: "shopping" }), { d: { scroll: 700 }, p: { scroll: 1030 } });
G.__LIMITOPEN = undefined;
for (const v of ["A", "B", "C"]) {
  G.__CAPV = v;
  both("CAP" + v, "/decks/d1", () => shell({ initialBody: "shopping" }), { d: { scroll: 700 }, p: { scroll: 1030 } });
  G.__LIMITOPEN = true;
  both("CAPE" + v, "/decks/d1", () => shell({ initialBody: "shopping" }), { d: { scroll: 700 }, p: { scroll: 1030 } });
  G.__LIMITOPEN = undefined;
}
G.__CAPV = undefined;
// 8.9 Versions, v3 open
G.__VOPEN = "v3"; G.__DIFF = DIFF;
both("VER", "/decks/d1", () => shell({ versions: VERSIONS, initialView: "versions" }), { d: { full: true }, p: { full: true } });
G.__LS = { "the99:deck-view": "card" };
both("VERT", "/decks/d1", () => shell({ versions: VERSIONS, initialView: "versions" }), { d: { full: true }, p: { full: true } });
G.__LS = undefined;
G.__VOPEN = undefined; G.__DIFF = undefined;
// 8.10 Export
G.__OPEN = "export";
both("EXP", "/decks/d1", () => shell(), { d: { vh: 900 }, p: {} });
G.__OPEN = undefined;
// 8.11 Change commander
const half = (name: string, over: any = {}) => ({ oracleId: "o-" + slug(name), name, manaCost: "{2}{R}{R}", cmc: 4, artCropUri: crop(name), imageUri: img(name),
  inDeck: false, owned: true, availability: { owned: 1, hard: 0, soft: 0, free: 1, claims: [] }, price: fact(250), printedName: null, ...over });
const m = (n: string) => ({ oracleId: "o-" + slug(n), name: n, imageUri: img(n) });
const cand = (h: any, n: number, matched: string[]) => ({ key: h.oracleId, halves: [h], fit: { n, of: 62 }, matched: matched.map(m), deckCount: 900 - n * 7 });
G.__CC = { current: [{ oracleId: "krenko", name: "Krenko, Mob Boss", cmc: 4, manaCost: "{2}{R}{R}", imageUri: img("Krenko, Mob Boss") }], identity: ["R"], counted: 62,
  yours: [cand(half("Krenko, Tin Street Kingpin", { inDeck: true, manaCost: "{2}{R}" }), 48, ["Goblin Rabblemaster", "Impact Tremors", "Skullclamp", "Goblin Chieftain", "Siege-Gang Commander", "Legion Warboss", "Shared Animosity", "Blasphemous Act", "Jeska's Will", "Light Up the Stage", "Lightning Bolt", "Sol Ring", "Abrade", "Anger of the Gods", "Arcane Signet", "Castle Embereth", "Chaos Warp", "Dragon's Approach", "Faithless Looting", "Fellwar Stone", "Mind Stone", "Thought Vessel", "Thornbite Staff", "Valakut Exploration", "Vandalblast", "Wheel of Fortune", "Firebending Lesson", "Mountain", "Goblin Instigator", "Goblin Matron", "Goblin Warchief", "Beetleback Chief", "Mogg War Marshal", "Skirk Prospector", "Goblin Ringleader", "Battle Hymn", "Purphoros's Intervention", "Krenko's Command", "Dragon Fodder", "Hordeling Outburst", "Empty the Warrens", "Goblin Bombardment", "Throne of the God-Pharaoh", "Coat of Arms", "Akroma's Memorial", "Ashnod's Altar", "Phyrexian Altar", "Mob Rule"]),
          cand(half("Purphoros, God of the Forge", { inDeck: true, manaCost: "{3}{R}" }), 41, ["Impact Tremors", "Siege-Gang Commander", "Goblin Chieftain"])],
  toBuy: [cand(half("Legion Warboss", { owned: false, availability: null, price: fact(450), manaCost: "{2}{R}" }), 22, ["Goblin Rabblemaster", "Goblin Chieftain"])],
  claimsKnown: true, newestAsOf: NEW, partnerAdd: null };
both("CC", "/decks/d1", () => <>{shell()}<ChangeCommanderSheet deckId="d1" deckName={DECK.name} pair={false} hasVersion onClose={() => {}} /></>, { d: { vh: 900 }, p: {} });
G.__CCOPEN = "o-krenko-tin-street-kingpin";
both("CCX", "/decks/d1", () => <>{shell()}<ChangeCommanderSheet deckId="d1" deckName={DECK.name} pair={false} hasVersion onClose={() => {}} /></>, { d: { vh: 1000 }, p: { vh: 1100 } });
G.__CCOPEN = undefined;
G.__CC = undefined;
// 11.12 What uses credits? on the Analysis tab's spent note
G.__ANOTE = { text: `${synopsisCopy.pressNote.analyzeUsedUp} ${creditsCopy.withMore(creditsCopy.spent(5, new Date("2026-12-03T02:01:00Z")), true)}`, writes: false };
const FULL = { ...DECK, cards: [...DECK.cards.map((c: any) => c.name === "Mountain" ? { ...c, quantity: 36 } : c), card("Dragon's Approach", "Sorcery", "Sorceries", "other", 3, { quantity: 44, manaCost: "{2}{R}" })] };
// 8.5 R2: the overview block while it writes, holding the idle height
G.__AEPHASE = true;
G.__HOLDH = 396; app("ANW-desk", "desk", "/decks/d1", () => shell({ initialView: "analysis", deck: FULL }), { vh: 900, scroll: 420 });
G.__HOLDH = 640; app("ANW-phone", "phone", "/decks/d1", () => shell({ initialView: "analysis", deck: FULL }), { scroll: 1120 });
G.__AEPHASE = undefined; G.__HOLDH = undefined;
both("ANA", "/decks/d1", () => shell({ initialView: "analysis", deck: FULL }), { d: { vh: 900, scroll: 420 }, p: { scroll: 1120 } });
G.__WUC = true;
both("WUC", "/decks/d1", () => { const { WhatUsesCreditsSheet } = require("../src/components/credits/what-uses-credits-sheet"); return <>{shell({ initialView: "analysis", deck: FULL })}<WhatUsesCreditsSheet onClose={() => {}} suggestedTwo upgradeUnits={2} /></>; }, { d: { vh: 900, scroll: 420 }, p: { scroll: 1120 } });
G.__WUC = undefined; G.__ANOTE = undefined;
done();
