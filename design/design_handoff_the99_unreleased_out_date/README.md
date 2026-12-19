# Handoff: preview cards say when they come out (R1, 2026-12-19)

Status: **approved by Hugh 2026-12-19 ("This LGTM.")**. Canvas: https://claude.ai/artifact/Rmpt6E6CibDKAxAhAsMd9L
(boards Main, Details, Public). Every frame is rendered from main a3b2949b plus `scratch-gen/proposal.diff`, at phone 390
and desktop 1300. `art/before.png` is Hugh's report screenshot from before #3965.

## Why

Scryfall reads every previewed card `not_legal` in Commander until its street date, so an announced precon's new
commander (Gargantos, the Endbringer, MDC #399, out Apr 9, 2027) drew the banned "!" and "Not legal in Commander".
PR #3965 added `cards.unreleased` and took the mark off such cards everywhere, which left card details with no line at
all and the public card page saying "Commander: Not legal". Hugh chose to say when the card comes out instead.

## Decision log

### Locked (Hugh)
- L1 "Add 'Out {date}'" (decision card, 2026-12-19): card details and the public card page say when a preview card comes out.
- L2 Match existing patterns; phone and desktop ship together.

### Calls
- O1 Card details: a card with `unreleased` draws **Out {date} · {countdown}** in the slot under the type line where
  "! Not legal in Commander" goes for a banned card. `--fg-muted`, 13px phone / 14px desktop, 8/10px under the type
  line, no mark. A banned card keeps its line; the two never show together (`unreleased` is never banned).
- O2 Words are the Announced row's on Precons: `preconsCopy.upcoming.when(preconDate(d), preconsCopy.upcoming.until(countdown(d, today)))`,
  e.g. `Out Apr 9, 2027 · in 4 months` (`in N days` up to 60, `tomorrow`). New copy: `deckNoticesCopy.card.out(when)`.
- O3 Public card page: the Commander fact reads **Out {date}** (`publicPagesCopy.card.out`, `preconDate`) in place of
  "Not legal". No countdown: the page is cached and shared, so a count would go stale.
- O4 The date is the earliest `sets.released_at` among the card's printings, read only when `cards.unreleased`: card
  details in `fitsGate` (one subquery on the read it already makes) as `BrowseCard.outOn`; the public card in
  `loadPublicCard` as `PublicCard.outOn`. No date (sets undated) or a date not ahead: no line, as today.
- O5 Once the card is out, the next card ingest clears `unreleased`; the line goes and the card reads legal, or "! Not
  legal" if it was banned on arrival.

## Files
- `Main.dc.html`, `Details.dc.html`, `Public.dc.html`, `canvas.json`, `support.js`: the canvas.
- `art/od-{base,prop}-{det,pub}-{390,1300}.webp`: base = main, prop = proposal.
- `scratch-gen/`: `proposal.diff` (vs main a3b2949b src), `entry.tsx` (early decklist + public card fixtures), specs.
