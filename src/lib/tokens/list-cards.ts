import { inArray } from "drizzle-orm";
import { db } from "../../db";
import { tokenPrintings, tokens } from "../../db/schema";
import { heldFoilFinish, toListCards, type BrowseListCard } from "../collection/browse";
import { copiesPriceCode } from "../cards/copy-price";
import { foilCountsOf } from "../collection/foil-tally";
import type { Store } from "../stores/rows";
import { loadHeldTokenPrintings } from "./deck-printings";
import { assembleTokenDetail, type TokenDetailPrinting, type TokenDetailRow } from "./detail";
import { heldTokenTotals } from "./hand";
import { loadTokenPrices } from "./price";

/**
 * The tokens the player holds, as `/collection` list cards (task 8.12, PR 4): `kind: "token"` rows over the EFFECTIVE
 * totals (`heldTokenTotals`: the hand row, else the ownership row), one per token above 0. Each is built by the same
 * assembler the token's details sheet uses (`assembleTokenDetail`), so the row and the sheet it opens never disagree
 * on art, set line or price, and then carries what the list reads of a card: the total as `quantity`, the Date added
 * sort's minute (`added`, the figure's own write date) and Mana Pool's price as the list's one-integer code.
 *
 * Three reads, none per token: the token rows, the printings of those tokens, and the prices. A token the catalog
 * does not know (a withdrawn one) has no row to build and is left out, as the deck's Tokens group leaves it.
 */
export async function loadTokenListCards(userId: string, store: Store = "manapool"): Promise<BrowseListCard[]> {
  const held = await heldTokenTotals(db, userId);
  if (held.length === 0) return [];
  const ids = held.map((h) => h.tokenOracleId);
  const [rows, printingRows, heldPrintings, priced] = await Promise.all([
    db
      .select({
        oracleId: tokens.oracleId, name: tokens.name, typeLine: tokens.typeLine, colors: tokens.colors,
        oracleText: tokens.oracleText, layout: tokens.layout,
      })
      .from(tokens)
      .where(inArray(tokens.oracleId, ids)),
    db
      .select({
        tokenOracleId: tokenPrintings.tokenOracleId, scryfallId: tokenPrintings.scryfallId, setCode: tokenPrintings.setCode,
        collectorNumber: tokenPrintings.collectorNumber, imageUri: tokenPrintings.imageUri,
        backImageUri: tokenPrintings.backImageUri,
      })
      .from(tokenPrintings)
      .where(inArray(tokenPrintings.tokenOracleId, ids)),
    loadHeldTokenPrintings(userId, ids),
    loadTokenPrices(ids, store),
  ]);
  const byToken = new Map<string, TokenDetailPrinting[]>();
  for (const { tokenOracleId, ...p } of printingRows) byToken.set(tokenOracleId, [...(byToken.get(tokenOracleId) ?? []), p]);
  const totals = new Map(held.map((h) => [h.tokenOracleId, h]));
  return rows.map((token: TokenDetailRow): BrowseListCard => {
    const total = totals.get(token.oracleId)!;
    const price = priced.prices.get(token.oracleId) ?? null;
    const card = assembleTokenDetail(token, byToken.get(token.oracleId) ?? [], price, priced.newestAsOf, heldPrintings.get(token.oracleId) ?? [], store, total.total, total.unnamedFoil ?? 0);
    card.quantity = total.total;
    const [listed] = toListCards([card]);
    delete listed.tokenBuyUrl;
    // Token foil: the tally counts every foil copy, the unnamed ones too (held to the room, as details counts them).
    const foilCopies = (foilCountsOf(card.printings).foilCopies ?? 0) + (card.unnamedFoil ?? 0);
    if (foilCopies > 0) listed.foilCopies = foilCopies; else delete listed.foilCopies;
    // The tile's film (part-foil ruling R6): the Collection rule, any held foil copy of the drawn printing, over its own
    // art (a token printing's picture is its own). Foil on no printing draws none.
    const drawn = card.imageUri ? card.printings.find((x) => x.imageUri === card.imageUri && x.quantity > 0) : undefined;
    const film = drawn ? heldFoilFinish(drawn.finishes) : undefined;
    if (film) listed.foil = film; else delete listed.foil;
    // The Date added sort's figure is the write date of the total; a token never has an `since` bound.
    listed.added = total.updatedAt.getTime() / 60_000;
    // The list's price is one integer, the figure `copiesPriceCode` reads of the token's one nonfoil fact.
    const code = price ? copiesPriceCode([{ read: { fact: price }, finishes: ["nonfoil"] }], priced.newestAsOf) : undefined;
    if (code !== undefined) listed.price = code;
    return listed;
  });
}
