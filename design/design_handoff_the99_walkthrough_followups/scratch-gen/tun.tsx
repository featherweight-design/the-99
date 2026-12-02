import { G, both, done, card, DECK, img, slug } from "./fx";
import { shellFor } from "./deckshell";
const OVER = { ...DECK, cards: [...DECK.cards.map((c: any) => c.name === "Mountain" ? { ...c, quantity: 36 } : c), card("Dragon's Approach", "Sorcery", "Sorceries", "other", 3, { quantity: 43, manaCost: "{2}{R}" }), card("Thornbite Staff", "Kindred Artifact — Shaman Equipment", "Artifacts", "other", 2, { manaCost: "{2}" }), card("Goblin Chieftain", "Creature — Goblin", "Creatures", "other", 3, { manaCost: "{1}{R}{R}" })].map((c: any) => c.name === "Dragon's Approach" ? { ...c, quantity: 46 } : c) };
both("TUN", "/decks/d1", () => shellFor({ initialView: "tuning", deck: OVER }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1900 } });
const CUTS: any = { run: null, items: [], itemsReport: null, lastOkFingerprint: null, lastOkAt: null, modelVersionMoved: false,
  allowance: { used: 1, limit: 5, reopensAt: null, nextAt: new Date("2026-12-03T02:01:00Z") }, review: null, total: 104, bodySize: 99, over: 4,
  commander: "Krenko, Mob Boss", allLocked: false, lockedCount: 0, keyCount: 6, declaredBracket: 3, edhrecDecks: 14812, thin: false,
  rows: [{ key: "role:land", source: "role", label: "Lands", figure: 38, note: "rec 37 · 1 over" }, { key: "curve:6", source: "curve", label: "Six and up", figure: 3, note: "rec 2 · 1 over" }, { key: "low:incl", source: "inclusion", label: "In under 5% of Krenko decks", figure: 7, note: "EDHREC" }],
  chips: { medianPct: 46, flagCounts: {}, declared: 3 }, resultCurrent: false, asked: 0 };
G.__TOOL = "cuts"; G.__CUTS = CUTS;
both("CUT", "/decks/d1", () => shellFor({ initialView: "tuning", deck: OVER }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1050 } });
G.__CUTS = undefined; G.__COUNTING = true;
both("CUTC", "/decks/d1", () => shellFor({ initialView: "tuning", deck: OVER }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1050 } });
G.__COUNTING = undefined;
// 8.6 a run that named six for four, four cut; and one that named four, all cut
const NAMED = [["Ancient Den", "Artifact Land", "Artifact lands are the deck's weakest mana: no red, and an artifact-removal target."],
  ["Castle Embereth", "Land", "Its pump costs five to use, and the deck is one land over."],
  ["Faithless Looting", "Sorcery", "Card disadvantage in a deck that wants every Goblin on the board."],
  ["Valakut Exploration", "Enchantment", "Slow card flow that needs a land drop each turn to pay off."],
  ["Chaos Warp", "Instant", "The deck's only flexible answer, but in under 5% of Krenko decks."],
  ["Arcane Signet", "Artifact", "A rock past the curve's need: four drops is the top."]];
const it = (n: string, t: string, why: string, i: number, cut: boolean): any => ({ id: "c" + i, cutOracleId: "o-" + slug(n), cutName: n, cutTypeLine: t, cutImageUri: img(n), reason: why, evidence: [], position: i,
  verdict: cut ? "accepted" : "pending", inDeck: !cut, quantityBefore: cut ? 1 : null, quantityNow: cut ? 0 : 1 });
const AT99 = { ...OVER, cards: OVER.cards.filter((c: any) => !NAMED.slice(0, 4).some(([n]) => n === c.name)) };
const RUN = { id: "r1", status: "ok", errorClass: null, createdAt: new Date("2026-12-02T14:00:00Z"), droppedCount: 0 };
G.__CUTS = { ...CUTS, run: RUN, lastOkAt: RUN.createdAt, lastOkFingerprint: "f", resultCurrent: true, asked: 4, total: 100, over: 0, items: NAMED.map(([n, t, w], i) => it(n, t, w, i, i < 4)) };
both("CUTP", "/decks/d1", () => shellFor({ initialView: "tuning", deck: AT99 }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1050 } });
G.__CUTS = { ...CUTS, run: RUN, lastOkAt: RUN.createdAt, lastOkFingerprint: "f", resultCurrent: true, asked: 4, total: 100, over: 0, items: NAMED.slice(0, 4).map(([n, t, w], i) => it(n, t, w, i, true)) };
both("CUTD", "/decks/d1", () => shellFor({ initialView: "tuning", deck: AT99 }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1050 } });
const MORE = [...NAMED, ["Blasphemous Act", "Sorcery", "A wipe in a deck that wins by going wide."], ["Impact Tremors", "Enchantment", "A second copy of the damage plan the deck already has."],
  ["Goblin Chieftain", "Creature", "Haste the commander gives the board already."], ["Siege-Gang Commander", "Creature", "Five mana in a curve that tops out at four."],
  ["Skullclamp", "Artifact", "Draw the deck has enough of at this count."], ["Shared Animosity", "Enchantment", "One of two wide finishers; the other stays."]];
G.__CUTS = { ...CUTS, run: RUN, lastOkAt: RUN.createdAt, lastOkFingerprint: "f", resultCurrent: true, asked: 8, total: 100, over: 0, items: MORE.map(([n, t, w], i) => it(n, t, w, i, i < 8)) };
both("CUTDL", "/decks/d1", () => shellFor({ initialView: "tuning", deck: AT99 }), { d: { vh: 1000, scroll: 2200 }, p: { scroll: 3200 } });
both("CUTDT", "/decks/d1", () => shellFor({ initialView: "tuning", deck: AT99 }), { d: { vh: 1000, scroll: 760 }, p: { scroll: 1050 } });
G.__CUTS = undefined; G.__TOOL = undefined;
done();
