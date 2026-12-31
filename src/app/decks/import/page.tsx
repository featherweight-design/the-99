// /decks/import — bring a deck over from a list you already have.
// Ships unlinked: PR 6 adds the entry point on /decks once the flow is coherent
// end to end.
import { requireUserId } from "../../../lib/auth";
import { archidektLinksEnabled } from "../../../lib/archidekt/flag";
import { requestFlags } from "../../../lib/flags/request";
import { ImportEntry } from "../../../components/decks/import-entry";

export default async function ImportDeckPage({ searchParams }: { searchParams: Promise<{ own?: string | string[] }> }) {
  const userId = await requireUserId();
  const [{ own }, env] = await Promise.all([searchParams, requestFlags(userId)]);
  // The first run's Import a deck passes `?own=1`: an empty collection means the deck is most likely cards they have
  // (landing PR 7b). Every other way here keeps the shipped default, unticked.
  return <ImportEntry key={own === "1" ? "own" : "plain"} ownDefault={own === "1"} links={archidektLinksEnabled(env)} />;
}
