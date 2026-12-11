# The 99: Scan a token, it asks every time (addendum to token scan and manage)

`design/design_handoff_the99_token_scan_manage/addendum-scan-pick/` · 2026-12-11 · **R1, approved by Hugh 2026-12-11**

Canvas: https://claude.ai/artifact/NC4kNpPWA1rBQog2LJ1rwt, board **ScanPick** (leftmost). Every frame is the real
Add cards sheet and the real `ScannerView`, rendered from main `cac05b76` plus `scratch-gen/proposal.diff`; only the
camera is stood in. Phone 390 and desktop 1300 (the sheet, clipped) for every state.

## The problem

The parent handoff said only that the scanner "now reads tokens and tags them". Production's index has held token rows
since 2026-12-10, but the add step is the card add: it reads the guess's card printings, finds none, and every token
scan ends in *We couldn't load that card's printings* (Auto drops the pending line; Normal's printing step never opens).
Token matches are also less reliable (12-08 measure: 49.6% confident and right, 10 confident and wrong). Hugh's ruling:
**a scanned token never adds by itself.**

## The answer

A read whose best guess is a token shows the shipped **Not sure** panel, retitled *Which token is it?*, each tile tagged
with the shipped `TokenTag`, in **Auto and Normal alike**. A tap puts **one copy** on the list the way the search's token
add does (`addTokenLine`, no printing step), then the shipped Added panel, flip and tray. *None of these* is shipped (into
the sheet's search, which already lists tokens). *Skip* (new) turns the read down and the camera reads on.

## Decision log

| # | Call | Status |
|---|---|---|
| P1 | **When.** Best guess is a token → the pick, sure or not, both modes. Tiles = the answer's tokens, best first, max 3; cards among the guesses are left to None of these. A read led by a card is unchanged. | Locked (Hugh's ruling) for "never by itself"; the card-dropping rule is tentative (Q2) |
| P2 | **The tap** = one copy, `addTokenLine` (shared with search). Shipped Added panel, flip, tray +1. | Locked (brief: reuse the existing token add) |
| P3 | **One guess** keeps the tile, never the sure panel's *Add to the list* button: the pick looks the same at any count. | Tentative |
| P4 | **Dismiss.** *Skip*, a muted link under *None of these*, calls the hook's shipped `dismiss()` (the answer is turned down until the frame changes). *None of these* shipped. | Tentative (one new word) |
| P5 | **Auto** never adds a token. Auto's mode line unchanged. | Locked; line Q1 |
| P6 | **On this list already**: the tile adds `✓ ×1` (success mono) after the tag, wrapping under it in the desktop's 82px tile; screen readers hear the shipped *On the list* + ×1. A tap adds another; the line folds and the sheet's shipped *was already on the list · now ×2* notice says so. | Tentative |
| P7 | **Already in your collection**: the Added panel adds the Add cards line's own string *you own ×3 → ×4* (mono, muted) between the heading and *Next card.* The list line says the same (shipped `ownedNote`). | Tentative; needs E2 |
| P8 | **Save and receipt** shipped: Save Waits with the busy edge, never dims; receipt *3 cards and 2 tokens added*. | Locked (shipped) |
| P9 | **Refusals.** A tap can't be refused: the list is local until Save. Save's refusal is the sheet's banner + *Try again*, list kept (error-placement **W1**, pressed in the sheet). The scanner closes as Save begins (`listRead`), so no pick is on screen mid-save. | Locked |

## Presses

| Press | Class | Notes |
|---|---|---|
| Token tile (pick) | **Instant** | List-local add; line, Added panel and tray in the same frame. No refusal. New registry row: *Scan token pick*. |
| Skip | **Instant** | Local; turns the answer down. |
| None of these | **Instant** | Shipped; swaps the sheet to its search. |
| Save (Add cards) | **Waits** | Shipped row; busy edge, no dim. Refusal W1. |

No press in the pick is ever unavailable, so nothing in it dims. The only dimmed control on these boards is the shipped
Save while a printing is still to choose (0.5, unchanged).

## Copy (new, for /copy-review)

| Key | String |
|---|---|
| `collectionEditCopy.scan.view.whichToken` | Which token is it? |
| `collectionEditCopy.scan.view.skip` | Skip |

Reused: `scan.view.noneOfThese`, `scan.fix.onList`, `scan.view.added`, `scan.view.next`, `add.owned`, `add.savedTitle`, `add.failed`.

## Engineering flags (data the scanner doesn't return today)

- **E1 Kind.** `lookupGuesses` joins `tokens`/`token_printings` when `cards` has no row, but the answer never says which. Add `Guess.kind` ("token" when `c.oracle_id is null`) through `/api/card-scan/match` → `toScanGuess` → `ScanGuess.kind`. Without it the pick can't be drawn. (`match.ts` type is in the diff; the query and route are not.)
- **E2 Owned.** The reader's copies of each token guess (`token_ownership`, the effective total `searchCollectionTokenNames` returns) as `Guess.owned`. Without it a held token reads *new to you* on its line and P7 draws nothing.
- **E3 Photos.** `photo-list`'s *Add the sure ones* must leave token rows out (they stay *Pick below*). Not drawn.
- **E4 Tests.** `screen-state.test.ts` (token answer → `pickToken`, sure and not), `use-card-scan.test.tsx` (Auto takes no token; a token pick never opens the printing step), `add-cards-sheet` (scanned token → `addTokenLine`, folds on a second tap).

## Open questions

- **Q1** Auto's line reads *each card goes on the list as soon as it reads*. Leave it (drawn), or add *Tokens ask first.*?
- **Q2** A card-led read with a token in 2nd/3rd place: drawn as shipped (Not sure, cards and that token). OK?

## Files

- `ScanPick.dc.html`, `art/sp-*.webp` (+ `sizes.json`)
- `scratch-gen/`: `proposal.diff` (main cac05b76), `entry.tsx`, `specs.json`, `gen_sp.py`, `HOW.md`, harness (`build.mjs`, `css.mjs`, `page.mjs`, `shot.mjs`, `stubs/`)
