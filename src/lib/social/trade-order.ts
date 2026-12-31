// The order a settled trade lists its cards in: the order a sorted collection is kept in, so a reader pulling the cards
// goes through theirs once. White, blue, black, red, green, then multicolor, colorless and lands, each by mana value.
import { WUBRG } from "../cards/colors";

type Ordered = { name: string; typeLine: string; colorIdentity?: readonly string[]; cmc?: number };

function pile(c: Ordered): number {
  if (/\bLand\b/.test(c.typeLine.split(" // ")[0])) return 7;
  const id = c.colorIdentity ?? [];
  if (id.length === 0) return 6;
  return id.length > 1 ? 5 : (WUBRG as readonly string[]).indexOf(id[0]);
}

export function pullOrder<T extends Ordered>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => pile(a) - pile(b) || (a.cmc ?? 0) - (b.cmc ?? 0) || a.name.localeCompare(b.name, "en"));
}
