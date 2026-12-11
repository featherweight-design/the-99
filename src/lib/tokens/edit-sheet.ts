import type { CardHolding, PrintingChoice } from "../collection/catalog-read";
import { isComplete } from "../collection/add-lines";
import type { EditLineState } from "../collection/edit-lines";
import type { TokenHolding, TokenPrintingChoice } from "./catalog-read";
import type { TokenLine } from "./edit";

/**
 * The Edit copies sheet for a token (task 8.12, PR 6). The sheet's line machinery is the card path's, so a token's
 * printings and holdings are drawn in the card shapes it reads, each in the finishes the catalog lists for it (token foil: the card's Foil chip and split), and
 * a save is read back out of the lines as the one `TokenLine` the server's edit path takes. Pure: the sheet owns the
 * effects.
 */

/** The player's total can exceed what its named printings add up to ("I have one" names none): the rest is a line of its own. */
const NO_PRINTING = { setCode: "", collectorNumber: "" } as const;

export type TokenSheetRead = { choices: PrintingChoice[]; holdings: CardHolding[]; tokenTotal: number };

export function tokenSheetShapes(data: { choices: TokenPrintingChoice[]; holdings: TokenHolding[]; total: number; foil?: number }): TokenSheetRead {
  const choices: PrintingChoice[] = data.choices.map((p) => ({
    scryfallId: p.scryfallId,
    setCode: p.setCode,
    setName: p.setName,
    collectorNumber: p.collectorNumber,
    releasedAt: p.releasedAt,
    imageUri: p.imageUri,
    flavorName: null,
    // Token foil: the finishes the catalog lists for the printing (a token printing with none drawn is nonfoil only).
    finishes: p.finishes.length > 0 ? p.finishes : ["nonfoil"],
    owned: {
      ...(p.owned - p.ownedFoil > 0 ? { nonfoil: p.owned - p.ownedFoil } : {}),
      ...(p.ownedFoil > 0 ? { foil: p.ownedFoil } : {}),
    },
  }));
  const byId = new Map(data.choices.map((p) => [p.scryfallId, p]));
  const holdings: CardHolding[] = data.holdings.flatMap((h) => {
    const p = byId.get(h.tokenPrintingId);
    return p ? [{ setCode: p.setCode, collectorNumber: p.collectorNumber, finish: h.finish, quantity: h.quantity, condition: null }] : [];
  });
  // What no printing names: the unnamed foil copies are a line of their own, the rest of the total is nonfoil.
  const named = holdings.reduce((n, h) => n + h.quantity, 0);
  const rest = Math.max(0, data.total - named);
  const unnamedFoil = Math.min(data.foil ?? 0, rest);
  if (unnamedFoil > 0) holdings.push({ ...NO_PRINTING, finish: "foil", quantity: unnamedFoil, condition: null });
  if (rest - unnamedFoil > 0) holdings.push({ ...NO_PRINTING, finish: "nonfoil", quantity: rest - unnamedFoil, condition: null });
  return { choices, holdings, tokenTotal: data.total };
}

/**
 * What a save says: the total the lines end with, the counts of the named printings the lines changed (a printing no
 * line names any more goes to 0), and the total the sheet showed, which the server refuses on if it moved.
 */
export function tokenLineOf(
  tokenOracleId: string,
  read: TokenSheetRead,
  lines: EditLineState[],
  removeAll: boolean,
): TokenLine {
  const done = removeAll ? [] : lines.filter(isComplete);
  const total = done.reduce((n, l) => n + l.quantity, 0);
  const idOf = new Map(read.choices.map((p) => [`${p.setCode}|${p.collectorNumber}`, p.scryfallId]));
  // Counts per printing AND finish: a save names only the rows it changed, so a foil row it never touched stands.
  const cell = (setCode: string, collectorNumber: string, finish: string) => `${setCode}|${collectorNumber}|${finish}`;
  const before = new Map<string, number>();
  for (const h of read.holdings) before.set(cell(h.setCode, h.collectorNumber, h.finish), (before.get(cell(h.setCode, h.collectorNumber, h.finish)) ?? 0) + h.quantity);
  const after = new Map<string, number>();
  for (const l of done) {
    const key = cell(l.printing!.setCode, l.printing!.collectorNumber, l.finish);
    after.set(key, (after.get(key) ?? 0) + l.quantity);
  }
  const printings: { tokenPrintingId: string; finish?: "foil"; quantity: number }[] = [];
  let foil: number | undefined;
  if (total > 0) {
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const [setCode, collectorNumber, finish] = key.split("|");
      const quantity = after.get(key) ?? 0;
      if (quantity === (before.get(key) ?? 0)) continue;
      if (setCode === "" && collectorNumber === "") { if (finish === "foil") foil = quantity; continue; }
      const id = idOf.get(`${setCode}|${collectorNumber}`);
      if (id !== undefined) printings.push({ tokenPrintingId: id, ...(finish === "foil" ? { finish: "foil" as const } : {}), quantity });
    }
  }
  return { tokenOracleId, quantity: total, expected: read.tokenTotal, ...(printings.length > 0 ? { printings } : {}), ...(foil !== undefined ? { foil } : {}) };
}
