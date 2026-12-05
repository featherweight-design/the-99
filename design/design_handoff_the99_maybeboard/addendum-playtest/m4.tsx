// Maybeboard play-test boards (2026-12-05): the shipped deck page with the proposal on top.
import { G, both, app, done, card } from "./fx";
import { shellFor } from "./deckshell";
import { deckAt, deckOf, ZCARDS, FILL } from "./fxz";
import { DeckMaybeProvider } from "../src/components/decks/deck-maybe-context";
const M = (name: string, manaCost: string, file: string, owned = true) => ({ oracleId: "m-" + name, name, manaCost, owned, imageUri: `art/c-${file}.jpg` });
const MAYBES = [M("Tam, the Possibility", "{1}{G}{U}", "tam"), M("Alrund, God of the Cosmos", "{3}{U}{U}", "alrund", false),
  M("Beorn the Fierce", "{3}{G}{G}", "beorn"), M("Avabruck Caretaker", "{4}{G}{G}", "avabruck-caretaker", false)];
const Z = { commanderIdentity: ["G", "U"] };
const END = "window.scrollTo(0, document.documentElement.scrollHeight)";
const BOX = "(()=>{const b=document.querySelector('[data-maybe-box]');window.scrollTo(0,b.getBoundingClientRect().top+window.scrollY-140)})()";
const D96 = deckAt(96);
const page = (cards: any[], deck: any = D96) => () => <DeckMaybeProvider deckId="d1" cards={cards}>{shellFor({ deck, ...Z })}</DeckMaybeProvider>;
const spent = (name: string, kind: "removed" | "added") => { const i = MAYBES.findIndex((m) => m.name === name); return new Map([[MAYBES[i].oracleId, { kind, card: MAYBES[i], at: i }]]); };
// P1 the search row: the Maybeboard's own mark in a ghost square (not the wishlist bookmark), Tam already on it, no toast.
const R = (name: string, typeLine: string, manaCost: string, cmc: number, file: string, owned: boolean, ownedQty = owned ? 1 : 0) => ({ oracleId: "m-" + name, name, typeLine, owned, ownedQty,
  cardTypeGroup: "Creatures", role: "other", imageUri: `art/c-${file}.jpg`, manaCost, cmc, availability: null, flavorName: null, facts: [] });
const QR = [R("Tam, the Possibility", "Legendary Creature — Gorgon Wizard", "{1}{G}{U}", 3, "tam", true),
  R("Beorn the Fierce", "Legendary Creature — Bear Shapeshifter Warrior", "{3}{G}{G}", 5, "beorn", true, 2),
  R("Alrund, God of the Cosmos", "Legendary Creature — God", "{3}{U}{U}", 5, "alrund", false)];
G.__QA = { query: "the", results: QR, ownedOnly: false };
both("SEARCH", "/decks/d1", page(MAYBES.slice(0, 1)), { d: { js: END }, p: { js: END } });
G.__QA = undefined;
// P2 the box's ✕: the row becomes the deck list's in-place undo at once (optimistic). No toast.
G.__MSPENT = spent("Beorn the Fierce", "removed");
both("REMOVED", "/decks/d1", page(MAYBES), { d: { js: END }, p: { js: END } });
// P3 Add to deck: the same slot, "added to the deck", and the card is in its group above.
G.__MSPENT = spent("Tam, the Possibility", "added");
both("ADDED", "/decks/d1", page(MAYBES.slice(1), deckAt(97)), { d: { js: END }, p: { js: END } });
// P4 Card view: the deck's UndoTile in the card's place.
G.__LS = { "the99:deck-view": "card" };
G.__MSPENT = spent("Beorn the Fierce", "removed");
app("TILE-desk", "desk", "/decks/d1", page(MAYBES), { vh: 610, js: BOX.replace("-140", "-64") });
app("TILE-phone", "phone", "/decks/d1", page(MAYBES), { vh: 960, js: BOX });
G.__MSPENT = undefined; G.__LS = undefined;
done();
