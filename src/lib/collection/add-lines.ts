import type { PrintingChoice } from "./catalog-read";
import type { Finish } from "./key";
import type { ScoredPrinting } from "../card-scan/match";
import { matchedPrinting } from "../scan/printing-order";

/**
 * The list the Add cards sheet builds (collection screens plan, PR 2, handoff B4/B5).
 *
 * Pure: the sheet owns the effects, and every rule a reader can feel lives here where a test can
 * break it. A line is one holding to add: a card, a printing, a finish and a count. A line whose
 * `printing` is null is the required printing step still open (B4a); it has no finish or count
 * to speak of and cannot be saved.
 */

/** One line's count stops here, the same bound the server holds an add line to. */
export const MAX_LINE_QUANTITY = 9999;

export type AddLineState = {
  /** A key local to the sheet. Never sent: the server resolves the printing itself. */
  id: string;
  oracleId: string;
  name: string;
  /** The search result's art, shown until a printing is chosen. */
  imageUri: string | null;
  /** Every catalog printing of the card, with what the player holds of each. */
  choices: PrintingChoice[];
  printing: PrintingChoice | null;
  finish: Finish;
  quantity: number;
  /** A line the scanner added (card-scan PR 4): its own frame and the closest cards it named, so the name can be
   * pressed to put it right. A search pick has none. */
  scan?: ScanSource;
  /** Auto's optimistic scan (Hugh, 2026-10-16): on the list while its printings are read, then given the first, or
   * taken back off when they cannot be. Never saved: a pending line has no printing. */
  pending?: true;
  /** A token, which the Edit copies sheet draws with its TOKEN tag and no finish chips (task 8.12). */
  kind?: "token";
  /** What the player holds of a token line's token (its `oracleId` carries the token's oracle id). */
  tokenOwned?: number;
  /** The token printing a scan matched (its `token_printings` id): the copies are saved as that one. A search pick names none. */
  tokenPrintingId?: string;
  /** The finishes that printing exists in; unset when it names none, or they are not known. */
  tokenFinishes?: readonly Finish[];
};

/**
 * What a scan saw: the card's photo as it was read, and the closest cards, the one on the line first, each with the
 * printings the server scored near the scan (`printings`, best first), so a swap takes the printing in the photo.
 */
export type ScanSource = {
  photo: string | null;
  guesses: { oracleId: string; name: string; imageUri: string | null; printings?: readonly ScoredPrinting[] }[];
};

/** The finish a printing is added in until the player says otherwise (plan PR 1 note 3). */
export function defaultFinish(p: PrintingChoice): Finish {
  return p.finishes.includes("nonfoil") ? "nonfoil" : (p.finishes[0] ?? "nonfoil");
}

/** The finishes the chips offer beside nonfoil, in the order they are drawn. */
export const SPECIAL_FINISHES = ["foil", "etched"] as const;

export const holdingKeyOf = (l: AddLineState): string | null =>
  l.printing === null ? (l.kind === "token" ? `token|${l.oracleId}|${l.tokenPrintingId ? `${l.tokenPrintingId}|` : ""}${l.finish}` : null) : `${l.oracleId}|${l.printing.setCode}|${l.printing.collectorNumber}|${l.finish}`;

/**
 * The finishes a line can take: its printing's (a scanned token's too), or a token's nonfoil and foil when it names none (token foil Q2: foil
 * copies added without a printing are the token's unnamed foil, as Edit copies' "No printing recorded" line holds them).
 */
export const lineFinishes = (l: AddLineState): readonly Finish[] =>
  l.printing?.finishes ?? (isAddToken(l) ? l.tokenFinishes ?? TOKEN_FINISHES : []);
const TOKEN_FINISHES: readonly Finish[] = ["nonfoil", "foil"];

/**
 * An Add cards token line: `addTokenLine` builds it, and it alone carries `tokenOwned`. Edit copies' token lines name a
 * printing (a synthetic one for unnamed copies), and its `Add another printing` line waits on one, so neither is this.
 */
const isAddToken = (l: AddLineState) => l.kind === "token" && l.tokenOwned !== undefined;

/**
 * The copies a token line may hold: the add's cap less its other lines (another finish or printing), since `tokenPayload` sends the token's
 * lines as one entry and the server bounds that entry by the same cap.
 */
function tokenCap(lines: readonly AddLineState[], l: AddLineState, cap: number): number {
  if (!isAddToken(l)) return cap;
  return cap - lines.filter((o) => o.id !== l.id && isAddToken(o) && o.oracleId === l.oracleId).reduce((n, o) => n + o.quantity, 0);
}

/** A token line has no printing step: the count is all it asks (task 8.12). */
export const isComplete = (l: AddLineState) => l.printing !== null || l.kind === "token";

/** A line still asking its printing step (a token never does). */
export const asksPrinting = (l: AddLineState) => l.printing === null && l.kind !== "token" && !l.pending;

/**
 * Folds a line that now names a holding another line already names into that line (B5: one line
 * per holding). The survivor takes the counts, moves to the top and is reported so the sheet can
 * pulse it and say so. A line that is still choosing, or that names no other holding, is left be.
 */
function fold<L extends AddLineState>(lines: L[], id: string, cap = MAX_LINE_QUANTITY): { lines: L[]; merged: L | null } {
  const line = lines.find((l) => l.id === id);
  const key = line ? holdingKeyOf(line) : null;
  if (!line || key === null) return { lines, merged: null };
  const twin = lines.find((l) => l.id !== id && holdingKeyOf(l) === key);
  if (!twin) return { lines, merged: null };
  const merged = { ...twin, quantity: Math.min(cap, twin.quantity + line.quantity) };
  // A scan's fix moves every copy on its line, so a line holding a search pick keeps no scan, whichever came first.
  if (!line.scan || !twin.scan) delete merged.scan;
  return { lines: [merged, ...lines.filter((l) => l.id !== id && l.id !== twin.id)], merged };
}

/**
 * A token onto the list: a count, and the printing a scan matched (`tokenPrintingId`; a search pick names none). One
 * line per holding (B5's rule), so one already there takes one more and moves to the top, and the line is reported so
 * the sheet can pulse it; two printings of one token are two lines, as a card's are.
 */
export function addTokenLine(
  lines: AddLineState[], token: { id: string; tokenOracleId: string; name: string; imageUri: string | null; owned: number; tokenPrintingId?: string; tokenFinishes?: readonly string[] },
): { lines: AddLineState[]; merged: AddLineState | null } {
  // A scan or a pick adds a nonfoil copy, so it joins the token's nonfoil line, never its foil one. A scanned printing
  // that exists only in foil is added in foil, as a card's is (`defaultFinish`).
  const known = TOKEN_FINISHES.filter((f) => token.tokenFinishes?.includes(f));
  const finish: Finish = known.length > 0 && !known.includes("nonfoil") ? "foil" : "nonfoil";
  const twin = lines.find((l) => l.kind === "token" && l.oracleId === token.tokenOracleId && l.tokenPrintingId === token.tokenPrintingId && l.finish === finish);
  if (twin) {
    const merged = { ...twin, quantity: Math.min(tokenCap(lines, twin, MAX_LINE_QUANTITY), twin.quantity + 1) };
    return { lines: [merged, ...lines.filter((l) => l.id !== twin.id)], merged };
  }
  // The token's other lines already fill the add's cap: no room for another copy, so its line is pulsed and nothing added.
  const full = lines.find((l) => isAddToken(l) && l.oracleId === token.tokenOracleId);
  if (full && tokenCap(lines, { ...full, id: token.id }, MAX_LINE_QUANTITY) < 1) return { lines, merged: full };
  const line: AddLineState = {
    id: token.id, oracleId: token.tokenOracleId, name: token.name, imageUri: token.imageUri, choices: [], printing: null,
    finish, quantity: 1, kind: "token", tokenOwned: token.owned,
    ...(token.tokenPrintingId ? { tokenPrintingId: token.tokenPrintingId } : {}),
    ...(known.length > 0 ? { tokenFinishes: known } : {}),
  };
  return { lines: [line, ...lines], merged: null };
}

/** A new line opens with its printing step, newest first. */
export function openLine(lines: AddLineState[], line: Omit<AddLineState, "printing" | "finish" | "quantity">): AddLineState[] {
  return [{ ...line, printing: null, finish: "nonfoil", quantity: 1 }, ...lines];
}

/** Chooses (or re-chooses) a line's printing: nonfoil where it exists, else its only finish, at the line's count. */
export function choosePrinting<L extends AddLineState>(lines: L[], id: string, printing: PrintingChoice, cap = MAX_LINE_QUANTITY, keepFinish = true) {
  const next = lines.map((l) =>
    // (scan finish F6) A re-chosen printing keeps the line's finish where the new printing has it. Edit mode keeps its
    // older rule for cards (the finish follows the default) and passes `keepFinish` false.
    l.id === id
      ? { ...l, printing, finish: keepFinish && l.printing !== null && printing.finishes.includes(l.finish) ? l.finish : defaultFinish(printing) }
      : l,
  );
  return fold(next, id, cap);
}

/**
 * A scanned line put right (card-scan L2): it becomes another of the cards its scan named, at the printing the scan
 * matched for that card (`matchedPrinting`), else its first, keeping its count and its scan. The guesses keep the scan's order (the card first added leads, as L2
 * draws it), so the tiles do not move under a keyboard reader's arrows: the tick moves instead.
 * A line that becomes a holding another line names folds into it, as any printing change does.
 */
export function swapScannedCard(lines: AddLineState[], id: string, oracleId: string, choices: PrintingChoice[]) {
  const line = lines.find((l) => l.id === id);
  const guess = line?.scan?.guesses.find((g) => g.oracleId === oracleId);
  if (!line?.scan || !guess || choices.length === 0) return { lines, merged: null };
  const printing = matchedPrinting(choices, guess.printings ?? [])!;
  const next = lines.map((l) =>
    l.id === id
      ? { ...l, oracleId, name: guess.name, imageUri: guess.imageUri, choices, printing, finish: defaultFinish(printing) }
      : l,
  );
  return fold(next, id);
}

/**
 * A finish change. With no `count`, or one covering every copy, the whole line takes `finish` and folds into a twin, as
 * ever. With a `count` under the line's copies (scan finish F3), just that many take it: they move onto their own line
 * right under the source, or join the line already holding that finish where it sits, so one session can hold a
 * nonfoil and a foil of one card. The source keeps its scan (the frame it was read from); the moved line has none. Copies
 * a twin has no room for stay on the source, so a cap never drops any.
 */
export function setFinish<L extends AddLineState>(lines: L[], id: string, finish: Finish, cap = MAX_LINE_QUANTITY, count?: number): { lines: L[]; merged: L | null } {
  const line = lines.find((l) => l.id === id);
  if (line && count !== undefined && count >= 1 && count < line.quantity && lineFinishes(line).includes(finish) && line.finish !== finish && finish !== "nonfoil") {
    // A re-chosen printing can leave an earlier split line holding this id with another holding: keep ids unique.
    let movedId = `${line.id}~${finish}`;
    while (lines.some((l) => l.id === movedId)) movedId += "~";
    const moved = { ...line, id: movedId, finish, quantity: count } as L;
    delete moved.scan;
    const key = holdingKeyOf(moved);
    const twin = lines.find((l) => l.id !== id && holdingKeyOf(l) === key);
    if (twin) {
      const room = Math.min(count, cap - twin.quantity);
      if (room < 1) return { lines, merged: null };
      const merged = { ...twin, quantity: twin.quantity + room };
      const kept = { ...line, quantity: line.quantity - room };
      return { lines: lines.map((l) => (l.id === id ? kept : l.id === twin.id ? merged : l)), merged };
    }
    const at = lines.indexOf(line);
    const kept = { ...line, quantity: line.quantity - count };
    return { lines: [...lines.slice(0, at), kept, moved, ...lines.slice(at + 1)], merged: null };
  }
  const next = lines.map((l) => (l.id === id && lineFinishes(l).includes(finish) ? { ...l, finish } : l));
  return fold(next, id, cap);
}

/** `cap` is the add mode's per-line bound by default; edit mode holds counts up to the integer column's. */
export function setQuantity<L extends AddLineState>(lines: L[], id: string, quantity: number, cap = MAX_LINE_QUANTITY): L[] {
  return lines.map((l) => (l.id === id ? { ...l, quantity: Math.max(1, Math.min(tokenCap(lines, l, cap), Math.trunc(quantity))) } : l));
}

/** One copy of a line at the player's store, in cents, for the finish it holds; null when the store has no price for it. */
export const linePrice = (l: AddLineState): number | null => l.printing?.prices?.[l.finish] ?? null;

/** What the list is worth at the player's store: every copy of every line with a price. A line with none adds nothing. */
export const listTotal = (lines: readonly AddLineState[]): number => lines.reduce((sum, l) => sum + (linePrice(l) ?? 0) * l.quantity, 0);

/** What the scanner's panel says of a card on the list: its printing, that printing's symbol and rarity, and its price. */
export type ListedPrinting = { label: string; setIcon: string | null; rarity: string | null; cents: number | null };

/**
 * The printing each card on the list was last put there at, by oracle id. The list is newest first, so a card's first
 * line is the one just scanned; while that line's printing is still being read the card has no entry, never an older
 * line's printing.
 */
export function listedPrintings(lines: readonly AddLineState[]): Map<string, ListedPrinting> {
  const out = new Map<string, ListedPrinting>();
  const seen = new Set<string>();
  for (const l of lines) {
    if (l.kind === "token" || seen.has(l.oracleId)) continue;
    seen.add(l.oracleId);
    const p = l.printing;
    if (p) out.set(l.oracleId, { label: `${p.setCode.toUpperCase()} ${p.collectorNumber}`.trim(), setIcon: p.setIcon ?? null, rarity: p.rarity ?? null, cents: linePrice(l) });
  }
  return out;
}

export const removeLine = <L extends AddLineState>(lines: L[], id: string) => lines.filter((l) => l.id !== id);

export function summarize(lines: AddLineState[]): { lines: number; copies: number; tokenLines: number; tokens: number } {
  const done = lines.filter(isComplete);
  const cards = done.filter((l) => l.kind !== "token");
  const tokens = done.filter((l) => l.kind === "token");
  return {
    lines: cards.length, copies: cards.reduce((n, l) => n + l.quantity, 0),
    tokenLines: tokens.length, tokens: tokens.reduce((n, l) => n + l.quantity, 0),
  };
}

/** Saving waits on every printing step being answered, and on there being something to save. */
export function canSave(lines: AddLineState[]): boolean {
  return lines.length > 0 && lines.every(isComplete);
}

/** What `addToCollection` takes. The server resolves the printing's id; the client never names it. */
export function toPayload(lines: AddLineState[]) {
  // The sheet draws the newest line first; the save goes oldest first, so the server stamps the order they were added in.
  return [...lines].reverse().filter((l) => l.printing !== null && l.kind !== "token").map((l) => ({
    oracleId: l.oracleId,
    setCode: l.printing!.setCode,
    collectorNumber: l.printing!.collectorNumber,
    finish: l.finish,
    quantity: l.quantity,
  }));
}

/**
 * The line's holdings note: what the player holds of this exact holding, then what the save makes
 * it, or what they hold in other printings, or that the card is new to them.
 */
export type OwnedNote =
  | { kind: "holding"; have: number; after: number }
  | { kind: "elsewhere"; have: number }
  | { kind: "new" };

/**
 * What `addToCollection` takes for its tokens: the amount each adds, one entry per token. A scanned line's copies are
 * also named under `printings`, by the printing the scan matched and the line's finish. The foil copies of a line that
 * names no printing are sent as `foil` (the token's unnamed foil).
 */
export function tokenPayload(lines: AddLineState[]) {
  type Entry = { tokenOracleId: string; quantity: number; foil?: number; printings?: { tokenPrintingId: string; finish?: "foil"; quantity: number }[] };
  const by = new Map<string, Entry>();
  for (const l of lines) {
    if (l.kind !== "token") continue;
    const t: Entry = by.get(l.oracleId) ?? { tokenOracleId: l.oracleId, quantity: 0 };
    t.quantity += l.quantity;
    if (l.tokenPrintingId) {
      const foil = l.finish === "foil";
      // Undo can put a removed line back beside one that has since become the same holding: one entry carries both.
      const same = t.printings?.find((p) => p.tokenPrintingId === l.tokenPrintingId && (p.finish === "foil") === foil);
      if (same) same.quantity += l.quantity;
      else (t.printings ??= []).push({ tokenPrintingId: l.tokenPrintingId, ...(foil ? { finish: "foil" as const } : {}), quantity: l.quantity });
    } else if (l.finish === "foil") t.foil = (t.foil ?? 0) + l.quantity;
    by.set(l.oracleId, t);
  }
  return [...by.values()];
}

/**
 * `lines` is the sheet's list: a token's note is its total, said once, on the first of its lines (nonfoil or foil), with
 * what every one of its lines adds.
 */
export function ownedNote(l: AddLineState, lines: readonly AddLineState[] = [l]): OwnedNote | null {
  if (l.kind === "token") {
    const mine = lines.filter((o) => o.kind === "token" && o.oracleId === l.oracleId);
    if (mine.length > 0 && mine[0].id !== l.id) return null;
    const have = l.tokenOwned ?? 0;
    const adds = mine.length > 0 ? mine.reduce((n, o) => n + o.quantity, 0) : l.quantity;
    return have > 0 ? { kind: "holding", have, after: have + adds } : { kind: "new" };
  }
  if (l.printing === null) return null;
  const have = l.printing.owned[l.finish] ?? 0;
  if (have > 0) return { kind: "holding", have, after: have + l.quantity };
  const total = l.choices.reduce((n, c) => n + Object.values(c.owned).reduce((a, b) => a + (b ?? 0), 0), 0);
  return total > 0 ? { kind: "elsewhere", have: total } : { kind: "new" };
}

/** The copies a printing's tile says the player holds, across finishes. */
export const heldOf = (p: PrintingChoice) => Object.values(p.owned).reduce((a, b) => a + (b ?? 0), 0);
