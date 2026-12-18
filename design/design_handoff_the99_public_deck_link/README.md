# Public deck link (R2, 2026-12-17)

A read-only link to one deck that anyone can open, signed in or not. Off by default. It follows the friend visibility
rules (no prices, no buy list, no notes, nothing about what the owner holds) and reuses the signed-out public card and
commander page shell. From the Dec 2026 gap analysis, tier 1.

Canvas: https://claude.ai/artifact/AS4MPhDprNw63rfkVr63FE (boards Main "The calls", Owner "Turn on a link", Page "The page a
link opens", Mark "R2: the link mark"). Rendered from main 92558d45 with `proposal.diff` on top: live shell, phone 390 and
desktop 1300.

## The calls (L1–L12)
- **L1** **Share a link is a row in the deck ⋯ menu,** first in its who-sees-it group, above Hidden from friends. The same menu on a Decks tile and in the deck header, as a panel on desktop and the sheet on a phone. Its hint says *Off ›* or *On ›*, and the › says it opens a step, as Move to does.
- **L2** **The step says who sees what, then one checkbox.** *Anyone with the link can see this deck, signed in or not. They see its commander and cards. Never prices, what you still need to buy, notes, or what you own.* The checkbox, *Anyone with the link*, is the same square box as Hidden from friends. Every deck starts off.
- **L3** **Selecting is Instant.** The link is made in the browser, so the field and Copy show in the frame of the press; the save follows. A refusal clears it and says so under the row, in the panel or sheet (W1). Deselecting is Instant too; its refusal selects it again and says the link still works.
- **L4** **The field and Copy are Add a friend's link sheet.** Copy turns to *✓ Copied* for 2s. On a phone with a share sheet, Share leads and Copy sits under it, as on the friend link. *Open the page ↗* opens it in a new tab so you see what others see.
- **L5** **Deselecting kills the link.** Every copy already sent answers the public not-found page, the same 404 as a typo (as a hidden friend deck reads the same as a deleted one). Selecting it again makes a new link. No separate Reset.
- **L6** **The page is the public commander page's shell** at */d/{12 characters}*: the top bar; the commander card (on its own art's wash on a phone); kicker COMMANDER DECK, the deck's name, its commanders, the identity and card count; *Zimone as a commander →* to the public commander page; the signed-out block (under the left column on desktop, last on a phone).
- **L7** **The list is the friend deck page's read-only list:** by type, A to Z, List and Cards, the basics on one line. Everything a friend's page draws about the reader goes (ownership dots, the own band, the dot key, shared decks, the basics' *not counted*). As for friends: no prices, buy tags, status, notes, lock, proxy or auto tags, Maybeboard or tokens. Never the owner's name.
- **L8** **A card press opens that card's public page** (/card/…); desktop hover still shows the art. The card details sheet isn't used, since it reads an account.
- **L9** **Same page for everyone,** signed in or not, like the card and commander pages: it reads no session and caches per deck. It asks search engines not to index it (noindex), so a link stays where you sent it.
- **L10** **The link preview is the commander page's image with the deck in place:** kicker, the deck's name, its commanders, count and identity, the lockup. Title *Zimone's Prime Time · a Commander deck on The 99*. No owner name.
- **L11** **Data:** *decks.public_token*, nullable and unique, one migration. The public read lives with the other public loaders and reads the live list, as a friend's page does. Deleting the deck or the account ends the link. Two presses for the press registry (select, deselect).
- **L12** **R2: a deck with a live link wears a link mark** wherever Hidden from friends draws its mark, right after it: the glyph alone on a Decks tile (its name rides the tile's spoken status, *public link*), glyph and words *Public link* in the deck header's chips row, and an entry in the /decks key, drawn only when a shown deck has a link. Same 20-unit stroke drawing at 1.6, same muted ink.

## Questions, answered (Hugh 2026-12-17)
- **Q1** **Answered: no owner name.** The page shows the deck, its commander and cards only.
- **Q2** **Answered: separate.** Hidden from friends and Settings never touch the link; it works until you deselect it.
- **Q3** **Answered: any deck, live list.** Drafts and decks you're building can have a link, and the page shows the list as it stands now.
- **Q4** **Answered: yes, a mark.** Drawn in R2 as L12, on its own board.

## Decision log
Locked: L1–L12. A menu row with a step (not a bare checkbox) because the field and Copy need a home; the token is minted
in the browser so selecting is Instant; deselecting kills the link and selecting again makes a new one (no Reset); the
page is noindex; no owner name anywhere (page, title, preview image); the link is independent of Hidden from friends and
Settings; any deck can have one and the page reads the live list; the mark sits after the Hidden from friends mark.
Copy rule: a checkbox is *selected* / *deselected*, never ticked (Hugh 2026-12-17).
Tentative: none. Approved R2 by Hugh 2026-12-17.
After the build (Hugh 2026-12-18): the page draws the deck's own printings, not the catalog's art. Each card and the
commander show the printing the deck holds (else its pin, else the catalog's image), with its foil film, and the
commander names its printing (`SOC · 8`) under its card, as Moxfield and Archidekt public decks do. Still never a
price, a part-foil count, ownership or the owner's name.

## Build notes
- `proposal.diff` (vs main 92558d45) is the drawn UI: `src/lib/copy/public-deck.ts`, `deck-share-mode.tsx`,
  `public-link-mark.tsx`, `src/components/public/deck-page.tsx`, `og-deck-image.tsx`, the `share` prop on
  `DeckCardOverflow` (tile, desktop + phone header), `stranger` on the read-only list rows/tiles, `BasicsLine` tag.
  `src/app/decks/public-link-actions.ts` in the diff is a design stub that always refuses.
- Not drawn and still to build: the migration (`decks.public_token` text, nullable, unique), `publicToken` on the deck
  list/detail reads, the public loader under the public-reads guard, the real action (owner check, token shape check,
  unique collision = refusal), route `/d/[token]` with `robots: noindex` and the OG image route, not-found for a
  missing/withdrawn token, and two press-registry rows (select, deselect: Instant).
- The header mark in the mock reads `deck.publicToken`; in the build it should follow the optimistic token so the mark
  appears in the frame of the press.
- Deleting the deck removes the row, so the link ends; the account purge deletes decks.

Boards: Main, Owner, Page, Mark (.dc.html, art/p1-*.webp, art/p2-*.webp); rebuild per scratch-gen/HOW.md.
