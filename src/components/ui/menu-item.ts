// One row of an anchored menu panel: the deck tile ⋯ menu's, and a card's ⋮ menu's (Maybeboard addendum-move N2). The
// same geometry `DeckSortMenu` draws, which is the only menu the Decks frames specify. Its own module so a deck row can
// draw the menu without loading the deck menu and the server actions it calls.
export const MENU_ITEM =
  "flex h-[38px] pointer-coarse:h-auto pointer-coarse:min-h-[44px] pointer-coarse:text-[14px] w-full items-center border-x-0 border-b-0 border-t border-solid border-t-[color:var(--elevated)] px-[13px] text-left font-sans text-[13px] transition-colors hover:bg-[color:var(--elevated)]";
