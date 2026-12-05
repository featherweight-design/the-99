# Guided build · addendum D8: a typed direction (R1, 2026-12-05)

A player types where the deck should go in their own words, for example "sharks and pirates", and it steers the guided build. Today only Help me choose reads typed text.

Canvas: https://claude.ai/artifact/JRPNtZ8mAztRUkQjGry4KD (boards here are its exports, unchanged).

**Status: R1 approved (LGTM, Hugh, 2026-12-04).** Copy review required before shipping.

**Parent:** `design/design_handoff_the99_guided_build/` (R1, approved 2026-11-20). Field from `design/design_handoff_the99_help_me_choose/` (*Anything else?*).

Every frame is the SHIPPED `GuidedSheet` and `GuidedRunDialog` built from main a637d46 with `scratch-gen/proposal.diff` applied, Amonkhet theme, shipped CSS. Fixture: Don Andres, the Renegade; deck "Don Andres"; strategies Pirates (9 back it), Theft (5), Treasure (4). Phone 390 x 844; desktop 1280 x 900, cropped to the 720 dialog.

## Locked (the brief)
- A typed direction steers the guided build. Phone sheet and 720 desktop dialog in the same pass.
- Reuse the shipped field, counter and limit styling from *Anything else?*.
- Out of scope: credit cost, the free build, the run's wait and refund states.

## Rulings

| # | Ruling | Board |
|---|---|---|
| C1 | **Where:** on the Strategy step, under the strategies. Not its own step (a fourth tracker cell and one more press) and not the confirm (Cards is about which cards it may use). The words answer the step's question, *Where should it go?* | Phone · Strategy, Desktop |
| C2 | **The field is *Anything else?* as shipped:** mono label `In your own words` + `optional`, the card-tag ⓘ, sunken `TaggedBox` with the `[[ ]]` key, `tag a card` and the `n / 800` counter, growing with the words; caption under it. Caps as Help me choose: 800 characters (`READ_WORDS_MAX_CHARS`), 3 tags (`READ_TAGS_MAX`). | Phone · Strategy |
| C3 | **Beside the strategy, never instead of it.** Shipped Strategy is ONE pick from up to three strategies the player's cards back. The pick stays required: `Next · Bracket` is off without one, words or not. The words steer which cards the sharpening picks inside it; where they disagree, the strategy wins. They add no theme (an unbacked direction cannot promise 12 sharpened cards). Caption: `Steers which cards the build picks inside {Strategy}. Where the two disagree, {Strategy} wins.` (no pick yet: `…inside the strategy you choose. Where the two disagree, the strategy wins.`) | Phone · Empty, Typed |
| C4 | **States.** Empty: placeholder `e.g. sharks and pirates, or steal what the table plays`, `0 / 800`, caption `--fg-faint`. Typed: accent edge (`accent="always"` while filled), the count, caption `--fg-muted`. At the cap: `800 / 800`; a keystroke or paste that would pass it is refused whole (the shared picker's `overCap`), so the box never holds more and the red over-cap frame cannot show. | Phone/Desktop · Empty, Typed, At the cap |
| C5 | **Pre-filled from Help me choose:** the words written in *Anything else?* open in the box, tags included, with the shipped `from your answers` mark beside the label. The mark stays while the words equal the carried ones and goes on the first edit, as the carried picks' marks do. No words there: the box opens empty. | Phone · From Help me choose |
| C6 | **A tagged card is wanted, not kept:** the build adds it if it fits the strategy and the bracket; it is never locked like the build-around card. The ⓘ: `Type [[ and the start of a card's name to tag it, or press [[ ]] to start one.` / `A tagged card is wanted, not kept: the build adds it if it fits the strategy and the bracket.` | Phone · Typed |
| C7 | **Confirm (Cards step) quotes the words** in Help me choose's `You wrote` block, 3 lines at most, with `Edit` back to Strategy (accessible name `Edit your words on the Strategy step`). Press stays `Build toward {Strategy}`; the tracker's Strategy cell shows the strategy alone. | Phone/Desktop · Cards step |
| C8 | **The run's wait:** `You wrote` under the picks line, 2 lines at most. | Phone/Desktop · Wait |
| C9 | **Ready:** Strategy, Bracket, Sharpened and To buy as shipped; a `You wrote` row spans the facts card under them (3 lines at most). It quotes the words and claims nothing about what they changed. Short: the same row. No words: Ready unchanged. | Phone · Ready, Short, Ready no words; Desktop · Ready |
| C10 | **Failed: the words survive.** Stored on the run with the other picks; `Try again` resends them; its line reads `2 credits · same picks and words` (no words: `2 credits · same picks`, as shipped). | Phone/Desktop · Failed |
| C11 | **Closing the sheet before confirm keeps the words** while the new-deck screen is open (the screen holds them; reopening Guided shows them). Leaving the screen drops them, like every other pick. | (behavior; no visible change) |
| C12 | **Desktop 720 dialog:** the same field, full width under the two-column strategy grid. With short words the whole step fits at 900 tall; longer words scroll inside the dialog as shipped. | Desktop |

## Gaps for engineering
- **E1** The words reach the upgrade prompt only through `playerText`, with `PLAYER_TEXT_SYSTEM_RULE` in its system prompt (AGENTS.md rule). `run.ts`'s "No player free text reaches the prompt" note changes. The prompt says the strategy outranks the words (C3).
- **E2** `guided_builds` gains a nullable `direction` column (the body, tags as `[[id|Name]]`); `GuidedState.direction` and `picksOfRun` carry it, so a retry resends it (C10).
- **E3** Tags resolve to catalog names server-side before the prompt, as Tuning's request does. A tagged card outside the pool is just words (C6).
- **E4** `CarryAnswers` takes the hand-off's words (`asked.words` on `/decks/new`); `CarryIn.direction` pre-fills the box (C5).
- **E5** The sheet needs a `[[` lookup over the catalog (the intake or Tuning notes search) passed as `searchCards`.
- **E6** 800 characters fit inside `UPGRADE_INPUT_CEILING_TOKENS`; the `tooBig` refusal stays.
- **E7** The new-deck screen (`CreatePreFilled`) holds the words and passes `direction` / `onDirection` to `GuidedSheet` (C11).

## Open for Hugh
1. Where words and strategy disagree, the strategy wins (drawn). Recommend keep.
2. The tracker's Strategy cell shows the strategy alone (drawn), not "Pirates + your words": cells truncate at 390. Recommend keep.
3. Cap 800 (Help me choose's) over Tuning's 500, so carried words always fit. Recommend 800.

## Not drawn (named)
- The `[[` tag list open: Help me choose's `CardTagList`, as shipped.
- The phone keyboard up over the sheet: the shipped visual-viewport frame.
- The refused start (`?guided=refused`): the deck page's line is unchanged and does not show the words.
- Deck tile and deck page run lines: unchanged, no words.
- The red over-cap frame: unreachable (C4).

## Files
`Main.dc.html` (calls, engineering, questions) · `Phone.dc.html` · `Desktop.dc.html` · `art/td-*.webp` · `STATES.md` · `typed-direction · copy strings.ts` (DRAFT) · `scratch-gen/` (proposal.diff over main a637d46 and the render scripts; reference only, never imported).
