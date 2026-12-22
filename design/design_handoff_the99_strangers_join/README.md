# Give strangers a way to join (R1, 2026-12-22)

Someone signed out who opens a shared deck (`/d/[token]`), a card page (`/card/[slug]`) or a commander page
(`/commander/[slug]`) could only sign in. The box under the card now takes an email for launch, links to the landing
page, and can be reached from the top bar.

Canvas: https://claude.ai/artifact/Cvjpr6vbHjrQ6DGMzqej4g (boards Main, States, Pages). Rendered from main a49a8604 with
`proposal.diff` on top, at 390 and 1300. The deck and its figures are samples.

**Approved by Hugh 2026-12-22 ("This LGTM, please proceed with implementation").**

## The calls (J1–J5)
- **J1** The box under the card takes the landing's email form: its field, *Tell me at launch*, its errors and its
  answer, saving to the same launch list. The press sits under the field, except on a tablet (768 to 1023px), where the box is full width and takes the landing's side-by-side row. *Sign in* becomes a quiet link,
  because members see this box too.
- **J2** *See how it works →* opens the landing page (`/`).
- **J3** *Join* in the public top bar, beside the Scryfall link, on all three pages at every width. It jumps to the box
  on the same page, which on a phone sits under the whole list (about 4,000px down on a deck).
- **J4** When sign-up opens, the form becomes *Sign up free*, in the landing's approved words. **Not built here**: it
  ships with the work that opens sign-up. `proposal.diff` still holds the hard-coded version drawn for the board.
- **J5** Unchanged: where the box sits, the page for a dead link (no box, so no *Join*), and a deck's owner is never named.

Added after R1 (board `Sizes.dc.html`), awaiting Hugh's review:
- **J6** On a tablet (768 to 1023px) the box is full width, so the field and the press sit side by side, as on the landing.
- **J7** On the narrowest phones (320px) the top bar's links sit closer, so *Search Scryfall* stays on one line beside *Join*.

With the public landing switched off (`PUBLIC_LANDING_ENABLED`) there is no launch list: the box says a friend is the way
in and offers *Sign in* alone.

## Words
| Where | Words |
|---|---|
| Top bar | Join |
| Box, body | A Commander companion: it reads the cards you own and builds decks from them. |
| Box, over the field | It’s invite-only until launch. Leave your email and we’ll tell you the day it opens to everyone. |
| Box, landing off (after the body) | It’s invite-only, so the way in is a friend who already plays. |
| Box, foot | See how it works → · Sign in |

The field, the press, the errors and the answer are the landing's own (`landingCopy.launch`).

## Files
`Main.dc.html`, `States.dc.html`, `Pages.dc.html`, `Sizes.dc.html` with `art/`; `art/built-sheet.webp` is the shipped code, photographed.
