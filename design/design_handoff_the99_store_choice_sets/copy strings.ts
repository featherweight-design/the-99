// Store choice on set pages (addendum R1, 2026-12-08). Reference only; never import from design/.
// Reused from src/lib/copy/store.ts (storeCopy), so the store reads the same as the Shopping strip and the cart:
//   provenance(s)          "single-copy prices on Card Kingdom" | "TCGplayer market prices"      (V1)
//   marketNote             "averages of recent sales, so a listing can differ"                   (V1, market stores, beside a figure)
//   provenanceUnpriced(s)  "no prices from TCGplayer for these"                                  (V1/V5, nothing priced)
//   change / changeAria(s) "Change store" / "Change store, now Card Kingdom"                    (V2)
//   noCart(s)              "Card Kingdom has no link for a whole list. Copy it, then paste it into Card Kingdom’s Deck Builder." (V4)
//   copyList / copied / copyAria(n) / openPaste(s)                                              (V4, P2, P3)
// Reused from src/lib/copy/set-collections.ts: cost.noFigure(n, store) (V5).

export const setStoreCopy = {
  cost: {
    // V3/V4: the store's name replaces the literal "Mana Pool" (gap G3).
    send: (store: string, cardCount: number) => `Send ${cardCount} to ${store}`,
    sendAria: (store: string, cardCount: number, totalPrice: string) =>
      `Open ${store} Mass Entry with ${cardCount} missing ${cardCount === 1 ? "card" : "cards"}, ${totalPrice}. Opens in a new tab`,
    cartAria: (store: string, index: number, count: number, cardCount: number) =>
      `Open ${store} Mass Entry with cart ${index} of ${count}, ${cardCount} in this cart. Opens in a new tab`,
    expandAria: (store: string, figure: string, caveats: number, hasSend: boolean) =>
      `${figure} at ${store}. Show the full cost`
      + (hasSend ? `, with the ${store} link` : "")
      + (caveats === 0 ? "" : caveats === 1 ? " and 1 note" : ` and ${caveats} notes`),
  },
  // P2 refused (W4, a clipboard press): the page toast, role alert. New (Q2).
  copyFailedToast: "Couldn’t copy the list. Try again.",
} as const;
