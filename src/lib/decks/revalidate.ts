/**
 * The paths a deck write revalidates: the reader's OWN deck pages, and never a page readers share.
 *
 * `revalidatePath` expires every saved entry read on that path, WHOEVER it belongs to: the path carries no reader.
 * Naming `/decks`, `/` or `/collection` here made one player's edit throw away every player's saved list. A deck's
 * own address belongs to one reader, so it is safe to name.
 *
 * Nothing is lost by leaving the shared pages out:
 * - the BROWSER drops everything it holds, whichever path is named (Next's server-action reducer reads only that a
 *   revalidation happened), so a back navigation to any page is redrawn;
 * - Home, `/decks` and the cart are keyed on the reader's data stamp, which the write itself moves;
 * - the reader's other lists carry their tag, which `revalidateClaims` clears.
 *
 * `pnpm check:shared-paths` keeps shared pages out of every `revalidatePath` call. `docs/agents/list-cache.md`.
 */
export function deckSurfaces(deckId: string): string[] {
  return [`/decks/${deckId}`];
}

/**
 * The above plus the deck's review page, where every row's pull offer and its price come out of the claim model. Only
 * for writes that change deck *membership* (or remove the deck holding it).
 */
export function claimSurfaces(deckId: string): string[] {
  return [...deckSurfaces(deckId), `/decks/${deckId}/changes`];
}
