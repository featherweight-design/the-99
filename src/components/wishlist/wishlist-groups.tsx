"use client";
// Cart on your wishlist (handoff `design_handoff_the99_cart_wishlist`): the tab's one-time offer (W1, call 2) and, while
// the sync is on, the tab split by source into deck boxes (W2, call 3).

import { useState, type ReactNode } from "react";
import { wishlistCopy } from "../../lib/copy/wishlist";
import { Bookmark } from "../card-search/search-row";
import { ArrivalDismiss } from "../decks/arrival-strip";
import { GhostButton } from "../ui/button";
import { Chevron } from "../ui/chevron";
import { BAND_GROUND, BAND_HEIGHT, BAND_RULE, BandTitle } from "../decks/deck-box";
import { captureClientError } from "../../lib/sentry/capture-client";
import { acceptWishlistOfferAction, dismissWishlistOfferAction } from "../../app/collection/wishlist/actions";

const copy = wishlistCopy.page;

/** The one localStorage list of folded boxes on this browser: `hand`, `precons` (the price alerts) or a deck's id (keys addendum W). */
export const WISHLIST_FOLD_KEY = "the99.wishlist.folded";

/** A box of the split tab: `Added by you` (deckId null) or one deck's. */
export type WishlistGroup = { key: string; title: string; deck: { id: string; name: string } | null; oracleIds: string[] };

/**
 * The split (call 3). A line the hand side wants sits in `Added by you` only; a synced line sits in the box of every
 * deck that needs it. `Added by you` comes first, then the decks in the order given (by name). A box with no card is
 * not drawn. A synced line whose decks are all gone (a deck deleted before the next pass takes its line) sits in `Added
 * by you` rather than vanishing, so every card the meta line counts is drawn.
 */
export function groupTiles(
  tiles: readonly { oracleId: string; source?: "hand" | "deck"; deckIds?: readonly string[] }[],
  decks: readonly { id: string; name: string }[],
): WishlistGroup[] {
  const hand: string[] = [];
  const byDeck = new Map<string, string[]>();
  const known = new Set(decks.map((d) => d.id));
  for (const t of tiles) {
    const ids = t.source === "deck" ? (t.deckIds ?? []).filter((id) => known.has(id)) : [];
    if (ids.length === 0) {
      hand.push(t.oracleId);
      continue;
    }
    for (const id of ids) {
      const list = byDeck.get(id);
      if (list) list.push(t.oracleId);
      else byDeck.set(id, [t.oracleId]);
    }
  }
  const groups: WishlistGroup[] = [];
  if (hand.length > 0) groups.push({ key: "hand", title: copy.groups.you, deck: null, oracleIds: hand });
  for (const d of decks) {
    const ids = byDeck.get(d.id);
    if (ids?.length) groups.push({ key: d.id, title: copy.groups.deck(d.name), deck: { id: d.id, name: d.name }, oracleIds: ids });
  }
  return groups;
}

/**
 * The offer (W1): the bookmark, the count and what Add them does, the ghost Add them, and the ✕ (`Not now`). Either
 * answer is for good, so the strip leaves at the press; a failed Add them brings it back with the failure toast.
 */
export function CartOffer({ cards, onAdded, onFailure }: { cards: number; onAdded: () => void; onFailure: (what: "add" | "dismiss") => void }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;

  // Like Not now, the strip leaves at the press and the write runs behind it; a refusal brings it back under the failure toast.
  async function add() {
    setGone(true);
    try {
      await acceptWishlistOfferAction();
      onAdded();
    } catch (error) {
      captureClientError("wishlist.offer-accept", error);
      setGone(false);
      onFailure("add");
    }
  }

  // The strip leaves at the press; a refused write brings it back under the failure toast, never silently.
  function dismiss() {
    setGone(true);
    dismissWishlistOfferAction().catch((error) => {
      captureClientError("wishlist.offer-dismiss", error);
      setGone(false);
      onFailure("dismiss");
    });
  }

  return (
    <div
      data-testid="wishlist-offer"
      className="mx-[14px] mt-[12px] flex items-start gap-[12px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-[16px] py-[12px] text-[13.5px] text-[color:var(--fg-body)] md:mx-[34px] md:mt-[14px] md:items-center md:text-[14px]"
    >
      <span aria-hidden className="mt-[2px] flex-none text-[color:var(--accent-text)] md:mt-0">
        <Bookmark />
      </span>
      <div className="min-w-0 flex-1 md:flex md:items-center md:gap-[16px]">
        <p className="m-0 min-w-0 md:flex-1">
          <span className="font-medium text-[color:var(--fg)]">{copy.offer.lead(cards)}</span>{" "}
          <span className="text-[color:var(--fg-muted)]">{copy.offer.body}</span>
        </p>
        <GhostButton
          onClick={() => void add()}
          className="mt-[12px] h-[44px] min-h-0 flex-none rounded-[9px] px-[18px] text-[13.5px] font-semibold md:mt-0 md:h-[36px]"
        >
          {copy.offer.add}
        </GhostButton>
      </div>
      <ArrivalDismiss onDismiss={dismiss} label={copy.offer.dismiss} />
    </div>
  );
}

/**
 * A box's band with the Consider shelf's fold: the whole title is a disclosure button inside the heading, the chevron
 * at the far end a second, mouse-only target, and `aside` (Open deck) a sibling that never folds. Folded, the band is
 * the whole box, so it draws no hairline.
 */
export function WishlistBoxBand({ id, title, count, folded, onToggle, bodyId, aside }: {
  id: string;
  title: ReactNode;
  count: number;
  folded: boolean;
  onToggle: () => void;
  /** The id of the tile grid this band folds; the grid is unmounted while folded. */
  bodyId: string;
  aside?: ReactNode;
}) {
  return (
    <div className={`flex ${BAND_HEIGHT} items-center gap-[12px] py-[4px] pl-[14px] pr-[6px] md:pl-[16px] md:pr-[10px] ${BAND_GROUND} ${folded ? "" : BAND_RULE}`}>
      <h2 id={id} className="m-0 min-w-0 flex-1 font-[inherit] text-[length:inherit] leading-[inherit]">
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls={folded ? undefined : bodyId}
          onClick={onToggle}
          data-testid="wishlist-box-fold"
          className="flex min-h-[44px] w-full min-w-0 cursor-pointer items-center border-none bg-transparent p-0 text-left font-[inherit] text-[length:inherit] text-[color:inherit]"
        >
          <span className="min-w-0 flex-1">
            <BandTitle title={title} count={count} truncate />
          </span>
        </button>
      </h2>
      {aside}
      <span aria-hidden onClick={onToggle} className="inline-flex min-h-[44px] min-w-[32px] flex-none cursor-pointer items-center justify-center">
        <Chevron kind="disclosure" open={!folded} style={{ color: "var(--fg-muted)" }} />
      </span>
    </div>
  );
}
