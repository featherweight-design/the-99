import { db } from "../../db";
import { heldTokenTotals } from "../tokens/hand";
import type { Guess } from "./match";

/**
 * Each token guess with the signed-in reader's copies of it (`owned`: the hand count, else the upload's, the figure the
 * collection list shows), so the scanner can say a token is already held. Only the reader's own rows are read, by their
 * Clerk id from the session, and a card guess carries nothing. A scan with no token in it reads nothing.
 */
export async function withOwnedTokens(userId: string, guesses: Guess[]): Promise<Guess[]> {
  if (!guesses.some((g) => g.kind === "token")) return guesses;
  const held = new Map((await heldTokenTotals(db, userId)).map((t) => [t.tokenOracleId, t.total]));
  return guesses.map((g) => (g.kind === "token" ? { ...g, owned: held.get(g.oracleId) ?? 0 } : g));
}
