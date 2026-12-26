# Open at the top: a screen that takes another's place starts at its top

Hugh, 2026-12-22, after opening a deck from the guided build landed part way down its list: "We should be at the top. This
is a common problem, let's sweep the app for other instances."

## Why it happens

React keeps a DOM node when only what is inside it changes, and the node keeps its scroll. So a sheet's next step, another
tab's list or a page's next step opens wherever the last one was left. The router covers a real page change and nothing
else, and not even that one when the address ends in a `#hash` no element carries: it counts the hash as handled and
leaves the scroll alone.

## The rule

- **Forward is the top.** A step, screen, tab or result that replaces what was on screen opens at its top, in the same frame.
- **Back is where the reader was.** Returning to a list from something opened in it puts the list back.
- **Work inside a list moves nothing.** A selection, a fold or a saved edit keeps the reader's place.
- **A list under a pinned bar starts under the bar**, and only when it had scrolled beneath it.

## How (`src/components/ui/scroll-reset.ts`)

| What swaps | Use |
| --- | --- |
| Steps, tabs or states in one scroll box | `useDiscardedScroll([step])`, its ref on the box |
| Screens with a Back, in one scroll box | `useScreenScroll(ref, screen)`. `SocialModal` (`screen`) and `DeckMenuSheet` (`mode`) already do it. Tabs are not screens: they take `useDiscardedScroll` |
| Steps of a page the window scrolls | `useWindowTop(step)` |
| Steps in a card on a longer page | `startInView(card)` when the step changes |
| A list whose pinned switch, search or sort changes it | `startUnder(list, bar)`, in a frame after the press |
| Two lists in one slot | A `key` on each |
| A route whose hash names no element | `windowToTop()` on arrival, and focus with `preventScroll` (`builder-shell.tsx`, `todo-foot.tsx`) |
| A tool that draws nothing until its read answers | Hold a screen's height (`min-height`) from the press's own commit, then jump: an empty box lets the browser clamp the page, and the content arrives part way down (`useOpenAtTop`, `tuning-hub.tsx`) |
| A form whose press swaps it for a shorter answer | Jump in the commit that draws the answer, with no check of where the page stands: the browser has already clamped it (`landOnRun`, `decks/reveal-tab.ts`) |

Under the deck's pinned tab bar, a landing takes its scroll margin from `marginUnderDeckBar` (`decks/reveal-tab.ts`).
Deck tabs have their own landing (`decks/reveal-tab.ts`). A set page's filters keep the reader's place on purpose.
