// /collection/new-cards: Decks for your new cards (`design/design_handoff_the99_new_cards/`). Outside `(list)`, as Update
// collection is: it is a page you go to and come back from, not a tab of the Collection place.

import { notFound } from "next/navigation";
import { NewCardsView } from "../../../components/new-cards/new-cards-view";
import { CardDetailProvider } from "../../../components/cards/card-detail-provider";
import { StoreProvider } from "../../../components/stores/store-provider";
import { requireUserId } from "../../../lib/auth";
import { requestFlags } from "../../../lib/flags/request";
import { newCardsEnabled } from "../../../lib/new-cards/flag";
import { parseRange, RANGE_PARAM } from "../../../lib/new-cards/range";
import { loadNewCards } from "../../../lib/new-cards/read";
import { reportSurvived } from "../../../lib/sentry/survived";
import { readerStoreForPage } from "../../../lib/stores/preference";

export default async function NewCardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!newCardsEnabled(env)) notFound();
  const range = parseRange((await searchParams)[RANGE_PARAM]);
  const [read, store] = await Promise.all([
    // A failed read draws the page's own failed state, with Try again.
    loadNewCards(userId, range, env).catch((error) => {
      reportSurvived("new-cards.read", error);
      return null;
    }),
    readerStoreForPage(userId),
  ]);
  return (
    <StoreProvider store={store}>
      <CardDetailProvider>
        <NewCardsView initial={{ range, read }} />
      </CardDetailProvider>
    </StoreProvider>
  );
}
