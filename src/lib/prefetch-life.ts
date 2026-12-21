/**
 * When a full prefetch is spent. Next holds one five minutes from its response (`staleTimes.static`'s default) and then drops it, so
 * a link on a list left open longer had nothing behind it for the rest of the visit; intent past this asks again. Just OVER Next's
 * own figure: while the entry is still good, a second `router.prefetch` does nothing, and would only spend the link's turn.
 */
export const PREFETCH_LIFE_MS = 5 * 60 * 1000 + 10 * 1000;
