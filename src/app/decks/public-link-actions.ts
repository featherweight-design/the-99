"use server";

// Public deck link R1 (design round 2026-12-17): DESIGN STUB. Stores or clears the deck's public token (one column,
// `decks.public_token`, unique, null by default). The owner only; a deck not theirs is a refusal.
export async function setDeckPublicLinkAction(deckId: string, token: string | null): Promise<{ ok: boolean }> {
  void deckId;
  void token;
  return { ok: false };
}
