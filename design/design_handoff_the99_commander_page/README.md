# Commander page refresh (approved R2, 2026-12-19)

The Commander page (`/commanders/[slug]`) had its main pass on Sep 15. This round brings it up to today's patterns:
- deck boxes and their heads, keys and accent links;
- the pending pattern (unavailable dims, no dashed outlines);
- the held-copy rule's capacity chips;
- the Start a deck door into New deck.

It is step 3 of the pre-launch plan. Hugh approved R2 on 2026-12-19 ("This all LGTM").

Boards:
- `R2.dc.html` is the approved round. Read it first.
- `Main.dc.html`, `Phone.dc.html` and `Picks.dc.html` are R1. Where R1 and R2 differ, R2 wins: C1–C4 replace R1's H1–H3 and D1.

Art is in `art/`: `c2-*` is R2, `c1-*` is R1, and `c1-base-*` is the page today. Canvas: https://claude.ai/artifact/Nb8PzFEbkT1rckRuJpXsbM
- Every frame is the real page, rendered from main `86d3a40`.
- The fixture is Thranduil, the Elvenking. The reader's Elves deck holds 11 of the cards. Prices are real Scryfall prices.
- `proposal.diff` is the render sketch against `86d3a40`. It is close to buildable, but it has no tests, and `loadSelectedPicks` does not yet load availability (the fixture supplies it).

## Calls (approved)

### Boxes and patterns (R1, stand as drawn)
- **K1 Every section is a deck box.** Fit, Why this commander, Role coverage and EDHREC synergy each take the `DeckBox` / `DeckBoxBand` head: ◆ title, with a mono count in accent. This is the head Your deck, Decks › Stats and Collection use. The Sep 15 display headings and the cards nested inside cards go.
- **K2 Fit.**
  - The rank moves to the band's aside: *Rank #4*, *Best in your pool*, or *Not ranked while hidden*.
  - The score, bar and legend are unchanged.
  - *What these mean* is the accent underline link (`min-h-[44px] text-[13px] text-[color:var(--accent-text)] underline underline-offset-2 md:min-h-[30px]`), not a dashed pill.
  - On the phone, the art band's *RANK 4* kicker stays (Q2).
- **K3 The Pool folds into Why this commander.** The Pool's heading and caption go. The pool becomes the Why box's `DeckBoxFoot`: *412 cards you own fit Sultai.*
- **K4 Role coverage.**
  - One box, with the head *Role coverage* and the count *18 owned*.
  - Sort is the app's `OrderMenu` pill, *Sort · Most played ▾*, the same as Decks › Stats and Consider. It sits in the band's aside from `md:` up, and is the first line of the box body on the phone. The menu anchors right on desktop and left on the phone.
  - The four roles are Your deck's diamond group heads inside the box (`DecklistGroupHeader` look: diamond, display font, accent mono count). They are not boxes of their own.
  - The chips (desktop) and rows (phone) are unchanged.
- **K5 EDHREC synergy.**
  - The owned figure sits flat in the box, with no inner card.
  - A card-type facet with 0 cards is unavailable: native `disabled` at 0.5 (`SegmentedSwitch` gains `Segment.disabled`). A chosen segment is never disabled.
  - The key stays in its key box.
- **K6 No dashed outlines left on the page.** *Show all 8*, *Show all 17 Creatures* and *What these mean* all become the accent underline link.
- **P1 Desktop identity pips.** The hand-drawn circles under the card become `IdentityPips` (size 12), as on the phone band and every deck surface.

### Capacity chips (R2, replaces R1 H1–H3 and D1)
- **C1 Capacity chips only, with no deck names.** *none free*, *short 1*, *in a draft* and the rest read as they do on every other card list (`AvailabilityMarker nameless`). Where a copy sits is on card details. No row on this page names a deck.
- **C2 One chip per synergy row, in its own right-hand column before the +.**
  - A card you own shows its capacity chip. A card you don't own shows its buy tag.
  - The column is the existing 88px `AvailabilitySlot` (right-aligned), now drawn at every width. Before, the phone drew the chip in the meta line.
  - The line under the name keeps only *+pts · edhrec N%*, so no phone row wraps to a third line.
  - Desktop keeps its columns at the original widths (150 type / 88 slot).
  - No held copy shows a second-copy price on this page.
- **C3 The picks line is unchanged:** *Your 4 go into the new deck. 1 you don't own yet.*
- **C4 New deck.**
  - An owned pick's tile shows its capacity chip under the name, where an unowned pick shows *not owned*: `AvailabilityMarker nameless spoken={false}`, only when `drawsMarker` says so.
  - `SelectedPick` gains `availability?: AvailabilitySummary | null`, and `loadSelectedPicks` loads it (`loadAvailability` for the owned pick ids).
  - Start a deck → and the three build options (Free build, Guided build, Just the commander) are unchanged. Every option keeps the picks.

## Questions (answered)
- **Q1 Price on held Role coverage cards:** no. After C1, no held copy shows a price anywhere on this page.
- **Q2 Rank in the Fit head:** yes, as drawn. The phone band's kicker stays.

## Decisions (locked)
- **No deck names on this page (C1, C4).** This departs from held-copy rule H6 ("a held copy names its deck") on purpose. Hugh's R1 note, 2026-12-19: "I don't think we need to show the deck name next to 'none free' or other capacity chips. There isn't enough space. If a user wants to see where the card is, they can open the card details." On D1 he added: "There's a chance for a card to be allocated to several decks, not just one. In these screens, we're considering the minimal state." H6 still holds where it was drawn: Shopping groups, tooltips, and the guided Ready line (`design_handoff_the99_held_copies`). The build PR adds this exception to `docs/agents/held-copies.md`.
- **No second-copy price on this page (C2).** The page is a hand-picked list, not a builder. H8 lets a hand-picked list show a held copy, but never select it by default, and nothing here selects one for the player. The buy price stays on unowned cards only.

## Copy
| Key | String |
|---|---|
| `commandersCopy.pool.foot(n, identity)` | *{n} cards you own fit {identity}.* (n with thousands separator; *card* when n is 1) |
| `commandersCopy.synergy.heading` | *EDHREC synergy* (was *EDHREC Synergy*) |
| `commandersCopy.synergy.count(n)` | *{n} cards* |
| `recommendationsCopy.coverage.title` | *Role coverage* (was *Role Coverage*) |
| `recommendationsCopy.coverage.count(n)` | *{n} owned* |
| Show all link (coverage) | *Show all {n}* |

## Surfaces
- `src/components/commanders/detail.tsx`: Fit as a `DeckBox`; The Pool removed; Why foot; synergy wrapper box; desktop `IdentityPips`.
- `why-section.tsx` (box and foot), `coverage-section.tsx` (box, sort pill, group heads), `coverage-chip.tsx` (link), `fit-legend.tsx` (link), `synergy-panel.tsx` (flat figure, link), `synergy-row.tsx` (C2 slot at every width), `facet-strip.tsx` (zero facet disabled).
- `src/components/ui/segmented-switch.tsx`: `Segment.disabled`.
- `src/components/decks/build-choice.tsx`, `src/lib/decks/selected-picks.ts`: C4.
- Copy in `src/lib/copy/commanders.ts` and `recommendations.ts`.
