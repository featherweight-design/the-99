// Maybeboard R1-R2 boards.
import { G, both, app, done, card } from "./fx";
import { shellFor } from "./deckshell";
import { deckAt, deckOf, ZCARDS, FILL } from "./fxz";
import { MaybeToast } from "../src/components/decks/maybe-box";
import { maybeCopy as mc } from "../src/lib/copy/maybe";
// R2: maybes whose art is in the repo's design/*/art crops, so Card view draws real art.
const M = (name: string, manaCost: string, file: string, owned = true) => ({ oracleId: "m-" + name, name, manaCost, owned, imageUri: `art/c-${file}.jpg` });
export const MAYBES = [M("Tam, the Possibility", "{1}{G}{U}", "tam"), M("Alrund, God of the Cosmos", "{3}{U}{U}", "alrund", false),
  M("Beorn the Fierce", "{3}{G}{G}", "beorn"), M("Avabruck Caretaker", "{4}{G}{G}", "avabruck-caretaker", false)];
const Z = { commanderIdentity: ["G", "U"] };
const END = "window.scrollTo(0, document.documentElement.scrollHeight)";
const FOOT = "document.documentElement.style.setProperty('--deck-foot-h', (document.querySelector('[data-testid=quick-add-dock]')?.getBoundingClientRect().height ?? 0) + 'px');";
const ONLY = process.argv[2] ?? "";
// B1 where it lives: the foot of Your deck, after the groups (and Tokens), 96 cards
const D96 = deckAt(96);
G.__MAYBE = { cards: MAYBES, deckCount: 96 };
both("LIST", "/decks/d1", () => shellFor({ deck: D96, ...Z }), { d: { js: END }, p: { js: END } });
G.__LS = { "the99:deck-maybe-fold": "closed" };
both("FOLD", "/decks/d1", () => shellFor({ deck: D96, ...Z }), { d: { js: END }, p: { js: END } });
G.__LS = undefined;
// B2 empty
G.__MAYBE = { cards: [], deckCount: 96 };
both("EMPTY", "/decks/d1", () => shellFor({ deck: D96, ...Z }), { d: { js: END }, p: { js: END } });
// B3 at the 99 limit
const D99 = deckAt(99);
G.__MAYBE = { cards: MAYBES, deckCount: 99 };
both("LIMIT", "/decks/d1", () => shellFor({ deck: D99, ...Z }), { d: { js: END }, p: { js: END } });
// B3b after Add to deck at 99: 100 of 99, the row gone, the receipt
const D100 = deckAt(100, []);
G.__MAYBE = { cards: MAYBES.slice(1), deckCount: 100 };
// R2: no line and no over wording; the deck's own count at the top says 100 of 99.
both("LIMITADD", "/decks/d1", () => <>{shellFor({ deck: D100, ...Z })}<MaybeToast staticStack title={mc.toast.added("Tam, the Possibility")} detail={mc.toast.addedDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { js: FOOT }, p: { js: FOOT } });
// B4 the row's two moves, receipts
G.__MAYBE = { cards: MAYBES.slice(1), deckCount: 97 };
both("ADDED", "/decks/d1", () => <>{shellFor({ deck: deckAt(97), ...Z })}<MaybeToast staticStack title={mc.toast.added("Tam, the Possibility")} detail={mc.toast.addedDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { js: END + ";" + FOOT }, p: { js: END + ";" + FOOT } });
G.__MAYBE = { cards: MAYBES.filter((m) => m.name !== "Beorn the Fierce"), deckCount: 96 };
both("REMOVED", "/decks/d1", () => <>{shellFor({ deck: D96, ...Z })}<MaybeToast staticStack title={mc.toast.removed("Beorn the Fierce")} detail={mc.toast.removedDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { js: END + ";" + FOOT }, p: { js: END + ";" + FOOT } });
// B5 Card view (R2). Grouped by role so the last group in frame (Other) is cards whose art the repo holds.
const ART = new Set(["Avenger of Zendikar", "Cemetery Prowler", "Polyraptor", "Mystical Tutor"]);
const tcards = [...ZCARDS, ...FILL].filter((c: any) => (c.role !== "other" || ART.has(c.name)) && c.name !== "Moonmist").map((c: any) => c.role === "wipe" ? { ...c, role: "wipes" } : c).map((c: any) => ({ ...c, manaCost: c.manaCost === "" ? null : c.manaCost, role: c.name.startsWith("Tatyova") || c.name.startsWith("Aesi") ? "draw" : c.role }));
const tnow = tcards.reduce((s: number, c: any) => s + c.quantity, 0);
const DT = deckOf(tcards.map((c: any) => c.name === "Forest" ? { ...c, quantity: c.quantity + (96 - tnow) } : c));
const BOX = "(()=>{const b=document.querySelector('[data-maybe-box]');window.scrollTo(0,b.getBoundingClientRect().top+window.scrollY-12)})()";
const OTHER = "(()=>{const h=[...document.querySelectorAll('span.font-display')].find(e=>/^Threats/i.test(e.textContent.trim()));if(h)window.scrollTo(0,h.getBoundingClientRect().top+window.scrollY-OFF)})()";
G.__LS = { "the99:deck-view": "card", "the99:deck-grouping": "role" };
G.__MAYBE = { cards: MAYBES };
app("TILE-desk", "desk", "/decks/d1", () => shellFor({ deck: DT, ...Z }), { vh: 940, js: OTHER.replace("OFF", "24") });
app("TILE-phone", "phone", "/decks/d1", () => shellFor({ deck: DT, ...Z }), { vh: 960, js: BOX });
G.__MAYBE = { cards: MAYBES.slice(1) };
const DTA = deckOf([...DT.cards, card("Tam, the Possibility", "Legendary Creature — Gorgon Wizard", "Creatures", "other", 3, { manaCost: "{1}{G}{U}", imageUri: "art/c-tam.jpg" })]);
const TADD = () => <>{shellFor({ deck: DTA, ...Z })}<MaybeToast staticStack title={mc.toast.added("Tam, the Possibility")} detail={mc.toast.addedDetail} onUndo={() => {}} onDone={() => {}} /></>;
app("TILEADD-desk", "desk", "/decks/d1", TADD, { vh: 940, js: OTHER.replace("OFF", "24") + ";" + FOOT });
app("TILEADD-phone", "phone", "/decks/d1", TADD, { vh: 960, js: BOX + ";" + FOOT });
G.__MAYBE = undefined; G.__LS = undefined;
// B6 from the search bar (R3): a Maybeboard cell on each quick-add result, between the name and Add.
const R = (name: string, typeLine: string, manaCost: string, cmc: number, file: string, owned: boolean, ownedQty = owned ? 1 : 0) => ({ oracleId: "m-" + name, name, typeLine, owned, ownedQty,
  cardTypeGroup: "Creatures", role: "other", imageUri: `art/c-${file}.jpg`, manaCost, cmc, availability: null, flavorName: null, facts: [] });
const QR = [R("Tam, the Possibility", "Legendary Creature — Gorgon Wizard", "{1}{G}{U}", 3, "tam", true),
  R("Beorn the Fierce", "Legendary Creature — Bear Shapeshifter Warrior", "{3}{G}{G}", 5, "beorn", true, 2),
  R("Alrund, God of the Cosmos", "Legendary Creature — God", "{3}{U}{U}", 5, "alrund", false)];
G.__MAYBE = { cards: [] };
G.__QA = { query: "the", results: QR, ownedOnly: false, maybe: [] };
both("QA", "/decks/d1", () => shellFor({ deck: D96, ...Z }), { d: { js: END }, p: { js: END } });
G.__MAYBE = { cards: MAYBES.slice(0, 1) };
G.__QA = { query: "the", results: QR, ownedOnly: false, maybe: [QR[0].oracleId] };
both("QASENT", "/decks/d1", () => <>{shellFor({ deck: D96, ...Z })}<MaybeToast staticStack title={mc.toast.parked("Tam, the Possibility")} detail={mc.toast.parkedDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { js: END + ";" + FOOT }, p: { js: END + ";" + FOOT } });
G.__QA = undefined; G.__MAYBE = undefined;
done();
