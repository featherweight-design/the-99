"use client";
// Set release R14: one line that buys a sealed Commander deck at the reader's store, `Buy the deck at Mana Pool ↗ ·
// Change store`. The store's sealed search (`storeProductUrl`), never a partner link. Under a precon page's meta line
// (one deck), and under the release page's precon tiles (the set's decks, `set`).
import { captureEngagement } from "../../lib/analytics/posthog";
import { storeCopy } from "../../lib/copy/store";
import { storeProductUrl } from "../../lib/stores/links";
import { ExternalLink } from "../ui/external-link";
import { StoreDoor } from "./store-door";
import { useStoreInfo } from "./store-provider";

/** `track` off (the release page's admin preview) sends no link-out event. */
export function BuyPrecon({ query, set, track = true }: { query: string; set?: string; track?: boolean }) {
  const store = useStoreInfo();
  return (
    <p data-buy-precon="" className="m-0 font-mono text-[10px] text-[color:var(--fg-locked)]">
      <ExternalLink
        href={storeProductUrl(store.id, query)}
        label={set ? storeCopy.buyDecks(set, store) : storeCopy.buyDeck(store)}
        className="font-sans text-[13px]"
        onOpen={track ? () => captureEngagement("shopping_linkout", { store: store.id, via: "precon" }) : undefined}
      />
      <span className="whitespace-nowrap"><StoreDoor /></span>
    </p>
  );
}
