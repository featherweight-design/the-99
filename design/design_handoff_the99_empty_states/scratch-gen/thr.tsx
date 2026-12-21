// Thranduil vs Elves fixture (held-copy round, 2026-12-19). Prices from Scryfall usd.
import { NEW, fact } from "./fx";
// @ts-ignore
import RAW from "./thr.json";
export const ELVES = ["Elvish Archdruid", "Priest of Titania", "Heritage Druid", "Elvish Warmaster", "Dwynen's Elite", "Beast Whisperer",
  "Wirewood Symbiote", "Nettle Sentinel", "Elvish Visionary", "Ezuri's Predation", "Leaf-Crowned Visionary", "Craterhoof Behemoth"];
export const TAT = ["Rampant Growth", "Cultivate"];
export const MULTI = ["Elvish Mystic"];
export const UNOWNED = ["Elvish Clancaller", "Thranduil's Company", "Thranduil's Decree", "Elvish Champion", "Timberwatch Elf", "Shaman of the Pack"];
const claim = (id: string, name: string) => ({ id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true, since: 1, versionNumber: 3 });
const E_ = claim("elves", "Elves"), T_ = claim("tat", "Tatyova Lands"), M_ = claim("gol", "Golgari Elves");
const SPREAD_T = ["Elvish Warmaster", "Dwynen's Elite"], SPREAD_M = ["Nettle Sentinel", "Wirewood Symbiote", "Elvish Visionary"];
export function thrCards(fx: any = {}) {
  const lockedInElves: string[] = fx.lockedInElves ?? [];
  const pulled: string[] = fx.pulled ?? [];
  const cards = (RAW as any[]).map((r) => {
    let owned = fx.allOwned ? true : !UNOWNED.includes(r.name), availability: any = null;
    if (fx.allOwned) return { oracleId: "o-" + r.file, name: r.name, typeLine: r.type, cardTypeGroup: r.group, role: r.role, cmc: r.cmc, owned, quantity: 1, auto: true, price: fact(r.cents || null), manaCost: r.mana || null, imageUri: `http://app.local/art/c-${r.file}.jpg`, artCropUri: null, printedName: null, printedSetCode: null, printedCollectorNumber: null, availability: null };
    if (ELVES.includes(r.name) && !pulled.includes(r.name)) availability = { owned: 1, hard: 1, soft: 0, free: -1, claims: [{ ...E_, locked: lockedInElves.includes(r.name) }] };
    if (fx.spread && SPREAD_T.includes(r.name)) availability = { owned: 1, hard: 1, soft: 0, free: -1, claims: [T_] };
    if (fx.spread && SPREAD_M.includes(r.name)) availability = { owned: 1, hard: 1, soft: 0, free: -1, claims: [M_] };
    if (TAT.includes(r.name)) availability = { owned: 1, hard: 1, soft: 0, free: -1, claims: [T_] };
    if (MULTI.includes(r.name)) availability = { owned: 2, hard: 2, soft: 0, free: -1, claims: [E_, T_] };
    return { oracleId: "o-" + r.file, name: r.name, typeLine: r.type, cardTypeGroup: r.group, role: r.role, cmc: r.cmc, owned, quantity: 1, auto: true,
      price: fact(r.cents || null), manaCost: r.mana || null, imageUri: `http://app.local/art/c-${r.file}.jpg`, artCropUri: null,
      printedName: null, printedSetCode: null, printedCollectorNumber: null, availability };
  });
  const basics = [["Forest", 24 - (fx.short ?? 0)], ["Island", 19], ["Swamp", 19]].map(([n, q]: any) => ({ oracleId: "o-" + n.toLowerCase(), name: n, typeLine: "Basic Land — " + n, cardTypeGroup: "Lands", role: "land", cmc: 0, owned: true, quantity: q, auto: true, price: fact(5), manaCost: null, imageUri: null, artCropUri: null, printedName: null, printedSetCode: null, printedCollectorNumber: null, availability: null }));
  return [...cards, ...basics];
}
export const thrCommander: any = { oracleId: "thranduil", name: "Thranduil, the Elvenking", colorIdentity: ["B", "G", "U"], manaCost: "{2}{B}{G}{U}", cmc: 5,
  typeLine: "Legendary Creature — Elf Noble", oracleText: null, imageUri: "http://app.local/art/c-thranduil-the-elvenking.jpg", artCropUri: "http://app.local/art/a-thranduil-the-elvenking.jpg", owned: true };
export function thrDeck(fx: any = {}): any {
  const cards = thrCards(fx);
  const built = cards.reduce((s: number, c: any) => s + c.quantity, 0);
  const toBuy = cards.filter((c: any) => !c.owned).length;
  return { id: "d1", name: "Thranduil", createdAt: new Date("2026-12-18"), filled: fx.filled ?? true, commander: thrCommander, partner: null, cards,
    unresolvedRows: [], built, ownedCount: built - toBuy, coveredCount: built - toBuy, toBuyCount: toBuy, total: built, declaredBracket: 3,
    intent: null, intentSeeded: false, noteCounts: { gameChanger: 0, extraTurns: 0, tutor: 0 }, limits: { capCents: 1200, sets: [], ownedOnly: false } };
}
export { NEW };
