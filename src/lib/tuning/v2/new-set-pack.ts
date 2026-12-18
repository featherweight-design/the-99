// New cards for your decks, Suggested changes (handoff `design_handoff_the99_new_cards_decks`, G1 and G2; READINESS
// clarification 5): a set out after the model's training is not something it knows, so when the player's request asks
// about the new set, the run's evidence carries that set's cards with their rules text.
//
// Which cards: the ones Consider's New in shelf holds for this deck (EDHREC's `newcards` list for its commander, in its
// order), or, for a deck that list names none for, the set's own cards inside the deck's colours (G2's `· the set` chip:
// "Look through the new {set} cards"). The same set the chip names: the newest with fits for the deck, else the newest.
// Nothing is read when the request does not name a set in its window, so every other run's prompt is as it was.

import { plainText } from "../../decks/notes-body";
import {
  loadCandidateRows, loadNewIn, loadRecentSet, loadSetCandidates, type NewSetCandidate,
} from "../../decks/new-in";

/** The new set as a run's evidence states it: its name, and the cards the deck could take from it. */
export type NewSetPack = { name: string; cards: NewSetCandidate[] };

/**
 * Whether the request asks about `setName`: the set's name in the request's words (a tag counts as its card's name),
 * case-blind. The chip's sentences both name it ("Consider the new {set} cards", "Look through the new {set} cards");
 * a player who writes the set's name themselves is asking about it too.
 */
export function requestNamesSet(request: string, setName: string): boolean {
  const name = setName.trim().toLowerCase();
  return name !== "" && plainText(request).toLowerCase().includes(name);
}

type Reads = {
  loadNewIn: typeof loadNewIn;
  loadRecentSet: typeof loadRecentSet;
  loadSetCandidates: typeof loadSetCandidates;
  loadCandidateRows: typeof loadCandidateRows;
};
const READS: Reads = { loadNewIn, loadRecentSet, loadSetCandidates, loadCandidateRows };

/**
 * The run's new-set evidence, or null when the request names no set in its window (or the request is empty). `owned`,
 * on an owned-only run, keeps only the cards the player owns: the run may add nothing else, so a card to buy would only
 * be a line the validator drops. An empty list after that is still null: there is nothing for the model to read.
 */
export async function readNewSetPack(args: {
  commanderIds: readonly string[];
  inDeck: ReadonlySet<string>;
  request: string;
  /** UTC `YYYY-MM-DD`. */
  today: string;
  owned?: (ids: readonly string[]) => Promise<ReadonlySet<string>>;
}, reads: Reads = READS): Promise<NewSetPack | null> {
  const { commanderIds, inDeck, request, today, owned } = args;
  if (request.trim() === "" || commanderIds.length === 0) return null;
  const fits = await reads.loadNewIn(commanderIds, inDeck, today);
  let pack: NewSetPack | null = null;
  if (fits && requestNamesSet(request, fits.set.name)) {
    pack = { name: fits.set.name, cards: await reads.loadCandidateRows(fits.oracleIds) };
  } else {
    const recent = await reads.loadRecentSet(today);
    if (recent && requestNamesSet(request, recent.name)) {
      pack = { name: recent.name, cards: await reads.loadSetCandidates(recent.code, commanderIds, inDeck) };
    }
  }
  if (!pack) return null;
  if (owned) {
    const have = await owned(pack.cards.map((c) => c.oracleId));
    pack = { ...pack, cards: pack.cards.filter((c) => have.has(c.oracleId)) };
  }
  return pack.cards.length > 0 ? pack : null;
}
