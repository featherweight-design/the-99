import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { deckTokenPrintings, tokenPrintings } from "../../db/schema";
import { effectivePrintings } from "./hand";

/**
 * Which printing a deck shows for each of its tokens (token printings plan, TP2). The same chain a card
 * follows (`src/lib/decks/printings.ts`): the deck's pick while the player still holds that printing, else
 * the printing they hold the most copies of that has art (a held printing with no image is passed over while one
 * with an image is held, as `primaryPrinting` passes it over for a card: the details sheet resolves with that, so the
 * row and the sheet show the same printing), else the catalog's own art (`assembleDeckTokens`' default).
 *
 * A pick the player no longer holds is IGNORED, never deleted, so a Replace upload that drops a printing
 * leaves every deck's choice standing for the day it comes back. So is a pick whose printing is not OF its
 * token: no key enforces that (the token ingest re-files printings), so the writer checks it and the reader
 * checks it again.
 */

/** One printing the player holds, summed across sources (an upload and a precon both put copies on the shelf). */
export type HeldTokenPrinting = { tokenPrintingId: string; quantity: number; /** Of `quantity`, the copies held foil; absent for none. */ foil?: number };

/** The held rows of `effectivePrintings` (one per finish) as one entry per printing: copies across finishes, and the foil among them. */
export function heldOfEffective(rows: readonly { tokenPrintingId: string; finish: "nonfoil" | "foil"; quantity: number }[]): HeldTokenPrinting[] {
  const by = new Map<string, HeldTokenPrinting>();
  for (const r of rows) {
    const h = by.get(r.tokenPrintingId) ?? { tokenPrintingId: r.tokenPrintingId, quantity: 0 };
    h.quantity += r.quantity;
    if (r.finish === "foil") h.foil = (h.foil ?? 0) + r.quantity;
    by.set(r.tokenPrintingId, h);
  }
  return [...by.values()];
}

/** What the rule needs of a printing: the pair the picker keys a tile by, and whether it has art. */
export type PrintingFacts = { setCode: string; collectorNumber: string; imageUri: string | null };

/** Most copies first, ties by id, so no answer depends on a read's row order. */
export function orderHeld(held: readonly HeldTokenPrinting[]): HeldTokenPrinting[] {
  return [...held].sort((a, b) => b.quantity - a.quantity || (a.tokenPrintingId < b.tokenPrintingId ? -1 : a.tokenPrintingId > b.tokenPrintingId ? 1 : 0));
}

/**
 * The held printings as the picker's tiles: ONE per set and number (sibling variants share a pair, and the
 * picker keys a tile by it), the pair's copies summed, in the order `orderHeld` gives the summed groups. A
 * group is represented by its member with art, most copies first, else its most-held member:
 * `heldPrintingByNumber` saves that same member. The deck's row (`chooseTokenPrinting`) and the details sheet
 * (`assembleTokenDetail`) both read THIS list, so an unpicked token opens on the art its row shows. Printings
 * `facts` does not know are dropped.
 */
/**
 * Token foil: the copies held foil on no printing that a reader counts. The stored figure, held to the room the named
 * printings leave in the total (the writer's own bound), so the Collection row, details and a deck's Tokens box agree.
 */
export function boundUnnamedFoil(stored: number, total: number, held: readonly { quantity: number }[]): number {
  return Math.max(0, Math.min(stored, total - held.reduce((s, h) => s + h.quantity, 0)));
}

export function heldGroups(
  held: readonly HeldTokenPrinting[],
  facts: (tokenPrintingId: string) => PrintingFacts | undefined,
): HeldTokenPrinting[] {
  const groups = new Map<string, { rep: HeldTokenPrinting; repArt: boolean; quantity: number; foil: number }>();
  for (const h of orderHeld(held)) {
    const f = facts(h.tokenPrintingId);
    if (!f) continue;
    const pair = `${f.setCode.toLowerCase()}|${f.collectorNumber}`;
    const art = f.imageUri !== null;
    const g = groups.get(pair);
    if (!g) groups.set(pair, { rep: h, repArt: art, quantity: h.quantity, foil: h.foil ?? 0 });
    else {
      g.quantity += h.quantity;
      g.foil += h.foil ?? 0;
      if (!g.repArt && art) { g.rep = h; g.repArt = true; }
    }
  }
  return orderHeld([...groups.values()].map((g) => ({ tokenPrintingId: g.rep.tokenPrintingId, quantity: g.quantity, ...(g.foil > 0 ? { foil: g.foil } : {}) })));
}

/**
 * The printing a token row shows: the pick while held, else the first held group with art (`heldGroups`), else
 * `fallback` (the catalog's default), else the first held group.
 */
export function chooseTokenPrinting(
  pick: string | null,
  held: readonly HeldTokenPrinting[],
  fallback: string | null,
  facts: (tokenPrintingId: string) => PrintingFacts | undefined,
): { tokenPrintingId: string; source: "deck" | "held" | "catalog" } | null {
  if (pick !== null && held.some((h) => h.tokenPrintingId === pick)) return { tokenPrintingId: pick, source: "deck" };
  const groups = heldGroups(held, facts);
  const first = groups.find((g) => facts(g.tokenPrintingId)?.imageUri != null);
  if (first) return { tokenPrintingId: first.tokenPrintingId, source: "held" };
  // No held printing has art: the catalog's picture rather than a blank one. A held printing is shown with no
  // art only when the catalog has nothing either.
  if (fallback !== null) return { tokenPrintingId: fallback, source: "catalog" };
  return groups[0] ? { tokenPrintingId: groups[0].tokenPrintingId, source: "held" } : null;
}

type Reader = Pick<typeof db, "select" | "execute">;

/** The printings a player holds of each of `tokenIds`, summed across sources, by token. */
export async function loadHeldTokenPrintings(
  userId: string,
  tokenIds: readonly string[],
  runner: Reader = db,
): Promise<Map<string, HeldTokenPrinting[]>> {
  const out = new Map<string, HeldTokenPrinting[]>();
  if (tokenIds.length === 0) return out;
  const rows = await effectivePrintings(runner, userId, { tokenIds });
  const tokenOf = new Map(rows.map((r) => [r.tokenPrintingId, r.tokenOracleId]));
  for (const h of heldOfEffective(rows)) {
    const id = tokenOf.get(h.tokenPrintingId)!;
    out.set(id, [...(out.get(id) ?? []), h]);
  }
  return out;
}

/**
 * A deck's picks, by token. The join on the token as well as the printing is the reader's half of the
 * printing-of-token check: a row naming another token's printing is not read.
 */
export async function loadDeckTokenPicks(deckId: string, userId: string, runner: Reader = db): Promise<Map<string, string>> {
  const rows = await runner
    .select({ tokenOracleId: deckTokenPrintings.tokenOracleId, tokenPrintingId: deckTokenPrintings.tokenPrintingId })
    .from(deckTokenPrintings)
    .innerJoin(tokenPrintings, and(
      eq(tokenPrintings.scryfallId, deckTokenPrintings.tokenPrintingId),
      eq(tokenPrintings.tokenOracleId, deckTokenPrintings.tokenOracleId),
    ))
    .where(and(eq(deckTokenPrintings.deckId, deckId), eq(deckTokenPrintings.userId, userId)));
  return new Map(rows.map((r) => [r.tokenOracleId, r.tokenPrintingId]));
}

type Writer = Pick<typeof db, "select" | "insert" | "execute">;

/**
 * Whether this player's deck holds a card (its commanders included) that makes the token, read through `tx` so
 * a caller holding the deck's row lock reads it under that lock. A deck that is not theirs makes none.
 */
export async function deckMakesTokenIn(tx: Pick<typeof db, "execute">, deckId: string, userId: string, tokenOracleId: string): Promise<boolean> {
  const { rows: [r] } = await tx.execute<{ made: boolean }>(sql`
    select exists (
      select 1 from card_tokens ct
      where ct.token_oracle_id = ${tokenOracleId}::uuid
        and ct.card_oracle_id in (
          select d.commander_oracle_id from decks d where d.id = ${deckId}::uuid and d.user_id = ${userId}
          union select d.partner_oracle_id from decks d where d.id = ${deckId}::uuid and d.user_id = ${userId}
          union select dc.oracle_id from deck_cards dc join decks d on d.id = dc.deck_id
            where dc.deck_id = ${deckId}::uuid and d.user_id = ${userId}
        )
    ) as made`);
  return r?.made === true;
}

/**
 * The printing of a token a picker's set and number names, among the printings the player HOLDS: a set and
 * number is not unique (sibling variants share one), and the picker offered only held printings. The one with
 * art first, then most copies, then by id: the printing the details sheet's tile stands for
 * (`assembleTokenDetail`). Null when no held printing of the token matches.
 */
export async function heldPrintingByNumber(
  tx: Reader,
  userId: string,
  tokenOracleId: string,
  setCode: string,
  collectorNumber: string,
): Promise<string | null> {
  const named = await tx.select({ id: tokenPrintings.scryfallId, imageUri: tokenPrintings.imageUri }).from(tokenPrintings)
    .where(and(
      eq(tokenPrintings.tokenOracleId, tokenOracleId),
      eq(sql`lower(${tokenPrintings.setCode})`, setCode.toLowerCase()),
      eq(tokenPrintings.collectorNumber, collectorNumber),
    ));
  if (named.length === 0) return null;
  const counts = new Map(heldOfEffective(await effectivePrintings(tx, userId, { printingIds: named.map((n) => n.id) })).map((c) => [c.tokenPrintingId, c.quantity]));
  const p = named.filter((n) => counts.has(n.id))
    .sort((a, b) => Number(a.imageUri === null) - Number(b.imageUri === null) || (counts.get(b.id)! - counts.get(a.id)!) || (a.id < b.id ? -1 : 1))[0];
  return p?.id ?? null;
}

export type DeckTokenPrintingWrite = "ok" | "notOfToken" | "notHeld";

/**
 * Records `tokenPrintingId` as the printing deck `deckId` shows for `tokenOracleId`: the ONE writer of
 * `deck_token_printings`. Its callers are the picker (`setDeckTokenPrinting`) and a precon start
 * (`writePreconDeckIn`): with the box, after the add's `syncPreconTokens` wrote the holdings in the same transaction;
 * a plain start, only what an earlier add or an upload already holds. It refuses a printing that is not of that token,
 * and one the player holds no copy of (the picker offers only held printings). Whether the token is the deck's, and the deck the player's,
 * is the caller's to have checked.
 */
export async function writeDeckTokenPrintingIn(
  tx: Writer,
  w: { deckId: string; userId: string; tokenOracleId: string; tokenPrintingId: string },
): Promise<DeckTokenPrintingWrite> {
  const [of] = await tx.select({ id: tokenPrintings.scryfallId }).from(tokenPrintings)
    .where(and(eq(tokenPrintings.scryfallId, w.tokenPrintingId), eq(tokenPrintings.tokenOracleId, w.tokenOracleId)));
  if (!of) return "notOfToken";
  const held = (await effectivePrintings(tx, w.userId, { printingIds: [w.tokenPrintingId] })).length > 0;
  if (!held) return "notHeld";
  await tx.insert(deckTokenPrintings)
    .values({ deckId: w.deckId, tokenOracleId: w.tokenOracleId, tokenPrintingId: w.tokenPrintingId, userId: w.userId })
    .onConflictDoUpdate({
      target: [deckTokenPrintings.deckId, deckTokenPrintings.tokenOracleId],
      set: { tokenPrintingId: w.tokenPrintingId, updatedAt: sql`now()` },
    });
  return "ok";
}
