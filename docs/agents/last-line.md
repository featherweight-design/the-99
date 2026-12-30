# No word alone on a last line

Hugh, 2026-12-28 (Denver), on the Find a deck canvas: "We should never have a single word drop to a second line for any copy. This
is a UI rule for the app."

## The rule

- **Copy that wraps ends with at least two words on its last line**, on phone (360 and 390) and desktop, in every state.
- It covers all copy a reader sees: headings, sentences, captions, error and empty lines, toasts, button labels.
- A value the player or the catalog supplies (a deck name, a card name) counts too, at the longest length it is drawn with.
- Two lines are fine. One line cut with an ellipsis is fine where the reader can tell what is missing. Never shrink the type to pass.

## How

1. `globals.css` sets this for the whole app in the base layer: `text-wrap-style: pretty` on `body`, `balance` on `h1` to `h4`. New
   copy usually needs nothing more, and a component's own `[text-wrap:pretty]` or `[text-wrap:balance]` still works. In the base
   rule itself, keep the style half alone: the `text-wrap` shorthand there turns wrapping back on inside a `whitespace-nowrap`.
2. These are requests to the browser, not promises, and an older browser ignores them. So also look at the drawn lines.
3. Where a fixed ending still drops alone, keep its last two words together with a no-break space, or wrap the phrase in
   `whitespace-nowrap` so it moves down whole. A no-break space in a copy file must survive the copy editor.
4. Otherwise change the words.

Check mocks before they are shared and the built screen before its PR opens. Reading a screenshot misses these; a script that
groups each word's `Range.getClientRects()` by line and lists every block whose last line holds one word does not.

## Swept

Dec 29, 2026, signed out (7 pages at 360, 390, 768 and 1300): 54 lone words before the rule in `globals.css`, 4 after, each fixed
by hand. Signed in on staging, 15 pages at 390 with the rule tried in the browser: 45 before, 10 after. The rule can't reach short
labels in narrow columns. The keys were the largest group, so every `MarkKey` with phone columns takes two, never three (Hugh,
2026-12-30), and our own key labels too long for their half at 360 hold their last two words together with a no-break space.
One case is still open: a long deck name in the "This deck among yours" key.
Fix others when you find them; that is still a UI change Hugh sees before it merges.
