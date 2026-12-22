# Addendum: All lines, every line in one searchable list (R1)

Approved by Hugh 2026-12-22 ("This LGTM, please proceed."). Canvas: https://claude.ai/artifact/8ko9qiqdKjNzZHRcD9jZj7
(`Main.dc.html` here). His ask, for a full copy audit: "Ensure all areas of the app are reachable in staging for copy edits."

A page shows only the words of its current state. Emails, push messages, errors, empty and first-run screens, toasts and
what only a screen reader hears cannot be opened on demand, so the list reaches every line without its page.
Who sees it is unchanged: admins on staging, while the copy editor's mode is on.

## States (`art/<m|d>-<state>.webp`, phone 390 and desktop 1300 cropped to its right 900, both at 2x)

| State | Art | What shows |
|---|---|---|
| Way in | `bar` | `All lines` on the bar, before Done, once the rows have loaded. The phone hint is `Tap text`, and goes while a modal is up. |
| Areas | `areas-edited` | Search field, total, the areas with their line counts, and `N edited` where a line has an unsent edit. |
| An area | `area` | `‹ Areas`, the area's name, its own search, its lines: the words, then `file · key` and `N variations`. |
| Search | `search` | From the areas view it searches everything, grouped by area. From an area it searches that area. |
| Edit | `vars` | The existing line editor beside the list on desktop, over it on a phone. |
| Edited | `edited` | Today's words struck through, the new words under them. The edit is in the tray with the rest. |
| No match | `none` | `No line has “zebra”.` |

While the rows load, or fail to, the bar says so as today and has no All lines button, so the list has no loading or error state.

## Decisions (locked)

1. The panel is the tray's: 420px over the bar's corner on desktop, a bottom sheet with a grabber on a phone. Its height is fixed (`docs/agents/sheet-height.md`, S2), so typing never resizes it.
2. Page targeting is unchanged. The list opens only from its button.
3. A line with variations is one entry; pressing it opens all of them.
4. Read-only rows (card names and other data) are left out: there is nothing to edit.
5. Search ignores case, quote style and repeated spaces, and also finds a key and an unsent edit's new words.
6. 60 lines draw at first, then `Show 60 more`.
7. Escape goes back one step: the line editor, the search, the area, the list.
8. Words inside a fill-in are labelled by where they sit: `In {h1} when n is 1`.
9. The areas follow the sections of the copy audit checklist. A copy file no area names falls to Navigation, loading and shared words, and a test fails until it is placed.

Not in scope: opening the page or state a line shows on.
