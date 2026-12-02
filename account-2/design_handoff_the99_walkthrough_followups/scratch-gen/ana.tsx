import { G, both, done, card, DECK, CARDS, img, slug } from "./fx";
import { shellFor } from "./deckshell";
import { deckProfile, profileCard, population } from "../src/components/decks/__fixtures__/deck-profile";
import { benchmarksWire } from "../src/components/decks/__fixtures__/benchmarks";
import { checkedSynopsis, synopsisState } from "../src/components/decks/__fixtures__/synopsis";

const FULL = { ...DECK, cards: [...DECK.cards.map((c: any) => c.name === "Mountain" ? { ...c, quantity: 36 } : c), card("Dragon's Approach", "Sorcery", "Sorceries", "other", 3, { quantity: 43, manaCost: "{2}{R}" }), card("Thornbite Staff", "Kindred Artifact — Shaman Equipment", "Artifacts", "other", 2, { manaCost: "{2}" })] };
const pc = (name: string, typeLine = "Creature — Goblin", cmc = 3) => ({ ...profileCard("o-" + slug(name), name), typeLine, cmc, colorIdentity: ["R"], manaCost: "{2}{R}" });
const KRENKO = { ...pc("Krenko, Mob Boss", "Legendary Creature — Goblin Warrior", 4), oracleId: "krenko" };
const names = FULL.cards.filter((c: any) => c.name !== "Mountain").map((c: any) => pc(c.name, c.typeLine, c.cmc));
const ref = (n: string) => ({ oracleId: n.startsWith("Krenko, Mob") ? "krenko" : "o-" + slug(n), name: n });
const profile = deckProfile({
  deckId: "d1", cards: [KRENKO, ...names, { ...pc("Mountain", "Basic Land — Mountain", 0), quantity: 36 }], commanderOracleIds: [KRENKO.oracleId], identity: ["R"], condition: "R",
  commanderDeckCount: 14812, population: population({ "1": 120, "2": 3900, "3": 5600, "4": 1700, "5": 240 }, "commander", 14812),
  gameChangerIds: new Set(["o-jeska-s-will"]), tutorIds: new Set(),
  twoCardCombos: [{ variantId: "krenko-thornbite", cards: [ref("Krenko, Mob Boss"), ref("Thornbite Staff")], produces: ["Infinite Goblin tokens", "Infinite ETB", "Infinite death triggers"], bracketTag: "casual", usesCommander: true, manaValueNeeded: 0, manaNeeded: null, steps: ["Equip Thornbite Staff to Krenko.", "Tap Krenko to make Goblins.", "A Goblin entering untaps Krenko; repeat."], notablePrerequisites: null } as any],
});
const id = (n: string) => ({ oracleId: "o-" + slug(n), name: n });
const SYN = synopsisState({ art: Object.fromEntries(["Krenko, Mob Boss", "Impact Tremors", "Skullclamp", "Goblin Chieftain", "Siege-Gang Commander", "Blasphemous Act", "Thornbite Staff", "Shared Animosity"].map((n) => ["o-" + slug(n), img(n)])),
  synopsis: { id: "syn-1", fingerprint: "list", contractVersion: 13, createdAt: new Date("2026-12-01T18:00:00Z"), content: checkedSynopsis({
    overview: "Go wide fast: [[Krenko, Mob Boss]] doubles the board each turn, [[Impact Tremors]] turns every token into damage, and [[Shared Animosity]] swings for the win.",
    primer: { strategy: ["[[Skullclamp]] and a cheap Goblin turn every early token into a card.", "[[Krenko, Mob Boss]] lands on turn four and doubles the board each time he taps.", "[[Impact Tremors]] or [[Shared Animosity]] turns one wide turn into the win."],
      mulligan: { keep: ["Two lands, a rock and a two-drop Goblin."], sendBack: ["No red source, or no play before turn four."] },
      tips: [{ cards: ["Thornbite Staff"], text: "Equip [[Thornbite Staff]] to Krenko and every Goblin untaps him." }, { cards: ["Blasphemous Act"], text: "Hold [[Blasphemous Act]] until Krenko can rebuild the next turn." }] },
    landKeep: "Keep two or three lands with a rock: the curve tops out at four.", lands: { keep: { low: 2, high: 4 }, sendBack: { none: 0, under: 1, over: 6 } },
    keyCards: [{ card: "Impact Tremors", claims: ["wincon"], job: "Each token deals 1 to every opponent." }, { card: "Skullclamp", claims: ["draw"], job: "Turns spare tokens into cards." }],
    weaknesses: ["Folds to a board wipe before Krenko untaps.", "Little card draw outside Skullclamp."],
    cards: Object.fromEntries(["Krenko, Mob Boss", "Impact Tremors", "Shared Animosity", "Skullclamp", "Thornbite Staff", "Blasphemous Act"].map((n) => [n.toLowerCase(), { ...id(n), oracleId: ref(n).oracleId }])),
  }) } as any });
const AT = "2026-12-01T18:00:00Z";
G.__PROFILE = { kind: "ready", profile, analyzedAt: AT, fresh: true, versionNumber: 3, benchmarks: benchmarksWire() };
G.__SYN = SYN;
both("AN", "/decks/d1", () => shellFor({ initialView: "analysis", deck: FULL }), { d: { vh: 1000, scroll: 430 }, p: { vh: 2400, scroll: 380 } });
// 8.5 the reasoning modal
G.__LEANOPEN = true;
both("ANR", "/decks/d1", () => shellFor({ initialView: "analysis", deck: FULL }), { d: { vh: 1000, scroll: 430 }, p: { scroll: 380 } });
G.__LEANOPEN = undefined;
// 8.5 the full overview
G.__SYNOPEN = true;
both("ANO", "/decks/d1", () => shellFor({ initialView: "analysis", deck: FULL }), { d: { vh: 1000, scroll: 430 }, p: { scroll: 380 } });
G.__SYNOPEN = undefined;
// 8.5 the opening loader
{ const keep = G.__PROFILE; G.__PROFILE = undefined; G.__GATE = "loader";
both("ANL", "/decks/d1", () => shellFor({ initialView: "analysis", deck: FULL }), { d: { vh: 1000, scroll: 430 }, p: { scroll: 380 } });
G.__GATE = undefined; G.__PROFILE = keep; }
done();
