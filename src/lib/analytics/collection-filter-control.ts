import type { COLLECTION_FILTER_CONTROL } from "./engagement-events";
import type { BrowseFilters } from "../collection/browse";

/**
 * Which control a collection filter change came from, or null when it only emptied something (Clear all, a chip
 * turned off). A pure diff of the two filter states, so the event never sees the search text or the picked values.
 */
export function filterControlUsed(prev: BrowseFilters, next: BrowseFilters): (typeof COLLECTION_FILTER_CONTROL)[number] | null {
  if (next.search !== prev.search && next.search.trim() !== "") return "search";
  if (next.colors.length > prev.colors.length) return "color";
  if (next.types.length > prev.types.length) return "type";
  if (next.setCodes.length > prev.setCodes.length) return "set";
  if ((next.availability?.length ?? 0) > (prev.availability?.length ?? 0)) return "availability";
  if (next.quick !== undefined && next.quick !== prev.quick) return "quick";
  return null;
}
