"use client";
// The Maybeboard's cards, read on the server and handed to the box several layers down (the way `DeckTokensProvider`
// hands the tokens), plus the box's two presses and their one receipt. A page that is not the reader's deck passes
// nothing, and the box draws nothing. The server actions revalidate the deck, so the cards arrive again as props: no
// copy of the list is kept here, only the row whose press is in flight and the receipt the move left.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { maybeCopy } from "../../lib/copy/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { captureClientError } from "../../lib/sentry/capture-client";
import { parkCard, promoteMaybeCard, sendCardOut, undoMaybeMove, unparkCard, type MaybeActionResult } from "../../app/decks/maybe-actions";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { SteadyLabel } from "../ui/steady-label";
import { DeckRefusalToast } from "./token-refusal-toast";

type Move = Extract<MaybeActionResult, { ok: true }>;
type Receipt = { key: number; title: string; detail: string; name: string; undo: NonNullable<Move["undo"]> };

type Value = {
  deckId: string;
  cards: readonly MaybeCard[];
  /** The oracle id whose press is in flight. */
  pressing: string | null;
  /** Add to deck: the card moves into the 99. */
  add: (card: { oracleId: string; name: string }) => void;
  /** The row's ✕: the card leaves the box. */
  remove: (card: { oracleId: string; name: string }) => void;
  /** Send a card that is not in the deck to the box (the quick-add row's cell), with the deck receipt. */
  park: (card: { oracleId: string; name: string }, source: "search") => void;
  /** A Suggested changes line's press: an addition goes to the box, never the deck; a cut leaves the 99 for it. One receipt. */
  send: (card: { oracleId: string; name: string }, side: "add" | "cut") => void;
  /** Whether the box already holds this card. */
  holds: (oracleId: string) => boolean;
} | null;

const Ctx = createContext<Value>(null);

export function useDeckMaybe(): Value {
  return useContext(Ctx);
}

const c = maybeCopy;

/** A failed or absent box read (`cards` null) draws the page bare: no box, and `MaybeBox` finds no context. */
export function DeckMaybeProvider({ deckId, cards, children }: { deckId: string; cards: readonly MaybeCard[] | null; children: React.ReactNode }) {
  if (!cards) return <>{children}</>;
  return <MaybeScope deckId={deckId} cards={cards}>{children}</MaybeScope>;
}

function MaybeScope({ deckId, cards, children }: { deckId: string; cards: readonly MaybeCard[]; children: React.ReactNode }) {
  const [pressing, setPressing] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [refusal, setRefusal] = useState<{ key: number; message: string } | null>(null);
  // A press is one at a time per deck: the ref answers before the state has rendered.
  const busy = useRef(false);

  const run = useCallback(async (card: { oracleId: string; name: string }, move: () => Promise<MaybeActionResult>, words: { title: string; detail: string }) => {
    if (busy.current) return;
    busy.current = true;
    setPressing(card.oracleId);
    setRefusal(null);
    try {
      const r = await move();
      if (!r.ok) setRefusal({ key: Date.now(), message: r.message });
      else if (r.changed && r.undo) setReceipt({ key: Date.now(), name: card.name, undo: r.undo, ...words });
    } catch (e) {
      captureClientError("maybe.move", e);
      setRefusal({ key: Date.now(), message: c.error.fallback });
    } finally {
      busy.current = false;
      setPressing(null);
    }
  }, []);

  const add = useCallback(
    (card: { oracleId: string; name: string }) => void run(card, () => promoteMaybeCard(deckId, card.oracleId), { title: c.toast.added(card.name), detail: c.toast.addedDetail }),
    [run, deckId],
  );
  const remove = useCallback(
    (card: { oracleId: string; name: string }) => void run(card, () => unparkCard(deckId, card.oracleId), { title: c.toast.removed(card.name), detail: c.toast.removedDetail }),
    [run, deckId],
  );
  const park = useCallback(
    (card: { oracleId: string; name: string }, source: "search") =>
      void run(card, () => parkCard(deckId, card.oracleId, source), { title: c.toast.parked(card.name), detail: c.toast.parkedDetail }),
    [run, deckId],
  );
  const send = useCallback(
    (card: { oracleId: string; name: string }, side: "add" | "cut") =>
      void (side === "add"
        ? run(card, () => parkCard(deckId, card.oracleId, "suggested"), { title: c.toast.parked(card.name), detail: c.toast.parkedDetail })
        : run(card, () => sendCardOut(deckId, card.oracleId, "suggested"), { title: c.toast.movedOut(card.name), detail: c.toast.movedOutDetail })),
    [run, deckId],
  );
  const held = useMemo(() => new Set(cards.map((x) => x.oracleId)), [cards]);
  const holds = useCallback((oracleId: string) => held.has(oracleId), [held]);
  const value = useMemo(() => ({ deckId, cards, pressing, add, remove, park, send, holds }), [deckId, cards, pressing, add, remove, park, send, holds]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {receipt ? <MaybeReceipt key={receipt.key} deckId={deckId} receipt={receipt} onDone={() => setReceipt(null)} onRefused={(message) => { setReceipt(null); setRefusal({ key: Date.now(), message }); }} /> : null}
      {refusal ? <DeckRefusalToast key={refusal.key} kind="maybe-refused" title={refusal.message} onDone={() => setRefusal(null)} /> : null}
    </Ctx.Provider>
  );
}

type Phase = "shown" | "undoing" | "undone";

/** The deck receipt for a move: title, one line, Undo reversing the whole move. */
function MaybeReceipt({ deckId, receipt, onDone, onRefused }: { deckId: string; receipt: Receipt; onDone: () => void; onRefused: (message: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("shown");
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus && phase !== "undoing", onDone);

  async function undo() {
    if (phase !== "shown") return;
    setPhase("undoing");
    try {
      const r = await undoMaybeMove(deckId, receipt.undo);
      if (r.ok) setPhase("undone");
      else onRefused(r.message);
    } catch (e) {
      captureClientError("maybe.undo", e);
      // The answer was lost: say it did not go through rather than claim the move is reversed.
      onRefused(c.error.fallback);
    }
  }

  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="status"
      placement="deck"
      kind="receipt"
      title={phase === "undone" ? c.toast.undone(receipt.name) : receipt.title}
      detail={phase === "undone" ? undefined : receipt.detail}
      onHold={(kind, on) => (kind === "hover" ? setHover : setFocus)(on)}
      actions={phase === "undone" ? undefined : (
        <button
          type="button"
          disabled={phase === "undoing"}
          onClick={undo}
          className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2"
        >
          <SteadyLabel hold={[c.toast.undo, c.toast.undoing]}>{phase === "undoing" ? c.toast.undoing : c.toast.undo}</SteadyLabel>
        </button>
      )}
    />
  );
}
