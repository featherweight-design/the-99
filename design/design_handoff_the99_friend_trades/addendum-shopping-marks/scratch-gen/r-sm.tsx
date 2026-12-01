// Trade marks in Shopping R1 (2026-12-01): a deck's Shopping and All shopping with every spare mark, the key, and the
// spares sheet on a card in a trade, rendered from the shipped components with proposal.diff (+ render.diff seeds).
import { app, done } from "./shell";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { Decklist } from "../src/components/decks/decklist";
import { DeckRowWiringProvider } from "../src/components/decks/deck-row-wiring";
import { LIVE_ROW_WIRING } from "../src/components/decks/deck-row-wiring-live";
import { CartView } from "../src/components/decks/cart/cart-view";
import { StoreProvider } from "../src/components/stores/store-provider";
import { recommendedMix } from "../src/lib/decks/mix";
import { projected } from "../src/lib/demo/projected";
import { named } from "../src/lib/person-name/mint";

const G = globalThis as any;
const ART = ["ashling", "dina", "ghalta", "giada", "gisa", "jace", "killian", "lathliss", "miku", "rootha", "sai", "zada", "zimone"];
const art = (k: string) => `https://cards.example/art/${k}.jpg`;
const P: any = projected();
const D = P.decks.played;
// Seven cards to buy, art from the fixture pool (the demo's Scryfall urls are not reachable here).
const BUY = new Set([3, 9, 14, 21, 27, 33, 40]);
const dcards = D.cards.map((x: any, i: number) => ({ ...x, imageUri: art(ART[i % ART.length]), owned: BUY.has(i) ? false : x.owned,
  price: BUY.has(i) ? { cents: [349, 1299, 89, 645, 250, 1899, 420][[...BUY].indexOf(i)], foilCents: null, etchedCents: null, asOf: new Date("2026-11-30") } : x.price }));
const buy = dcards.filter((c: any) => !c.owned && !c.typeLine?.startsWith("Basic"));
const [a, b, c, d, e] = buy; // a plain spare, b requested, c trade offered, d trade accepted, e ask + trade (trade wins)
const face = (k: string) => ({ oracleId: `o-${k}`, name: k, artCropUri: art(k) });
const pods = [named("Thursday pod")];
const colin = { publicId: "colin", displayName: named("Colin"), commander: face("ghalta"), pods };
const max = { publicId: "max", displayName: named("Max"), commander: face("rootha"), pods };
const peter = { publicId: "peter", displayName: named("Peter"), commander: face("killian"), pods };
const SP = [
  { oracleId: a.oracleId, friend: max, spare: 1 },
  { oracleId: b.oracleId, friend: colin, spare: 2 }, { oracleId: b.oracleId, friend: max, spare: 1 },
  { oracleId: c.oracleId, friend: colin, spare: 1 }, { oracleId: c.oracleId, friend: max, spare: 1 },
  { oracleId: d.oracleId, friend: colin, spare: 1 }, { oracleId: d.oracleId, friend: peter, spare: 2 },
  { oracleId: e.oracleId, friend: max, spare: 1 }, { oracleId: e.oracleId, friend: peter, spare: 1 },
];
const ask = (o: string, f: any, state: string, daysLeft: number | null) => ({ id: `r-${o}`, oracleId: o, holder: { publicId: f.publicId, displayName: f.displayName }, state, daysLeft, createdAt: "2026-11-29T12:00:00Z", answeredAt: null });
const ASKS = [ask(b.oracleId, colin, "open", 5), ask(e.oracleId, max, "open", 6)];
const TRADES = [
  { oracleId: c.oracleId, friendPublicId: "colin", tradeId: "t1", state: "open" },
  { oracleId: d.oracleId, friendPublicId: "colin", tradeId: "t2", state: "accepted" },
  { oracleId: e.oracleId, friendPublicId: "peter", tradeId: "t3", state: "open" },
];
const ids = buy.map((x: any) => x.oracleId);
const seed = (opened: any = null, facts: any = {}) => {
  G.__SP = SP; G.__SP_LOADED = ids; G.__SP_ASKS = ASKS; G.__SP_TRADES = TRADES; G.__TF = facts;
  G.__SP_OPENED = opened ? { oracleId: opened.oracleId, name: opened.name, printedName: null, layout: null, imageUri: opened.imageUri, price: opened.price } : null;
};
const CTX: any = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : () => undefined) });
const mix = recommendedMix(null, false, "nonland" as any);
const shopping = () => (
  <CardDetailContext.Provider value={CTX}>
    <DeckRowWiringProvider value={LIVE_ROW_WIRING}><div className="w-full px-[14px] pt-[16px] md:px-[34px] md:pt-[24px]">
      <Decklist mix={mix} deckId="d1" cards={dcards} unresolvedRows={[]} commanderOracleId={D.commander.oracleId} commander={{ ...D.commander, artCropUri: art("ashling") }} partner={null}
        deckOracleIds={dcards.map((x: any) => x.oracleId)} built={99} bodySize={99} filter="shopping" grouping="type" onFilterChange={() => {}} onGroupingChange={() => {}}
        newestAsOf={new Date("2026-11-30")} shoppingFigures={Object.fromEntries(buy.map((x: any) => [x.oracleId, x.price.cents]))} onLockModeChange={() => {}} />
    </div></DeckRowWiringProvider>
  </CardDetailContext.Provider>
);
const FACTS = { max: { held: false, wants: [], open: 0 }, peter: { held: true, wants: [], open: 1 }, colin: { held: true, wants: [], open: 1 } };

seed(); app("D-phone", "phone", "/decks/d1", shopping, { vh: 1180 });
seed(); app("D-desk", "desk", "/decks/d1", shopping, { vh: 1000 });
seed(c, FACTS); app("S1-phone", "phone", "/decks/d1", shopping, { vh: 844 });
seed(c, FACTS); app("S1-desk", "desk", "/decks/d1", shopping, { vh: 860 });
seed(d, { ...FACTS, colin: { held: false, wants: [], open: 1 } }); app("S2-phone", "phone", "/decks/d1", shopping, { vh: 844 });
seed(d, { ...FACTS, colin: { held: false, wants: [], open: 1 } }); app("S2-desk", "desk", "/decks/d1", shopping, { vh: 860 });

// All shopping: the same five cards across three decks.
const decks = [
  { id: "ashen", name: "Ashen Banner Parade", brew: false, copies: 4, cents: 0, pricedCopies: 4 },
  { id: "thop", name: "Thopter Works", brew: false, copies: 3, cents: 0, pricedCopies: 3 },
  { id: "fire", name: "Fire Lord’s Court", brew: true, copies: 2, cents: 0, pricedCopies: 2 },
];
const row = (deckId: string, cents: number) => ({ deckId, quantity: 1, cents, state: "priced", commander: false, held: 0, finish: null });
const lines = buy.map((x: any, i: number) => ({ oracleId: x.oracleId, name: x.name, imageUri: x.imageUri, layout: "normal", commander: false, owned: 0, heldElsewhere: 0, heldBy: [],
  rows: [row("ashen", x.price.cents), ...(i % 2 === 0 ? [row("thop", x.price.cents)] : []), ...(i === 1 ? [row("fire", x.price.cents)] : [])] }));
const cart: any = { totalDecks: 6, priced: true, newestAsOf: "2026-11-30T00:00:00Z", holders: [], decks, lines };
const all = () => (
  <CardDetailContext.Provider value={CTX}>
    <StoreProvider store={"manapool" as any}><CartView cart={cart} provenance={{ behind: false, when: "today" } as any} /></StoreProvider>
  </CardDetailContext.Provider>
);
seed(); app("A-phone", "phone", "/decks/shopping", all, { vh: 2200 });
seed(); app("A-desk", "desk", "/decks/shopping", all, { vh: 1000 });
done();
