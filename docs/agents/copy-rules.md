# Copy rules

Hugh's rules for every word a player reads: the app, emails, push, the legal pages, and mocks. Read this before writing or changing any copy, and check a PR's new lines against it. When Hugh corrects a line, add the rule here.

## First: does it need saying?

Most lines that read badly should not be there (Hugh, 2026-12-30, on a menu described as "Rules, this guide, and the way back."): "Would we tell someone that back button exists? No, it's just assumed." The wording "is just obtuse and feels off. Very much like AI writing", and "it may not even be necessary to say in the first place."

1. **Cut what a player already knows.** Back, close, scroll, "carry on", what a button plainly does, a line that repeats its own heading.
2. **Too long? Drop a point, never squeeze it.** "Back to the table" squeezed to "the way back" leaves "back to where?".
3. **Don't answer a worry nobody raised** (2026-11-28). A charge, a deletion, or something that can't be undone is still said, where the player acts.

## Then: would a person say it?

Read it as a player who has never seen this screen. If you'd have to explain the line, rewrite it.

| Reads badly | Why | Better |
| --- | --- | --- |
| This goes by what you've added, in this order. | "Goes by" is vague, and the order is on screen | Based on what you've added so far. |
| Name it, if it helps | A label talking to you | Name (optional) |
| Good for tokens or with no signal. | Two ideas forced together | For tokens or when you're offline. |
| Going on together | Means nothing without the screen behind it | Triggered at the same time |
| Everyone else's place is set by the turn. | True, and nobody can act on it | Cut it |
| You can't respond to the turn itself. | "Turn" also means a player's turn | You can't respond to it turning face up. |
| Look at the card's rulings, in its details. | Backwards, with a comma holding it up | Check the rulings in the card's details. |
| Do what it says, then carry on. | Obvious | Cut it |

The patterns behind them:

- **A vague stand-in for a plain word:** "the way back", "goes by", "the rest", "this one", "what it needs". Name the thing.
- **An afterthought behind a comma:** ", in its details", ", if it helps". Put it where it belongs in the sentence, or cut it.
- **A clipped fragment** that only makes sense to whoever built the screen.
- **How it works inside,** when the player only needs what it does for them.
- **A clever turn of phrase** where a plain one would do.

## House style

- Lists of three or more take a comma before "and"/"or": "decks, wishlist, and spares". Two things never do: "Open Rules from here or from your account menu" (2026-12-27, 2026-12-29).
- No em dashes. American spelling.
- "Collection", not "binder". "Select", not "tick".
- “Quote marks” around a tool or setting named inside a sentence. None on buttons, headings, or labels.
- The same words on every device. No shorter phone version (2026-12-28).
- Never promise how long something takes (2026-12-26; `no-time-promises.test.ts`). Expiry dates, credit return times, and "try again in a few minutes" are facts and stay.
- An exclamation mark Hugh placed stays. Don't add others.
- No last line with one word alone (`last-line.md`).
- "Create your account", not "make". An invite "expired", it didn't "run out". People are "notified", not "told".

## Changing copy

- Hugh sees new wording before it merges. Fix lines that clearly read badly, and leave a line he has already edited alone unless he raises it ("we might be over reaching", 2026-12-28).
- When a line changes, change its identical copies in the same PR.
- Every new line has to be editable in the staging copy editor (`copy-editor.md`).
