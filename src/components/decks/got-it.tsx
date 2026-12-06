"use client";

/**
 * I got it on a deck page (collection home sub-project 4, plan PR 2): which Shopping row's confirm
 * is open, whether its write is in flight, and the one confirm itself. Mounted by the owner's deck page;
 * a row reading `null` (outside it) draws main's inert tag, main's phone stack and no key item (E1). The
 * swap tools reach their rows the same way.
 *
 * One confirm across the list (B11): opening one replaces whatever was open, and the confirm is a
 * modal, so no other row's tag can be pressed while it is up.
 */
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import type { DeckDetailCard } from "../../lib/decks/grouping";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { GotItConfirm } from "./got-it-confirm";
import { GotItContext, type GotIt, type GotItOpenOptions } from "./got-it-context";
import { GotItReceipt, type GotItUndoHost, type GotItWritten } from "./got-it-receipt";
import { DeckRefusalToast } from "./token-refusal-toast";

type Target = { card: DeckDetailCard; name: string; newestAsOf: Date | null; onClose?: (wrote: boolean) => void; onWrote?: () => void };

/** `away`: the confirm had closed before the write answered, so the receipt is the deck toast, not the modal's. */
type Receipt = { card: DeckDetailCard; name: string; written: GotItWritten; failed?: boolean; away?: boolean };

/** A refusal that came after the confirm closed (error placement W4): the deck toast, naming the card. */
type Away = { key: number; name: string; answer: "stale" | "failed" };

const NONE: ReadonlyMap<string, DeckDetailCard> = new Map();
const NO_IDS: ReadonlySet<string> = new Set();

export { useGotIt, type GotIt, type GotItOpenOptions } from "./got-it-context";

export function GotItProvider({ deckId, children }: { deckId: string; children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  // The cards whose write is in flight. A card stays here after its confirm closes, so its tag cannot be
  // pressed again before the answer (A8); the ref is the same set for `open`, which must not wait for a render.
  const [pending, setPending] = useState<ReadonlySet<string>>(NO_IDS);
  const inflight = useRef(new Set<string>());
  const [away, setAway] = useState<Away | null>(null);
  const awayKey = useRef(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  // One baseline per card, the row as first drawn, until the list is read again: a second press
  // keeps the first snapshot (it pins the row's group), and an undo releases nothing. The decklist
  // draws the slot only while the list omits the card, so it steps aside once the card is billed.
  const [held, setHeld] = useState<ReadonlyMap<string, DeckDetailCard>>(NONE);
  const [undoing, setUndoing] = useState<ReadonlySet<string>>(NO_IDS);
  // Focus goes back to the tag that opened the confirm, held explicitly: a pointer press does not
  // focus a button in every browser. After a write the row usually leaves before the confirm
  // unmounts, so a tag no longer in the document hands focus to the Shopping filter instead.
  const trigger = useRef<HTMLElement | null>(null);
  const selfFocus = useRef(false);
  // The confirm that is open. A write's answer names its own target (`done`), never this.
  const current = useRef<Target | null>(null);
  const returnFocus = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        // A caller that hears the close returns focus itself (`GotItOpenOptions`). Read from the
        // trigger's own slot: the confirm's card is cleared before the dialog unmounts.
        if (selfFocus.current) return null;
        const el = trigger.current;
        return el?.isConnected ? el : document.querySelector<HTMLElement>("[data-shopping-filter]");
      },
    }),
    [],
  );
  const setPendingFor = useCallback((id: string, on: boolean) => {
    if (on) inflight.current.add(id);
    else inflight.current.delete(id);
    setPending(new Set(inflight.current));
  }, []);
  const open = useCallback((card: DeckDetailCard, name: string, newestAsOf: Date | null, from: HTMLElement, opts?: GotItOpenOptions) => {
    // A write for this card is still out: a second confirm could add the copies twice.
    if (inflight.current.has(card.oracleId)) {
      opts?.onClose(false);
      return;
    }
    // Replacing an open confirm closes it unwritten, so a caller holding a card hears that.
    current.current?.onClose?.(false);
    trigger.current = from;
    selfFocus.current = opts !== undefined;
    current.current = { card, name, newestAsOf, onClose: opts?.onClose, onWrote: opts?.onWrote };
    setTarget(current.current);
  }, []);
  const close = useCallback((wrote = false) => {
    const closing = current.current;
    current.current = null;
    setTarget(null);
    closing?.onClose?.(wrote);
  }, []);
  // The write landed: the confirm closes, the row's slot is held, and the receipt replaces any
  // standing one (call 5: "or until the next write").
  // `t` is the target the press was made on, captured with the confirm. When it is still the open one the
  // confirm closes into its receipt; when it was closed (or replaced) the receipt is the deck toast.
  const done = useCallback((t: Target, written: GotItWritten) => {
    const stillOpen = current.current === t;
    if (stillOpen) close(true);
    else t.onWrote?.();
    const id = t.card.oracleId;
    setHeld((h) => (h.has(id) ? h : new Map(h).set(id, t.card)));
    setReceipt({ card: t.card, name: t.name, written, ...(stillOpen ? {} : { away: true }) });
  }, [close]);
  const refusedAway = useCallback((t: Target, answer: Away["answer"]) => {
    setAway({ key: ++awayKey.current, name: t.name, answer });
  }, []);
  const undoHost = useMemo(() => ({
    start: (id: string) => setUndoing((u) => (u.has(id) ? u : new Set(u).add(id))),
    end: (id: string) => setUndoing((u) => (u.has(id) ? new Set([...u].filter((x) => x !== id)) : u)),
  }), []);
  const clearHeld = useCallback(() => setHeld(NONE), []);
  const expire = useCallback(() => setReceipt(null), []);
  // An undo that fails after a newer write replaced its toast brings that receipt back in its
  // failed form (an alert pointing to History), so the failure is never silent.
  const hostFor = (r: Receipt): GotItUndoHost => ({
    ...undoHost,
    failedAway: () => setReceipt((cur) => (cur?.written.entryId === r.written.entryId ? cur : { ...r, failed: true })),
  });
  const value = useMemo<GotIt>(
    () => ({ deckId, openFor: target?.card.oracleId ?? null, pending, open, held, undoing, clearHeld }),
    [deckId, target, pending, open, held, undoing, clearHeld],
  );
  return (
    <GotItContext.Provider value={value}>
      {children}
      {target ? (
        <GotItConfirm
          // A fresh form per card: nothing chosen for one card may carry into another's.
          key={target.card.oracleId}
          deckId={deckId}
          card={target.card}
          cardName={target.name}
          newestAsOf={target.newestAsOf}
          onPendingChange={(on) => setPendingFor(target.card.oracleId, on)}
          returnFocusRef={returnFocus}
          onClose={() => close()}
          // The action invalidates the deck page before it answers, so the list re-reads with the
          // write in it: the row leaves into its held slot, or redraws in place if it stays.
          onDone={(written) => done(target, written)}
          onAway={(answer) => refusedAway(target, answer)}
        />
      ) : null}
      {away ? (
        <DeckRefusalToast
          key={away.key}
          kind="got-it-away"
          title={away.answer === "stale" ? gotItCopy.confirm.staleTitle : gotItCopy.confirm.failedTitle}
          detail={gotItCopy.away.detail(away.name, away.answer)}
          onDone={() => setAway(null)}
        />
      ) : null}
      {receipt ? (
        <GotItReceipt
          key={`${receipt.written.entryId}${receipt.failed ? ":failed" : ""}`}
          deckId={deckId}
          oracleId={receipt.card.oracleId}
          cardName={receipt.name}
          written={receipt.written}
          failed={receipt.failed}
          // 8.14: the answer stays in the modal the press was made in, under the card, until Done.
          placement={receipt.away ? "deck" : "modal"}
          art={receipt.card.imageUri}
          host={hostFor(receipt)}
          onExpire={expire}
        />
      ) : null}
    </GotItContext.Provider>
  );
}
