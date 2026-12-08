if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DecklistRow } from "@/components/decks/decklist-row";
import { GotItProvider } from "@/components/decks/got-it";
import { GotItDoorRegistration } from "@/components/decks/got-it-door";
import { SwapToolsProvider } from "@/lib/swaps/context";
import { DeckRowWiringProvider, INERT_ROW_WIRING } from "@/components/decks/deck-row-wiring";
import { CartFactsRow } from "@/components/decks/cart/cart-line";
import { CartColumns } from "@/components/decks/cart/cart-columns";
import { PrimaryButton, GhostButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { BusyEdge } from "@/components/ui/pending-mark";
import { RECEIPT_LINK_CLASS } from "@/components/cards/card-modal-shared";

const FIX: any = (window as any).FIX;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const S = FIX.state as string;
const noop = () => {};
const ASOF = new Date("2026-12-04T00:00:00Z");
const price = (cents: number) => ({ cents, foilCents: null, etchedCents: null, asOf: ASOF });
const row = (id: string, name: string, cents: number, img: string) => ({ oracleId: id, name, owned: false, quantity: 1, typeLine: "Creature", cardTypeGroup: "creature", role: "other", cmc: 3, auto: false, imageUri: art(img), price: price(cents) } as any);
const SHOP = [row("o-gh", "Ghalta, Primal Hunger", 289, "ghalta"), row("o-lath", "Lathliss, Dragon Queen", 412, "lathliss"), row("o-zi", "Zimone, Mystery Unraveler", 125, "zimone"), row("o-gi", "Gisa, the Hellraiser", 74, "gisa")];

const SIB = SHOP.map((c: any) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri, colorIdentity: ["G"] }));
let answer: (v: any) => void = noop;
let undoAnswer: (v: any) => void = noop;
let owned = 0;
const W = { entryId: "e1", setCode: "rix", collectorNumber: "130", finish: "nonfoil", quantity: 1 };
(globalThis as any).__ACT = {
  loadPrintingChoices: async () => [{ scryfallId: "rix130", setCode: "rix", setName: "Rivals of Ixalan", collectorNumber: "130", releasedAt: "2018-01-19", imageUri: art("ghalta"), flavorName: null, finishes: ["nonfoil"], idFor: {}, owned: {} }],
  // The copy went to an older deck, so Ghalta's row stays on this list and its tag is still drawn.
  markBought: () => new Promise((r) => { answer = r; }),
  previewRevert: () => new Promise((r) => { undoAnswer = r; }),
  revertCollectionEntry: async () => (FIX.undo === "fail" ? { nope: true } : { reverted: true }),
};
(globalThis as any).__answer = (kind: string) => {
  if (kind === "ok") { owned = 1; answer({ applied: { id: "e1", receipt: { tookCopy: [], stillNeeds: 1 } } }); }
  else answer({ refused: "x" });
};
(globalThis as any).__undo = () => undoAnswer({ rows: [], decks: [], expected: {} });

const detail = (id: string) => {
  const c = SHOP.find((x) => x.oracleId === id)!;
  return { ...c, typeLine: "Creature — Elder Dinosaur", manaCost: "{10}{G}{G}", cmc: 12, oracleText: "This spell costs {X} less to cast, where X is the total power of creatures you control.\nTrample", keywords: ["Trample"], rarity: "rare", colorIdentity: ["G"], quantity: owned, flavorName: null, printings: [], setCodes: ["rix"], preferredPrinting: null, availability: null, unownedAvailability: null, prices: null } as any;
};

function DeckBoard() {
  return (
    <GotItProvider deckId="d1"><CardDetailProvider fetchCard={(async (id: string) => detail(id)) as any} deckId="d1">
      <SwapToolsProvider deckId="d1" deckName="Ghalta Stompy" storedLimitCents={null}>
        <DeckRowWiringProvider value={INERT_ROW_WIRING}>
          <GotItDoorRegistration shoppingCards={SHOP} newestAsOf={ASOF} />
          <div className="mx-auto flex w-full max-w-[760px] flex-col px-[12px] pt-[18px] md:px-[24px]">
            <span className="px-[4px] pb-[8px] font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">Shopping · 4 to buy</span>
            <div className="flex flex-col">
              {SHOP.map((c) => <DecklistRow key={c.oracleId} deckId="d1" siblings={SIB} card={c} shoppingFigure={24} inShopping newestAsOf={ASOF} />)}
            </div>
          </div>
        </DeckRowWiringProvider>
      </SwapToolsProvider>
    </CardDetailProvider></GotItProvider>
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
              press={{ onPress: noop, state: i === 0 ? "disabled" : "rest", cardName: l.name }} />
          ))}
        </ul>
      </div>
    </CardDetailProvider>
  );
}

// The specimen: each control class at rest, waiting (aria-busy + aria-disabled) and unavailable (native disabled).
function Specimen() {
  const H = "font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
  const old = FIX.tree === "base";
  // Shipped callers dim an unavailable primary or ghost themselves (disabled:opacity-50, e.g. ui/credit-button, top-off-frame).
  const SZ = "inline-flex h-[40px] items-center rounded-[8px] px-[16px] text-[13px]" + (old ? " disabled:opacity-50" : "");
  const cols = ["At rest", "Waiting", "Unavailable"];
  const rows: [string, (k: number) => React.ReactNode][] = [
    ["Primary", (k) => <PrimaryButton className={SZ} disabled={k === 2} aria-busy={k === 1 || undefined} aria-disabled={k === 1 || undefined}>Save</PrimaryButton>],
    ["Ghost", (k) => <GhostButton className={SZ} disabled={k === 2} aria-busy={k === 1 || undefined} aria-disabled={k === 1 || undefined}>Ask</GhostButton>],
    ["Text press", (k) => <button type="button" disabled={k === 2} aria-busy={k === 1 || undefined} aria-disabled={k === 1 || undefined} className={`relative ${RECEIPT_LINK_CLASS} !my-0 disabled:cursor-default ${!old ? "disabled:text-[color:var(--fg-muted)] disabled:no-underline" : "disabled:opacity-45"}`}>Bought this card?{k === 1 ? <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-[24px] -translate-y-1/2"><BusyEdge busy /></span> : null}</button>],
    ["Checkbox", (k) => k === 1 ? <span className="font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-muted)]">Instant: the tick is<br />lit at the press</span> : <label className="flex items-center gap-[8px] text-[13px] text-[color:var(--fg)]"><Checkbox checked onChange={noop} disabled={k === 2} />Hidden from friends</label>],
  ];
  return (
    <div className="grid w-fit grid-cols-[110px_repeat(3,170px)] items-center gap-x-[18px] gap-y-[22px] p-[24px]">
      <span />{cols.map((c) => <span key={c} className={H}>{c}</span>)}
      {rows.map(([name, draw]) => (
        <React.Fragment key={name}>
          <span className={H}>{name}</span>
          {[0, 1, 2].map((k) => <div key={k}>{draw(k)}</div>)}
        </React.Fragment>
      ))}
    </div>
  );
}

function App() {
  if (S === "cart") return <CartBoard />;
  if (S === "spec") return <Specimen />;
  return <DeckBoard />;
}
createRoot(document.getElementById("root")!).render(<App />);
