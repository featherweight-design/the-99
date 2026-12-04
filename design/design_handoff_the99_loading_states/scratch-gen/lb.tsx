import { G, both, done, card, DECK, img, slug } from "./fx";
import { shellFor } from "./deckshell";
import { deckProfile, profileCard, population } from "../src/components/decks/__fixtures__/deck-profile";
import { benchmarksWire } from "../src/components/decks/__fixtures__/benchmarks";
import { checkedSynopsis, synopsisState } from "../src/components/decks/__fixtures__/synopsis";

const FULL = { ...DECK, filled: true, cards: [...DECK.cards.map((c: any) => c.name === "Forest" ? { ...c, quantity: 77 } : c),
  card("Lifecrafter's Bestiary", "Artifact", "Artifacts", "draw", 3, { quantity: 1, manaCost: "{3}", imageUri: null, artCropUri: null }),
  card("Sylvan Scrying", "Sorcery", "Sorceries", "ramp", 2, { quantity: 1, manaCost: "{1}{G}", imageUri: null, artCropUri: null }),
  card("Overrun", "Sorcery", "Sorceries", "other", 5, { quantity: 1, manaCost: "{2}{G}{G}{G}", imageUri: null, artCropUri: null })] };
FULL.built = FULL.cards.reduce((s: number, c: any) => s + c.quantity, 0); FULL.total = FULL.built; FULL.ownedCount = FULL.built - 2; FULL.coveredCount = FULL.ownedCount;
console.log("built", FULL.built);
const pc = (name: string, typeLine = "Creature — Dinosaur", cmc = 3) => ({ ...profileCard("o-" + slug(name), name), typeLine, cmc, colorIdentity: ["G"], manaCost: "{2}{G}" });
const GH = { ...pc("Ghalta, Primal Hunger", "Legendary Creature — Elder Dinosaur", 12), oracleId: "ghalta" };
const names = FULL.cards.filter((c: any) => c.name !== "Forest").map((c: any) => ({ ...pc(c.name, c.typeLine, c.cmc), quantity: c.quantity }));
const ref = (n: string) => ({ oracleId: n.startsWith("Ghalta") ? "ghalta" : "o-" + slug(n), name: n });
const profile = deckProfile({
  deckId: "d1", cards: [GH, ...names, { ...pc("Forest", "Basic Land — Forest", 0), quantity: 36 }], commanderOracleIds: [GH.oracleId], identity: ["G"], condition: "G",
  commanderDeckCount: 9812, population: population({ "1": 140, "2": 3100, "3": 4900, "4": 1500, "5": 172 }, "commander", 9812),
  gameChangerIds: new Set(), tutorIds: new Set(), twoCardCombos: [],
});
const id = (n: string) => ({ oracleId: ref(n).oracleId, name: n });
const ART = ["Ghalta, Primal Hunger", "Polyraptor", "Avenger of Zendikar"];
export const SYN = synopsisState({ art: Object.fromEntries(ART.map((n) => [ref(n).oracleId, img(n)])),
  synopsis: { id: "syn-1", fingerprint: "list", contractVersion: 13, createdAt: new Date("2026-12-01T18:00:00Z"), content: checkedSynopsis({
    overview: "Ramp hard, then land [[Ghalta, Primal Hunger]] for two mana on a wide board; [[Avenger of Zendikar]] and [[Polyraptor]] fill that board.",
    primer: { strategy: ["Elves and rocks get you to five mana by turn three.", "[[Avenger of Zendikar]] makes the board that discounts [[Ghalta, Primal Hunger]].", "Trample through with [[Overrun]] for the win."],
      mulligan: { keep: ["Three lands and a mana dork."], sendBack: ["No green source, or nothing to cast before turn four."] },
      tips: [{ cards: ["Polyraptor"], text: "Hold [[Polyraptor]] until a board wipe is unlikely." }] },
    landKeep: "Keep three lands with a dork.", lands: { keep: { low: 3, high: 5 }, sendBack: { none: 0, under: 2, over: 6 } },
    keyCards: [{ card: "Avenger of Zendikar", claims: ["wincon"], job: "Makes a wide board in one turn." }, { card: "Garruk's Uprising", claims: ["draw"], job: "Draws off every big creature." }],
    weaknesses: ["Folds to an early board wipe.", "Little interaction for flyers."],
    cards: Object.fromEntries(["Ghalta, Primal Hunger", "Avenger of Zendikar", "Polyraptor", "Overrun"].map((n) => [n.toLowerCase(), id(n)])),
  }) } as any });
const AT = "2026-12-01T18:00:00Z";
export const READ = { profile, analyzedAt: AT, fresh: true, versionNumber: 3, benchmarks: benchmarksWire() };
export const sh = () => shellFor({ initialView: "analysis", deck: FULL });
export const FULLDECK = FULL;
const o = { d: { vh: 2100 }, p: { vh: 3300 } };
export function base() {
  G.__SYN = SYN;
  G.__PROFILE = { kind: "ready", ...READ }; both("AN", "/decks/d1", sh, o);
  G.__PROFILE = { kind: "idle" }; G.__SYN = undefined; both("AE", "/decks/d1", sh, o);
  G.__PROFILE = { kind: "loading", held: null }; G.__HOLD = "reading"; both("AL", "/decks/d1", sh, o);
  G.__PROFILE = { kind: "ready", ...READ }; G.__HOLD = "writing"; both("AW", "/decks/d1", sh, o); G.__HOLD = undefined;
  G.__PROFILE = { kind: "failed", held: null }; both("AF", "/decks/d1", sh, o);
  G.__SYN = SYN; G.__PROFILE = { kind: "idle" }; G.__GATE = "loader"; both("OL", "/decks/d1", sh, o); G.__GATE = undefined; G.__SYN = undefined;
  G.__PROFILE = undefined;
}
if (process.argv[1]?.endsWith("lb.tsx")) { base(); done(); }
