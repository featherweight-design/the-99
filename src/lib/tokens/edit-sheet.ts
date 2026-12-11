import type { CardHolding, PrintingChoice } from "../collection/catalog-read";
import { isComplete } from "../collection/add-lines";
import type { EditLineState } from "../collection/edit-lines";
import type { TokenHolding, TokenPrintingChoice } from "./catalog-read";
import type { TokenLine } from "./edit";

/**
 * The Edit copies sheet for a token (task 8.12, PR 6). The sheet's line machinery is the card path's, so a token's
 * printings and holdings are drawn in the card shapes it reads, always in one finish (a token has none to choose), and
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
    finishes: ["nonfoil"],
    owned: p.owned > 0 ? { nonfoil: p.owned } : {},
  }));
  const byId = new Map(data.choices.map((p) => [p.scryfallId, p]));
  const holdings: CardHolding[] = data.holdings.flatMap((h) => {
    const p = byId.get(h.tokenPrintingId);
    return p ? [{ setCode: p.setCode, collectorNumber: p.collectorNumber, finish: "nonfoil" as const, quantity: h.quantity, condition: null }] : [];
  });
  const named = holdings.reduce((n, h) => n + h.quantity, 0);
  if (data.total > named) holdings.push({ ...NO_PRINTING, finish: "nonfoil", quantity: data.total - named, condition: null });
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
  // A printing held in both finishes is two holdings: its count is their sum.
  const before = new Map<string, number>();
  for (const h of read.holdings) before.set(`${h.setCode}|${h.collectorNumber}`, (before.get(`${h.setCode}|${h.collectorNumber}`) ?? 0) + h.quantity);
  const after = new Map<string, number>();
  for (const l of done) {
    const key = `${l.printing!.setCode}|${l.printing!.collectorNumber}`;
    after.set(key, (after.get(key) ?? 0) + l.quantity);
  }
  const printings: { tokenPrintingId: string; quantity: number }[] = [];
  if (total > 0) {
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const id = idOf.get(key);
      const quantity = after.get(key) ?? 0;
      if (id !== undefined && quantity !== (before.get(key) ?? 0)) printings.push({ tokenPrintingId: id, quantity });
    }
  }
  return { tokenOracleId, quantity: total, expected: read.tokenTotal, ...(printings.length > 0 ? { printings } : {}) };
}
