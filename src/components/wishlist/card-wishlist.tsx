"use client";
// Card details' Wishlist section (Social R2 PR 5; boards R3 D1, D2, DP1, DP2). Its own box in the details column, at the
// same place whatever opened the card (search, Collection, Discover, Commanders, a deck, Shopping), drawn like the
// receipt boxes beside it and never folded into the deck-scoped `In this deck` box.
//
// Not on the list, the box says `Wishlist` and offers `Add to wishlist`; the press turns the button into the line IN
// PLACE: `In your wishlist`, the want stepper (it starts at one more than the collection holds), the have count and
// `Remove`. Focus follows the press to the stepper, so a keyboard reader is not dropped. A collected card leaves the
// list (R3 G5), so there is no collected state here: a want the collection reaches simply stops being a line.
//
// The caller (the modal) hands the card's want as it read it; every write goes through the PR 3 actions, which decide
// the reader's switch again. A press shows its anticipated success at once and the write runs behind it, one at a time and
// in press order; only the last answer draws, and a refusal rolls back to what the server last said, with the toast.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useEffect, useRef, useState } from "react";
import { storeCopy } from "../../lib/copy/store";
import { STORE_INFO, type StoreInfo } from "../../lib/stores/info";
import { addToWishlistAction, removeFromWishlistAction, setWishlistPrintingAction, setWishlistWantAction, type WantOutcome } from "../../app/collection/wishlist/actions";
import { wishlistCopy, wishlistPrintingCopy } from "../../lib/copy/wishlist";
import type { WishlistPrintingView } from "../../lib/wishlist/printing-line";
import { wishlistPrintingLabel } from "../../lib/wishlist/printing-label";
import { ArtLayer } from "../ui/art-layer";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { RECEIPT_LINK_CLASS } from "../cards/card-modal-shared";
import { WantStepper } from "./want-stepper";
import { momentsCopy } from "../../lib/copy/moments";
import { useMomentAnchor } from "../moments/moments-provider";
import { useMergedRef } from "../ui/use-merged-ref";
import { captureEngagement } from "../../lib/analytics/posthog";

const copy = wishlistCopy.details;

function Bookmark({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

export function CardWishlist({
  oracleId,
  want: initial,
  owned,
  onWrite,
  printingView = null,
  onWantedChange,
  store = STORE_INFO.manapool,
}: {
  oracleId: string;
  /** How many copies the reader wants in all, or null when the card is not on the list. */
  want: number | null;
  /** What the collection holds, for `have N` until a write answers with its own count. */
  owned: number;
  /** A write landed: the modal's cached copy of this card is stale. */
  onWrite: () => void;
  /** The Printing line's read of the card (`wishlistPrintingView`); null draws no line. */
  printingView?: WishlistPrintingView | null;
  /** The line's wanted printing moved (a press, `chosen`, or the line going): the modal's strip mark and link-out follow it, and a press is announced. */
  onWantedChange?: (printingId: string | null, chosen?: boolean) => void;
  /** The store the card's prices are from (store preference), named by the sold-out note. */
  store?: StoreInfo;
}) {
  const [want, setWant] = useState(initial);
  const [have, setHave] = useState(owned);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  // Only a press of Add that still owns focus when its answer lands moves focus (to the stepper it turns into); the
  // section as it opens never takes it, and a reader who has tabbed away is left where they are.
  const [arrived, setArrived] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  // M9 (discovery R1): `Add to wishlist` is the Wishlist's moment on a card the reader does not own.
  const wishMoment = useMomentAnchor("wishlist", { eligible: want === null && have === 0, copy: momentsCopy.wishlist });
  const addButtonRef = useMergedRef(addRef, wishMoment.ref);
  const toasts = useRef(0);
  const fail = (text: string) => setToast({ id: ++toasts.current, text });

  // Whether a write is out: a refreshed snapshot waits for it (below). It draws nothing: a press has already shown its state.
  const [busy, setBusy] = useState(false);
  // What the server last said about this card: where a refused write falls back to.
  const confirmed = useRef({ want: initial, have: owned, printing: printingView?.wanted?.id ?? null });
  // The provider paints a cached card and then refreshes it under the same key, so the props can move after mount. A
  // refreshed snapshot is adopted while no write is out; one that lands during a write is held, and applied when the
  // write ends without an answer to draw (a refusal or an exception). A write that succeeds answers for itself.
  const [snap, setSnap] = useState({ want: initial, owned });
  const [held, setHeld] = useState<{ want: number | null; owned: number } | null>(null);
  if (snap.want !== initial || snap.owned !== owned) {
    setSnap({ want: initial, owned });
    if (busy) {
      setHeld({ want: initial, owned });
    } else {
      setWant(initial);
      setHave(owned);
    }
  }
  if (!busy && held) {
    setHeld(null);
    setWant(held.want);
    setHave(held.owned);
  }

  // A snapshot the server just drew (adopted, or held and applied) is what a refused write falls back to.
  // Each snapshot is applied once, so a write that answered after it (and so knows better) is not undone when busy ends.
  // One that landed during a write that then answered is older than the answer: it is dropped, not applied over it (a held
  // snapshot is applied to the drawn line only when the writes end without an answer; the confirmed line follows the same rule).
  const appliedSnap = useRef<typeof snap | null>(null);
  const answered = useRef(false);
  useEffect(() => {
    if (busy) return;
    const skip = answered.current;
    answered.current = false;
    if (appliedSnap.current === snap) return;
    appliedSnap.current = snap;
    if (!skip) confirmed.current = { ...confirmed.current, want: snap.want, have: snap.owned };
  }, [snap, busy]);

  // When the line goes (Remove, or a write answering that the collection now holds the want) while the stepper held focus, the
  // button that replaces it takes focus; focus anywhere else stays where it is.
  const listed = useRef(initial !== null);
  useEffect(() => {
    const was = listed.current;
    listed.current = want !== null;
    if (was && want === null && document.activeElement === document.body) addRef.current?.focus();
  }, [want]);

  // Every press shows its anticipated success at once and the write runs behind it. Writes run one after another (a press
  // made while one is out shows its own state and waits its turn), and only the LAST answer draws: an earlier one settles the
  // confirmed line, so a refusal rolls back to what the server last said, never to a state no write saved.
  const chain = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef(0);
  const printingPress = useRef(0);
  function write(
    shown: { want?: number | null; printing?: string | null },
    run: () => Promise<WantOutcome>,
    failure: string,
    after?: () => void,
  ) {
    if (shown.want !== undefined) setWant(shown.want);
    const press = shown.printing !== undefined ? ++printingPress.current : 0;
    if (shown.printing !== undefined) onWantedChange?.(shown.printing, true);
    queued.current += 1;
    setBusy(true);
    const settle = async () => {
      let out: WantOutcome | null = null;
      try {
        out = await run();
      } catch (e) {
        captureClientError("wishlist.card-write", e);
      }
      queued.current -= 1;
      const last = queued.current === 0;
      if (last) setBusy(false);
      if (out?.ok) {
        // `held`: the collection already holds what was wanted, so no line stands.
        const line = out.status === "wanted" ? out.want : null;
        if (line === null) setArrived(false);
        // A line that stands keeps its printing unless this write chose one; a line that is gone names none.
        confirmed.current = { want: line, have: out.have, printing: line === null ? null : shown.printing !== undefined ? shown.printing : confirmed.current.printing };
        if (last) {
          answered.current = true;
          setHeld(null);
          setHave(out.have);
          setWant(line);
          if (line === null) onWantedChange?.(null);
          else after?.();
        }
        onWrite();
        return;
      }
      fail(failure);
      // The stepper that took focus at the press is gone, so a later one is not claimed by it.
      setArrived(false);
      // A refused printing goes back unless a later press has since drawn its own.
      if (shown.printing !== undefined && press === printingPress.current) onWantedChange?.(confirmed.current.printing);
      if (last) {
        setWant(confirmed.current.want);
        setHave(confirmed.current.have);
      }
    };
    // The first press starts its write in the press itself; one made while another is out waits its turn.
    chain.current = queued.current === 1 ? settle() : chain.current.then(settle);
  }

  // The stepper is drawn at the press, so a press that holds focus hands it over there and then; one made without focus never takes it.
  const add = () => {
    setArrived(document.activeElement === addRef.current);
    write({ want: have + 1 }, async () => {
      const out = await addToWishlistAction(oracleId);
      if (out.ok && out.status === "wanted") captureEngagement("wishlist_added", {});
      return out;
    }, copy.failedAdd);
  };
  const step = (next: number) => write({ want: next }, () => setWishlistWantAction(oracleId, next), copy.failedSet);
  // A removal answers with no count: it reads as the collection holding what was wanted, so no line stands, and
  // `have` is what the line already showed.
  const remove = () =>
    write({ want: null, printing: null }, async () => {
      const out = await removeFromWishlistAction(oracleId);
      return out.ok ? { ok: true as const, status: "held" as const, want: 0, have } : out;
    }, copy.failedSet);

  // Wanting a printing (or going back to any) is the same write the Want press makes: it never touches the collection's pick.
  const choose = (id: string | null) =>
    write({ printing: id }, () => setWishlistPrintingAction(oracleId, id), wishlistPrintingCopy.failed);

  return (
    <section
      data-testid="card-wishlist"
      aria-label={want === null ? copy.section0 : copy.section}
      className="rounded-[10px] mt-[16px] md:mt-[22px] p-[14px_16px] md:p-[18px_20px]"
      style={{ background: "var(--bg)", border: "1px solid var(--border)" }}
    >
      <div className="flex items-center justify-between gap-[12px]">
        <div className="flex items-center gap-[6px] font-mono text-[10px] tracking-[0.1em] uppercase" style={{ color: "var(--fg-faint)" }}>
          {want === null ? null : <span style={{ color: "var(--accent-text)" }}><Bookmark filled /></span>}
          {want === null ? copy.section0 : copy.section}
        </div>
        {want === null ? null : (
          <button type="button" onClick={() => void remove()} className={RECEIPT_LINK_CLASS}>
            {copy.remove}
          </button>
        )}
      </div>
      {want === null ? (
        <button
          ref={addButtonRef}
          aria-describedby={wishMoment["aria-describedby"]}
          type="button"
          onClick={() => void add()}
          className={"mt-[10px] flex h-[44px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent text-[13.5px] font-medium text-[color:var(--fg)] md:h-[34px] md:w-auto md:px-[14px] md:pointer-coarse:h-[44px]"}
        >
          <Bookmark filled={false} />
          {copy.add}
        </button>
      ) : (
        <div className="mt-[8px] flex items-center gap-[10px] text-[13px]" style={{ color: "var(--fg-body)" }}>
          <span>{copy.want}</span>
          <span className="inline-flex">
            <WantStepper
              value={want}
              // The want is copies in ALL, so one more than the collection holds is the least a line can want: a
              // step never removes the line, and Remove stays the one way off the list.
              min={have + 1}
              onChange={(next) => void step(next)}
              fewerLabel={copy.fewer}
              moreLabel={copy.more}
              countLabel={copy.want}
              focusOnMount={arrived}
            />
          </span>
          <span className="font-mono" style={{ color: "var(--fg-muted)" }}>{copy.have(have)}</span>
        </div>
      )}
      {want !== null && printingView && printingView.count >= 2 ? (
        <PrintingLine view={printingView} onChoose={(id) => void choose(id)} store={store} />
      ) : null}
      <SocialToast toast={toast} onDone={() => setToast(null)} />
    </section>
  );
}

/**
 * The Printing line (wishlist printing D1 to D4): which printing the line wants, and the press to change it. Drawn only
 * for a card with two or more printings. The wanted printing is the line's `SLD 2125 · $24.50` with its thumb; the
 * press offers the printing on screen when it is another one, and `Any printing` goes back.
 */
function PrintingLine({ view, onChoose, store }: {
  view: WishlistPrintingView;
  store: StoreInfo;
  onChoose: (printingId: string | null) => void;
}) {
  const copy = wishlistPrintingCopy;
  const { wanted, preview } = view;
  const wantPress = preview ? (
    <button
      type="button"
      aria-label={copy.box.wantAria(preview.setCode.toUpperCase(), preview.collectorNumber, preview.setName, view.cardName)}
      onClick={() => onChoose(preview.id)}
      className={"flex h-[32px] cursor-pointer items-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[12px] text-[12.5px] font-medium text-[color:var(--fg)] pointer-coarse:h-[44px]"}
    >
      {copy.box.want(preview.setCode.toUpperCase(), preview.collectorNumber)}
    </button>
  ) : null;
  const anyLink = (
    <button type="button" onClick={() => onChoose(null)} className={RECEIPT_LINK_CLASS}>
      {copy.box.any}
    </button>
  );
  return (
    <div
      data-testid="wishlist-printing-line"
      className="mt-[12px] flex flex-wrap items-center gap-x-[10px] gap-y-[8px] border-0 border-t border-solid pt-[12px] text-[13px]"
      style={{ borderColor: "var(--border)", color: "var(--fg-body)" }}
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--fg-faint)" }}>{copy.box.label}</span>
      {wanted ? (
        <>
          <span
            aria-hidden
            className="relative block h-[34px] w-[24px] flex-none overflow-hidden rounded-[3px]"
            style={{ background: "var(--surface-sunken)", opacity: wanted.soldOut ? 0.5 : 1 }}
          >
            {wanted.imageUri ? <ArtLayer src={wanted.imageUri} /> : null}
          </span>
          <span className="font-mono" style={{ color: "var(--fg)" }}>
            {wishlistPrintingLabel(wanted)}
            {wanted.soldOut ? ` · ${copy.box.soldOut}` : wanted.price ? ` · ${wanted.price}` : ""}
          </span>
          {wantPress ?? anyLink}
          {wanted.soldOut && view.anyPrice ? (
            <span className="basis-full text-[12.5px]" style={{ color: "var(--fg-muted)" }}>{storeCopy.soldOutNote(store, view.anyPrice)}</span>
          ) : null}
        </>
      ) : (
        <>
          <span>
            {copy.box.any}
            {preview ? null : <span style={{ color: "var(--fg-muted)" }}>{` · ${copy.box.cheapest}`}</span>}
          </span>
          {wantPress}
        </>
      )}
    </div>
  );
}
