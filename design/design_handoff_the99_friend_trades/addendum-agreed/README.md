# Addendum: accepted and asked copies in the trade picker (approved R4, 2026-11-30)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401), after
`addendum-picker-search/` (#3460), `addendum-promised/` (#3478) and `addendum-wanted/` (#3502). **Nothing locked is reopened**
beyond what the calls below name: the sheet, the box, the switch and search, Add, your side's chips, the promise popover and the
Spares tab tiles stay as drawn there.

Canvas: https://claude.ai/artifact/ReqAjuMd2r5A9ZuPy7QbdS (Main, A1, A2, B1, K1). Previews: `previews/*.webp`.

## The problem

Colin said yes to Hugh's ask for one Earthshaker Dreadmaw. Colin holds more spares, so the picker shows "+ Add · 2 free", as
`addendum-promised` C5 specified (part promised on the friend's side draws no chip), and nothing says the yes was the reader's. The
reader could propose a trade for a card they're already getting. The same gap held for an ask the friend hasn't answered yet: the
Spares tab marks it "● Asked", the picker didn't. Checked first: the build matches the approved handoff, so this is a design gap.

Found in the same review: the Spares tab's Wanted call-out had no Trade press when the friend wants none of the reader's spares; three
trade keys still drew the old unboxed key line; one spare glyph was the wrong colour.

## Calls

| # | Call |
|---|---|
| C0 | **One word, Accepted (R2).** The Requests page, request history, trade rows and the request sheet say Accepted; `friendPage.spares.chipYours` ("Agreed") was the lone outlier. It becomes "Accepted", so the Spares tab chip, the picker's full label and the new chip change with one string. |
| C1 | **The yes shows where it's true.** On the friend's side, a card with `committedToReader > 0` and free copies left carries the Spares tab's **✓ Accepted** chip (`TileChip` success tone) in the chips row. |
| C2 | **Add stays a press.** "+ Add · 2 free" as approved. The chip is a reminder, not a stop. |
| C3 | **Beside the wanted chip the two share the row** (one fills, two share): Accepted left, the wanted chip right. On a 3-up phone tile the wanted chip keeps its glyph, drops its word (as Wants does beside Offered) and hugs it, so "✓ Accepted" stays whole; desktop keeps both words, the wanted chip hugging its word. Not wanted: Accepted fills. |
| C4 | **Every state keeps it**, ✓ In the trade too. Every copy agreed to you: unchanged flat ✓ Accepted label (promised C5). Someone else's yes: unchanged, no chip, no name. |
| C5 | **Spoken.** The chip is `aria-hidden`; Add's name gains "Colin already said yes to your ask for one." |
| C6 | **Asked in the picker (R3).** A card with the reader's open (unanswered) ask to this friend carries the Spares tab's **● Asked** chip (`TileChip` accent, 6px dot, `friendPage.spares.chipAsked`), placed exactly as Accepted (C3). Add stays live; an ask holds no copies, so the free count is unchanged. Spoken: "You already asked Colin for one." |
| C7 | **The Wanted call-out always has Trade (R3).** The Spares tab call-out (`spares-wanted-callout.tsx`) carries one `Trade ›` press on its last row whichever rows show, including you-want only, which today has none. Same hide rules as today: no press while a trade with this friend is live or the reader's offer waits unanswered (`STATES.md` S4, S9). Board B1. |
| C8 | **Friends with a spare: Trade is friends-only.** The spares sheet draws Trade only beside a friend (trades are friend-only); a pod member who isn't a friend gets Ask. No design change. If a listed person is a friend and still has no Trade, that's a build bug (`loadTradePresses`, `TRADE_PRESS_FRIENDS`). |
| C9 | **The trade keys on the house key (R4).** The picker's two keys (`trade-pick-key`) and the Spares tab's wanted key (`wanted-key`) leave their unboxed `ul` line for `KEY_BOX` + `MarkKey`, `phoneColumns={2}` (at three, "on your wishlist" and "already offered" break mid-entry, as Rule 0's key keeps two), a wrapping line from md. Board K1 shows each key today and proposed. |
| C10 | **Asked and Accepted in the keys (R4).** The friend's side and the Spares tab key add ● **you asked** and ✓ **accepted**, each only while a tile on screen draws that chip (MarkKey's rule). Your side keeps wants it · already offered · promised. The Spares tab key shows whenever it has an entry, not only with the switch. |
| C11 | **Icon colour sweep.** The two-people spare glyph is `--fact` blue wherever it marks a spare or a want. One outlier: the friend's Wishlist tab call-out, "You have 3 to spare" (`friend-wishlist-have.tsx`, the `TodoRow` under "Your spares"), draws it accent because it lacks `markTone="fact"`. Add it. Every other use already matches (Wanted call-out rows, Wants chip, sheet trade line, keys, empty states, section art); the under-threshold glyph stays `--fg-faint` on purpose. |

Question, taken as recommended with the approval: **Q1** the chips are not presses (no Request history link); the Spares tab's aren't.

## Copy (`lib/copy/trades.ts` unless named)

| Key | Text | Where |
|---|---|---|
| `friendPage.spares.chipYours` (CHANGED, was "Agreed") | Accepted | the chip with ✓; also the Spares tab chip and the picker's full label |
| `tradeCopy.agreedPartAria(f, n)` (new) | Colin already said yes to your ask for one. / … for 2. | appended to Add's spoken name |
| `friendPage.spares.chipAsked` (existing) | Asked | the picker's Asked chip, 6px dot |
| `tradeCopy.askedAria(f, n)` (new) | You already asked Colin for one. / … for 2. | appended to Add's spoken name |
| `tradeCopy.callout.keyAsked` (new) | you asked | key entry beside the 6px dot, picker and Spares tab |
| `tradeCopy.callout.keyAccepted` (new) | accepted | key entry beside ✓ (as `haveItCopy.key.accepted`) |
| `tradeCopy.sheet.press` (existing) | Trade | the call-out's press on the you-want row |

## Boards

Main (calls, copy, question) · A1 Colin's spares in the picker, desktop 1300 and phone 390, scrolled: Accepted, Asked, someone else's
partial yes, Promised, In the trade · A2 the chips at 2× beside the Spares tab tile, every picker state · B1 the Spares tab Wanted
call-out, today and with Trade on its last row, desktop and phone · K1 the three trade keys, today and proposed, phone and desktop.

## How the boards were made

`scratch-gen/gen.py` on top of `scratch-gen/head.py` (picker-search shell), `scratch-gen/promised.py` and `scratch-gen/wanted.py`
(the earlier addenda's helpers); see `scratch-gen/HOW.md`. Hand-drawn on the default theme's tokens. Prices are placeholders.
