// A two-face card's name and cost, paired face by face, for the heads that draw each face's cost beside its own name:
// card details (card-modal-sheet.tsx) and the public card and commander pages (page-shell.tsx `PublicHead`).

/**
 * A two-face card's head rows, each face's name beside its own cost. The printed name splits on ` // ` into exactly
 * two, and either the stored cost does too (split, adventure, omen, prepare, room, a modal double-faced card whose
 * faces are both spells; a costless front face keeps its empty half, ` // {3}{R}`), or the card is a modal
 * double-faced card whose back is a land: the ingest stores that cost as the front's alone (`joinedFaceCost`), and
 * the back keeps its row with no pips. Null for every other card, which keeps the one name and the one cost beside
 * it: every one-face card, and transform, flip and meld cards, whose stored cost is the front's alone and whose
 * layout is not `modal_dfc`.
 */
export function faceRowsOf(
  name: string, cost: string | null | undefined, layout?: string | null,
): { name: string; cost: string | null }[] | null {
  if (!cost) return null;
  const names = name.split(" // ").map((face) => face.trim());
  if (names.length !== 2) return null;
  const costs = cost.split(" // ").map((half) => half.trim());
  if (costs.length === 1 && layout === "modal_dfc") return [{ name: names[0], cost: costs[0] || null }, { name: names[1], cost: null }];
  if (costs.length !== 2) return null;
  return names.map((face, i) => ({ name: face, cost: costs[i] || null }));
}
