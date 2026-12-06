if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { named } from "@/lib/person-name/mint";
import { FriendSpareSection, SpareRequestsContext, type RequestsCtx } from "@/components/social/friend-spares";
import { HaveSheet } from "@/components/social/friend-wishlist-have";
import { SocialToast } from "@/components/social/social-toast";
import { ModalChrome } from "@/components/decks/receipt-modal";
import { ReplacingLine, Thumb } from "@/components/decks/stand-ins-sheet";
import { DeckNotesPanel } from "@/components/decks/notes/deck-notes-panel";
import { DeckRefusalToast } from "@/components/decks/token-refusal-toast";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DecklistRow } from "@/components/decks/decklist-row";
import { GotItProvider } from "@/components/decks/got-it";
import { GotItReceipt } from "@/components/decks/got-it-receipt";
import { ToastFrame } from "@/components/collection/edit-toast-frame";
import { SwapToolsProvider } from "@/lib/swaps/context";
import { DeckRowWiringProvider, INERT_ROW_WIRING } from "@/components/decks/deck-row-wiring";
import { gotItCopy } from "@/lib/copy/i-got-it";
import { spareCopy } from "@/lib/copy/social";
import { toField } from "@/lib/decks/notes-field";
import { deckNotesCopy } from "@/lib/copy/deck-notes";

const FIX: any = (window as any).FIX;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const S = FIX.state as string;
const g = (s: string) => S.startsWith(s);
const H: any = ((globalThis as any).__H = {});
if (S === "ask-refused") H.askRefused = "p";
if (S === "offer-refused") H.offerRefused = true;
const noop = () => {};

// ---------- Ask for a spare ----------
const LATH = { oracleId: "o-lath", name: "Lathliss, Dragon Queen", printedName: null, layout: "normal", quantity: 1 } as any;
const fr = (id: string, name: string, cmd: string, spare: number) => ({
  oracleId: LATH.oracleId, spare, friend: { publicId: id, displayName: named(name), commander: { artCropUri: art(cmd) } as any, pods: [named("Thursday Night Pod")] },
});
const SPARES = [fr("p", "Peter", "ghalta", 2), fr("d", "Dana", "zimone", 1), fr("m", "Mo", "gisa", 1)];
const asked = (id: string, name: string) => ({ id: "r-" + id, oracleId: LATH.oracleId, holder: { publicId: id, displayName: named(name) }, state: "open", daysLeft: 14, createdAt: "", answeredAt: null } as any);

function AskBoard() {
  const asks = S === "ask-press" ? [asked("p", "Peter")] : S === "ask-second" ? [asked("d", "Dana")] : [];
  const ctx: RequestsCtx = { asksFor: () => asks, ask: () => new Promise(() => {}) };
  return (
    <ModalChrome title={spareCopy.modalTitleSpares} closeLabel="Close" onClose={noop} width={560}>
      <div className="flex flex-col gap-[14px] px-[16px] pb-[24px] pt-[14px] md:px-[18px]">
        <section className="flex flex-col gap-[6px] rounded-[10px] bg-[color:var(--bg)] px-[13px] pb-[12px] pt-[11px] [border:1px_solid_var(--border)]">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">Shopping · short 1</span>
          <ReplacingLine imageUri={art("lathliss")}>
            <Thumb imageUri={art("lathliss")} side="head" />
            <span className="text-[14px] font-semibold text-[color:var(--fg)]">{LATH.name}</span>
          </ReplacingLine>
        </section>
        <SpareRequestsContext.Provider value={ctx}>
          <FriendSpareSection spares={SPARES as any} card={LATH} />
        </SpareRequestsContext.Provider>
      </div>
    </ModalChrome>
  );
}

// ---------- Offer a spare ----------
function OfferBoard() {
  const have = S === "offer-press"
    ? { oracleId: "o-gh", spare: 2, mark: "offered", requestId: "pending", daysLeft: 14, copies: 1 }
    : { oracleId: "o-gh", spare: 2, mark: null, requestId: null, daysLeft: null, copies: null };
  return (
    <>
      <HaveSheet line={{ oracleId: "o-gh", name: "Ghalta, Primal Hunger", imageUri: art("ghalta"), quantity: 1 }} have={have as any}
        friend={named("Peter")} friendPublicId="p" onClose={noop} onChange={noop} />
    </>
  );
}

// ---------- Notes ----------
const tag = (name: string, id: string) => ({ kind: "tag", oracleId: id, name, held: true, resolved: true, imageUri: null });
const txt = (t: string) => ({ kind: "text", text: t });
const N = (id: string, drawn: any[], created: string, done: string | null = null) => ({ id, body: drawn.map((d: any) => d.kind === "text" ? d.text : `[[${d.oracleId}|${d.name}]]`).join(""), drawn, createdAt: created, doneAt: done });
const TODAY = new Date().toISOString();
const OLD = [
  N("n2", [txt("Test "), tag("Rhythm of the Wild", "00000000-0000-4000-8000-000000000001"), txt(" over the second haste enabler")], "2026-11-29T12:00:00Z"),
  N("n3", [txt("Ask the pod if "), tag("Craterhoof Behemoth", "00000000-0000-4000-8000-000000000002"), txt(" is too much at bracket 3")], "2026-11-21T12:00:00Z"),
];
const NEW = N("n1", [txt("Try it without the second board wipe")], TODAY);
const EDIT_BEFORE = OLD[0];
const EDIT_AFTER = N("n2", [txt("Test "), tag("Rhythm of the Wild", "00000000-0000-4000-8000-000000000001"), txt(" over the second haste enabler, or Fervor")], "2026-11-29T12:00:00Z");
function NotesBoard() {
  if (S === "note-refused") { H.noteText = "Try it without the second board wipe"; H.noteError = deckNotesCopy.add.refused; }
  if (S === "edit-refused") { H.editId = "n2"; H.editText = toField(EDIT_AFTER.body).text; H.editError = deckNotesCopy.edit.refused; }
  let open: any[] = OLD;
  if (S === "note-press" || S === "note-next") open = [NEW, ...OLD];
  if (S === "edit-press") open = [EDIT_AFTER, OLD[1]];
  const done = [N("d1", [txt("Swap "), tag("Rampant Growth", "00000000-0000-4000-8000-000000000003")], "2026-11-10T12:00:00Z", "2026-11-18T12:00:00Z")];
  const notes = { open, done, readAt: 1 };
  return (
    <div className="flex flex-col">
      <DeckNotesPanel deckId="d" notes={notes as any} deckCards={[]} />
    </div>
  );
}
// ---------- I got it ----------
const ASOF = new Date("2026-12-04T00:00:00Z");
const row = (id: string, name: string, cents: number, img: string) => ({ oracleId: id, name, owned: false, quantity: 1, typeLine: "Creature", cardTypeGroup: "creature", role: "other", cmc: 3, auto: false, imageUri: art(img), price: { cents, foilCents: null, etchedCents: null, asOf: ASOF } } as any);
const SHOP = [{ ...row("o-gh", "Ghalta, Primal Hunger", 289, "ghalta"), quantity: S === "gi-stale" ? 2 : 1 }, row("o-lath", "Lathliss, Dragon Queen", 412, "lathliss"), row("o-zi", "Zimone, Mystery Unraveler", 125, "zimone"), row("o-gi", "Gisa, the Hellraiser", 74, "gisa")];
(globalThis as any).__ACT = {
  loadPrintingChoices: async () => [{ scryfallId: "rix130", setCode: "rix", setName: "Rivals of Ixalan", collectorNumber: "130", releasedAt: "2018-01-19", imageUri: art("ghalta"), flavorName: null, finishes: ["nonfoil", "foil"], owned: {} }],
  offerSpareAction: () => new Promise(() => {}),
  addNote: () => new Promise(() => {}),
  editNote: () => new Promise(() => {}),
  markBought: async () => S === "gi-refused" ? { refused: "x" } : S === "gi-stale" ? { stale: [{ oracleId: "o-gh", setCode: "rix", collectorNumber: "130", finish: "nonfoil", quantity: 1 }] } : new Promise(() => {}),
};
function GotItBoard() {
  const heldGh = S === "gi-press" || S === "gi-second";
  const ref = React.useRef<HTMLDivElement>(null);
  const written = { entryId: "pending", facts: null, quantity: 1, setCode: "rix", collectorNumber: "130", finish: "nonfoil" } as any;
  const host = { start: noop, end: noop, failedAway: noop } as any;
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
          {S === "gi-press" || S === "gi-second" ? <GotItReceipt deckId="d1" oracleId="o-gh" cardName="Ghalta, Primal Hunger" written={written} host={host} onExpire={noop} placement="modal" art={art("ghalta")} /> : null}
          {S === "gi-claimed" ? <GotItReceipt deckId="d1" oracleId="o-gh" cardName="Ghalta, Primal Hunger" written={{ ...written, entryId: "e1", facts: { tookCopy: [{ deckId: "d2", deckName: "Dinosaur Stampede", copies: 1 }], stillNeeds: 1 } }} host={host} onExpire={noop} placement="modal" art={art("ghalta")} /> : null}
        </DeckRowWiringProvider></GotItProvider>
      </SwapToolsProvider>
    </CardDetailProvider>
  );
}
const NOTE_ADD_REFUSED = "We couldn’t add that note.";

function App() {
  if (g("ask")) return <AskBoard />;
  if (g("offer")) return <OfferBoard />;
  if (g("note") || g("edit")) return <NotesBoard />;
  if (g("gi")) return <GotItBoard />;
  return <div>unknown {S}</div>;
}
createRoot(document.getElementById("root")!).render(<CardDetailProvider fetchCard={(async () => null) as any}><App /></CardDetailProvider>);
