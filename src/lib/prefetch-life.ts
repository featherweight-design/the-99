/**
 * How long a full prefetch is good for. Next holds one five minutes (`staleTimes.static`'s default) and then drops it, so a link on
 * a list left open longer had nothing behind it for the rest of the visit; intent past this asks again. Under Next's own figure,
 * so a press that follows a hover never finds an entry about to go.
 */
export const PREFETCH_LIFE_MS = 4.5 * 60 * 1000;
