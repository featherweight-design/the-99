if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DecklistRow } from "@/components/decks/decklist-row";
import { GotItProvider } from "@/components/decks/got-it";
import { SwapToolsProvider } from "@/lib/swaps/context";
import { DeckRowWiringProvider, INERT_ROW_WIRING } from "@/components/decks/deck-row-wiring";
import { CartFactsRow } from "@/components/decks/cart/cart-line";
import { CartColumns } from "@/components/decks/cart/cart-columns";

const FIX: any = (window as any).FIX;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const S = FIX.state as string;
const noop = () => {};
const ASOF = new Date("2026-12-04T00:00:00Z");
const price = (cents: number) => ({ cents, foilCents: null, etchedCents: null, asOf: ASOF });
const row = (id: string, name: string, cents: number, img: string) => ({ oracleId: id, name, owned: false, quantity: 1, typeLine: "Creature", cardTypeGroup: "creature", role: "other", cmc: 3, auto: false, imageUri: art(img), price: price(cents) } as any);
const SHOP = [row("o-gh", "Ghalta, Primal Hunger", 289, "ghalta"), row("o-lath", "Lathliss, Dragon Queen", 412, "lathliss"), row("o-zi", "Zimone, Mystery Unraveler", 125, "zimone"), row("o-gi", "Gisa, the Hellraiser", 74, "gisa")];

let answer: (v: any) => void = noop;
let setHeldGh: (b: boolean) => void = noop;
(globalThis as any).__ACT = {
  loadPrintingChoices: async () => [{ scryfallId: "rix130", setCode: "rix", setName: "Rivals of Ixalan", collectorNumber: "130", releasedAt: "2018-01-19", imageUri: art("ghalta"), flavorName: null, finishes: ["nonfoil"], idFor: {}, owned: {} }],
  markBought: () => new Promise((r) => { answer = r; }),
};
(globalThis as any).__answer = (kind: string) => {
  if (kind === "ok") { answer({ applied: { id: "e1", receipt: { tookCopy: [], stillNeeds: 0 } } }); setTimeout(() => setHeldGh(true), 30); }
  else answer({ refused: "x" });
};

function DeckBoard() {
  const [heldGh, setH] = React.useState(false);
  setHeldGh = setH;
  return (
    <CardDetailProvider fetchCard={(async () => null) as any}>
      <SwapToolsProvider deckId="d1" deckName="Ghalta Stompy" storedLimitCents={null}>
        <GotItProvider deckId="d1"><DeckRowWiringProvider value={INERT_ROW_WIRING}>
          <div className="mx-auto flex w-full max-w-[760px] flex-col px-[12px] pt-[18px] md:px-[24px]">
            <span className="px-[4px] pb-[8px] font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">Shopping · {heldGh ? 3 : 4} to buy</span>
            <div className="flex flex-col">
              {SHOP.map((c) => <DecklistRow key={c.oracleId} deckId="d1" card={c} shoppingFigure={24} inShopping held={heldGh && c.oracleId === "o-gh"} newestAsOf={ASOF} />)}
            </div>
          </div>
        </DeckRowWiringProvider></GotItProvider>
      </SwapToolsProvider>
    </CardDetailProvider>
  );
}

const line = (id: string, name: string, copies: number, cents: number, img: string, decks: string[]) => ({
  oracleId: id, name, layout: "normal", imageUri: art(img), commander: false, copies, owned: 0, heldElsewhere: 0, heldBy: [], rows: [],
  selectedRows: decks.map((d, i) => ({ deckId: "d" + i, quantity: 1, held: 0, commander: false, cents, finish: "nonfoil", printing: null })),
  cents: cents * copies, pricedCopies: copies,
} as any);
const LINES = [
  { l: line("o-gh", "Ghalta, Primal Hunger", 2, 289, "ghalta", ["Ghalta Stompy", "Dinosaur Stampede"]), c: 578 },
  { l: line("o-lath", "Lathliss, Dragon Queen", 1, 412, "lathliss", ["Ghalta Stompy"]), c: 412 },
  { l: line("o-zi", "Zimone, Mystery Unraveler", 1, 125, "zimone", ["Zimone Combo"]), c: 125 },
];
function CartBoard() {
  const st = S === "cart-wait" ? "pending" : "rest";
  return (
    <CardDetailProvider fetchCard={(async () => null) as any}>
      <div className="mx-auto flex w-full max-w-[1080px] flex-col px-[16px] pt-[18px] xl:px-[24px]">
        <span className="px-[4px] pb-[10px] font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">Cart · by card</span>
        <CartColumns />
        <ul className="flex flex-col">
          {LINES.map(({ l, c }, i) => (
            <CartFactsRow key={l.oracleId} line={l} fact={price(c) as any}
              need={{ label: "need", count: l.copies, items: l.selectedRows.map((r: any, k: number) => ({ name: ["Ghalta Stompy", "Dinosaur Stampede", "Zimone Combo"][i === 2 ? 2 : k], count: 1 })), head: "For decks" }}
              spares={[]} own={null} newestAsOf={ASOF}
              {...({ refused: i === 0 && S === "cart-refused" ? "failed" : null } as any)}
              press={{ onPress: noop, state: i === 0 ? (st as any) : "rest", cardName: l.name }} />
          ))}
        </ul>
      </div>
    </CardDetailProvider>
  );
}

function App() {
  if (S.startsWith("cart")) return <CartBoard />;
  return <DeckBoard />;
}
createRoot(document.getElementById("root")!).render(<App />);
