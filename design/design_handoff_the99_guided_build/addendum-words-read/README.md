# Guided build · addendum D9: your words, read back as chips (R1b, 2026-12-20)

Guided build v2 plan, decision 9: before any credits are spent, a small call reads *In your own words* back as chips the player can remove. Hard limits become code filters; softer asks steer the model.

Canvas: https://claude.ai/artifact/1onYfu7HqkHMzbybKd7Ven (boards here are its exports; art is local).

**Status: R1b approved (LGTM, Hugh, 2026-12-20).** Q1 and Q2 taken as recommended. Copy review required before shipping.

**Parent:** `design/design_handoff_the99_guided_build/` and its `addendum-typed-direction/` (D8, the words field). Chip: `FilterChipPill` (`src/components/ui/filter-chassis.tsx`). Waits: `PendingMark`, unavailable press, `MutationError` look.

Every frame is the SHIPPED `GuidedSheet` built from main 3706d2fa with `scratch-gen/proposal.diff` applied, Kamigawa theme, shipped CSS. Fixture: Brago, King Eternal; strategies Blink (28), Artifacts (19), Control (14); bracket 3; Buy some cards. The set-limit frames use an Aang deck with the same fixture strategies. Phone 390 x 844, scrolled to the foot of the Cards step; desktop 1300 x 900, cropped to the 720 dialog.

## Rulings

| # | Ruling | Board |
|---|---|---|
| C1 | **The read goes out when the player leaves the Strategy step.** `Next · Bracket` sends it in the background, only when the trimmed words changed since the last read. Nothing waits on it there. One small Haiku call (about 1 to 2 s, 10 s limit). | (behavior) |
| C2 | **Chips sit in *You wrote* on the Cards step,** under a hairline and the head *We read it as*. One place, right above the press that spends credits. The Strategy step's field does not change. | Phone/Desktop · Chips shown |
| C3 | **Two rows: Must and Leans toward.** Must = hard rules code holds the build to (`sets`, `keep`, `avoid`). Leans toward = soft asks the model steers by (`theme`, `lands` fewer/more, `style`, `want`). Code writes each label from its rule; only theme and style text is the model's (about 32 characters). At most 6 chips (`WORDS_CHIPS_MAX`); the rest of the words still reach the model as soft text. A row with no chips is not drawn. | Phone/Desktop · Chips shown, A set limit |
| C4 | **Each chip is the filter chip** (`FilterChipPill`): mono 11px, × on the right with its 44px hit. The ×'s name is `Remove {label}` (new optional `FilterChip.removeAria`; *Remove filter:* is wrong here). Removing is Instant and local. | Phone · Chips shown |
| C5 | **A removed chip can come back:** `Removed: {labels} · Put back` under the rows until the sheet closes. Put back restores every removed chip. The words are not edited; removed chips reach the prompt as *ignore this ask*. All removed: the rows go, the Removed line stays. | Phone/Desktop · A chip removed |
| C6 | **Reading:** a section wait, `PendingMark` (crown) + `Reading your words…`. The confirm press is unavailable (its shipped disabled look) and the foot line reads `Reading your words first.` instead of the credits line, so nothing is paid for before the chips are seen. It returns by itself when the read lands. | Phone/Desktop · Reading |
| C7 | **Nothing to hold:** `Nothing here to hold the build to. Your words still steer its picks.` No chips; press live. | Phone/Desktop · Nothing understood |
| C8 | **Read failed:** the error line in `--warning` (`We couldn’t read your words back.`) with **Try again** beside it, and `You can still build: your words steer its picks, with no musts held.` under it. Press live. Try again is a Waits press: the block goes back to Reading. | Phone/Desktop · Read failed |
| C9 | **Past the day's read limit:** as C8, reading `We’ve read back all the words we can for today.`, no Try again. The words go in as soft text only. | Phone/Desktop · Past the day's limit |
| C10 | **The caption under the box follows decision 5** (words win on card choice): `Steers which cards the build picks. Your bracket and budget still hold, and you’ll see what we read before you build.` | Phone/Desktop · Typed |
| C11 | **Edit** on *You wrote* goes back to Strategy as shipped. Changed words are read again on Next; removed ids reset. | (behavior) |
| C12 | **One shared piece:** `WordsReadBack` takes no guided-only props. Suggested Changes and Upgrade this precon place it above their own run press later. | — |
| C13 | **R1b, three looks for three levels:** *You wrote* keeps the mono caps label; *We read it as* is 14px sans semibold `--fg`, 12px above the hairline gap; *Must* / *Leans toward* are 12px sans medium `--fg-muted`, sentence case (on desktop a 104px label column; on the phone above the chips). | All Cards-step frames |

## Answered questions
- **Q1** Chips show on the Cards step only. (Recommended; approved.)
- **Q2** The Ready line naming cards from outside a set limit (`3 cards from outside Avatar sets`) belongs to the Phase 5 Ready pass. (Recommended; approved.)

## Gaps for engineering (agreed with the guided build v2 thread)
- **E1** `src/lib/words/rules.ts` (client-safe): `WordsRule`, `WordsChip {id, hard, rule, label}`, `WordsRead {wordsKey, chips}`, `WORDS_CHIPS_MAX`, `labelOf`, `resolveReading`, `liveChips`. `src/lib/words/state.ts` (client-safe): `WordsReadState` = idle | reading | read {read, removed} | failed | skipped. `src/lib/words/read.ts` is server-only (`readWords`).
- **E2** The create's picks gain `words: {text, read, removed}`. Before credits are reserved, the server reads again if `wordsKey` doesn't match the words sent. Words still go through `playerText`.
- **E3** Code drops keep/avoid/want cards that are off identity or not legal before chips are drawn. A tagged card reads as want unless the words say keep, must or never cut.
- **E4** The read replaces the note-to-themes call and keeps its gate (`noteCallAllowed`) plus a per-player `words-read` bucket. Free to the player. `limit` → C9; `failed`/`off` → C8 (off: no Try again is fine too); `empty` → idle.
- **E5** Press registry: chip × and Put back Instant (local); Try again Waits; the confirm press's unavailable-while-reading state is new (C6).
