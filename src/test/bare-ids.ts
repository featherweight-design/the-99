import type { Sibling } from "../components/cards/card-detail-context";

/**
 * A paging list of ids alone, for a test that is about the order and not the art. A surface may not hand one over (its type
 * asks for each card's art, so the next card has something to slide in); the provider still reads it.
 */
export function bareIds(...ids: readonly string[]): readonly Sibling[] {
  return ids as unknown as readonly Sibling[];
}
