import type { ReactNode } from "react";
import { NamedPricesHost } from "../../../../components/decks/precons/precon-alert";
import { StoreProvider } from "../../../../components/stores/store-provider";
import { pricedNames, type UpcomingPayload } from "../../../../lib/precons/announced";
import { preconPricesEnabled } from "../../../../lib/precons/price-flag";
import { loadPreconPrices, pricePushOn } from "../../../../lib/precons/price-read";
import { captureServerError } from "../../../../lib/sentry/capture";
import { readerStoreForPage } from "../../../../lib/stores/preference";

/**
 * The announced decks' prices around the precon list. A component of its own, so it runs once the page has its cached
 * payload and nothing it reads can be stored in it: prices move daily and an alert is the reader's. With the switch off, no
 * deck named, or a failed read, the list draws as it was.
 */
export async function NamedPrices({ userId, env, upcoming, now, children }: { userId: string; env: NodeJS.ProcessEnv; upcoming: UpcomingPayload | null; now: Date; children: ReactNode }) {
  const decks = upcoming && preconPricesEnabled(env) ? pricedNames(upcoming) : [];
  if (decks.length === 0) return children;
  const store = await readerStoreForPage(userId);
  const read = await Promise.all([loadPreconPrices(userId, store, decks.map((d) => d.key), now), pricePushOn(userId)]).catch((error) => {
    // not a fallback: the prices are drawn beside the cached payload, never stored in it.
    console.error("precons: the named decks' prices could not be read", error);
    captureServerError("precons.named-prices-read", error);
    return null;
  });
  if (!read) return children;
  const [prices, pushOn] = read;
  return (
    <StoreProvider store={store} canChange>
      <NamedPricesHost decks={decks} prices={prices} pushOn={pushOn}>{children}</NamedPricesHost>
    </StoreProvider>
  );
}
