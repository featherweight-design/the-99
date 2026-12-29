import type { FitsRead } from "../swaps/fits";
import type { FitsCutView, StoredFitsPick } from "../swaps/fits-read-state";

/** The sample card, decks and read the Find a deck for it preview is drawn from (`held-find-deck.tsx`). Reference data, not copy. */
export const img = (kind: "normal" | "art_crop", id: string) => `https://cards.scryfall.io/${kind}/front/${id[0]}/${id[1]}/${id}.jpg`;

export const CARD = "Jennika's Technique";
export const CARD_ID = "df559199-c8b9-455b-aa07-0a042348de96";
/** A card's id here is its printing's: nothing looks one up. */
const REPERCUSSION = "d0f3c78e-16c0-4fbc-8ef4-fbf610f9d464";
const DIAMOND = "5a561484-438b-4ce9-911e-97078ac5b0fa";
const WITCH = "8adbd4a5-3171-495a-a540-0ecf280b77fc";
export const KRATOS = "fb97e2a1-0e86-4c12-8d31-6ff7b825ca10";
export const ASMOR = "d99a9a7d-d9ca-4c11-80ab-e39d5943a315";

export const DECKS: FitsRead["fits"] = [
  { id: "d1", name: "Kratos", commanders: ["Kratos, God of War"], need: null, reason: { kind: "combo", with: { oracleId: REPERCUSSION, name: "Repercussion", imageUri: img("normal", REPERCUSSION) } }, art: img("art_crop", KRATOS), size: 100 },
  { id: "d2", name: "Food Fight", commanders: ["Asmoranomardicadaistinaculdacar"], need: { role: "removal", have: 5, target: 8 }, reason: null, art: img("art_crop", ASMOR), size: 100 },
  { id: "d3", name: "Zada’s Copies", commanders: ["Zada, Hedron Grinder"], need: null, reason: { kind: "theme", theme: "spellslinger", n: 22 }, art: img("art_crop", "d582b933-adbe-4706-a3c9-c19b6c52fd72"), size: 100 },
  { id: "d4", name: "Goblin Rush", commanders: ["Krenko, Mob Boss"], need: { role: "removal", have: 4, target: 8 }, reason: null, art: img("art_crop", "824b2d73-2151-4e5e-9f05-8f63e2bdcaa9"), size: 100 },
  { id: "d5", name: "Dragon Hoard", commanders: ["The Ur-Dragon"], need: null, reason: null, art: img("art_crop", "10d42b35-844f-4a64-9981-c6118d45e826"), size: 100 },
];
/** A deck that has the card already. */
export const HOLDS: FitsRead["holds"] = [{ id: "h1", name: "Burn Book", commanders: ["Torbran, Thane of Red Fell"], quantity: 1 }];
export const PICKS: StoredFitsPick[] = [
  {
    deckId: "d1", planSource: "v2", cut: null, cites: [], parts: [
      { card: REPERCUSSION }, { text: " turns damage dealt to each creature into life loss for its controller, so it makes " }, { card: CARD_ID },
      { text: " sweep the board while burning every player, which is how this deck plans to win." },
    ],
  },
  {
    deckId: "d2", planSource: "v2", cut: null, cites: [], parts: [
      { text: "Wraths keep the board in check here, so " }, { card: CARD_ID }, { text: " clears small creatures while " }, { card: WITCH }, { text: " drains opponents as Food is cashed in." },
    ],
  },
];
export const NAMES = { [CARD_ID]: CARD, [REPERCUSSION]: "Repercussion", [DIAMOND]: "Fire Diamond", [WITCH]: "Tempting Witch", [KRATOS]: "Kratos, God of War", [ASMOR]: "Asmoranomardicadaistinaculdacar" };
export const IMAGES = Object.fromEntries(Object.keys(NAMES).map((id) => [id, img("normal", id)]));
export const FOUND: FitsCutView = { deckId: "d1", state: "found", oracleId: DIAMOND, reason: "Enters tapped, while the deck’s other two-mana rocks do not." };
