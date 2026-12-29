# No word alone on a last line

Hugh, 2026-12-28 (Denver), on the Find a deck canvas: "We should never have a single word drop to a second line for any copy. This
is a UI rule for the app."

## The rule

- **Copy that wraps ends with at least two words on its last line**, on phone (360 and 390) and desktop, in every state.
- It covers all copy a reader sees: headings, sentences, captions, error and empty lines, toasts, button labels.
- A value the player or the catalog supplies (a deck name, a card name) counts too, at the longest length it is drawn with.
- Two lines are fine. One line cut with an ellipsis is fine where the reader can tell what is missing. Never shrink the type to pass.

## How

1. `[text-wrap:pretty]` on a sentence or paragraph, `[text-wrap:balance]` on a heading or a label of up to about four lines.
2. These are requests to the browser, not promises, and an older browser ignores them. So also look at the drawn lines.
3. Where a fixed ending still drops alone, keep its last two words together with a no-break space, or wrap the phrase in
   `whitespace-nowrap` so it moves down whole (a deck row's `· from its overview` still needs this at 360). A no-break space in a copy file must survive the copy editor.
4. Otherwise change the words.

Check mocks before they are shared and the built screen before its PR opens. Reading a screenshot misses these; a script that
groups each word's `Range.getClientRects()` by line and lists every block whose last line holds one word does not.

## Not yet swept

Screens built before this rule have not been checked. Fix what you find on a screen you are changing; that is still a UI
change Hugh sees before it merges.
