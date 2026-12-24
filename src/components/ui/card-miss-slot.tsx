// Where a window says that a card pressed in it could not be opened (W1, docs/agents/error-placement.md): between its
// scrolling body and its footer, so it is on screen wherever the reader has scrolled and never covers a button.
// Empty and zero tall until `CardDetailProvider` portals its line in: the provider owns the failed read, and a window may
// be drawn outside any provider's reach of props. A window that draws no slot has the failure announced only.

export const CARD_MISS_SLOT = "data-card-miss-slot";

/** `className`: the negative side margins of a window whose own box is padded, so the line's rule still runs edge to edge. */
export function CardMissSlot({ className = "" }: { className?: string }) {
  return <div {...{ [CARD_MISS_SLOT]: "" }} className={`flex-none empty:hidden last:pb-[env(safe-area-inset-bottom)] ${className}`} />;
}

/**
 * The slot of the window a card was pressed in: the opener's own, else the last one open (Safari gives a pressed button
 * no focus). An opener whose window closed during the read is off the page: its slot could show nobody anything.
 */
export function cardMissSlot(opener: Element | null): HTMLElement | null {
  const own = opener?.isConnected ? opener.closest('[aria-modal="true"]') : null;
  if (own) return own.querySelector<HTMLElement>(`[${CARD_MISS_SLOT}]`);
  const open = [...document.querySelectorAll<HTMLElement>(`[aria-modal="true"] [${CARD_MISS_SLOT}]`)];
  return open.filter((slot) => !slot.closest('[aria-hidden="true"], [inert]')).at(-1) ?? null;
}
