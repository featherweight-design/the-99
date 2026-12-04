# Upload confirmation wait · R1b (approved 2026-12-04)

Hugh's ask (2026-12-04, design prompt 6): after a collection CSV upload the confirmation screen shows nothing while the
server counts; a first upload's title reads like a repeat upload; draw the failed-parse state. At review Hugh named the
main fix: the first-import receipt's commander count and See your commanders pop in with no loading state (B0).

Canvas: https://claude.ai/artifact/S8WJMzFMYMUxUbnJiCKa2Q

## How to read the boards
Every frame is the SHIPPED component server-rendered with the shipped CSS at 390 and 1300. BEFORE is main 781da6f; AFTER
is main with `scratch-gen/proposal.diff` applied in source, so anything not named here is exactly as shipped. Open a
`.dc.html` from disk (it loads `support.js`). `Main.dc.html` holds the calls, meaning changes, questions and the copy table.

## B0 · First-import receipt (the main fix) — /collection/replace/summary/[id]
- **R1** The commanders line draws with the receipt: the Suspense fallback is `<CommandersLineView count="counting" />`
  (was `null`). The box sits at its final size (min-height 41, `sm:min-w-[330px]`), with See your commanders beside it,
  live from the start.
- **R2** Counting: "Counting the commanders you can build…" in --fg-muted, the box at a quieter accent wash, and the card
  search's 2px sweep (`anim-search-progress`, 38% fill) along the box's foot, as the credits return band runs it. The count
  replaces the text in place.
- **R3** A failed read or zero count keeps the box (neutral --surface) reading "See which commanders your cards can build",
  with the button. It no longer vanishes.
- **R4** First import (`totalBefore === 0`, not a Sync): step line "Collection added", lede "Your collection is in.
  Here's what it can build." (only when nothing to report), and no "N cards differ from the old list". Repeat uploads unchanged.

## B1 · Loading on the step after the pick
- **C1** On pick the next step draws at once from the filename: a first upload's review, a repeat upload's choice. Replaces
  the dropzone's "Uploading…" wait and the crown "Comparing with your collection…" LoadingScreen.
- **C2** Progress = the card search's 2px bar along the step body's top edge (`ProgressEdge`). Still under reduced motion.
- **C3** Status sits where its answer lands: first upload, the summary panel's file line ("Reading your file…"); choice,
  the lede's line ("Reading your file…" → shipped "Comparing with your collection…" → shipped lede).
- **C4** Skeletons: `BAR` + `anim-skeleton` in the landed shapes (first-upload figure, two issue boxes × two rows, the
  bar's sentence; each choice card's figure and the step line's row count).
- **C5** Cancel live throughout; choice cards pickable; Continue held until the figures land.

## B2 · First upload vs repeat
- **C6** First upload review: desktop title "Review your collection", step "STEP 2 OF 2", summary = the R2 Replace summary's
  top half: "1,890 cards to start your collection" + the file line. Issue boxes, issues foot, bar, Continue to import and the
  phone header "Review import" unchanged.
- **C7** Repeat upload unchanged (choice, then Review before you replace R2).

## B3 · Failed parse
- **C8** Fails in place on the step that opened: title "We couldn't read this file" (shipped `unreadable`; a network failure
  "We couldn't upload that file"); one alert box = the shipped no-column alert (danger wash): bold reason, body, then
  Choose another file (primary) + Paste a list; a failed upload offers Try again. Foot keeps Cancel; Continue held.
  Reasons: no Name / Quantity column (with the from-app line), not UTF-8, no cards in the file, upload didn't finish.

## Answered questions (Hugh approved 2026-12-04 with the recommendations)
- Q1 The first-run card (Home step 1) embeds the flow with no header: it takes the same reading body and failure box.
- Q2 A failed upload's double "failed" (title + box line): left to /copy-review, recommendation is to cut the box's bold line.

## Source
`scratch-gen/proposal.diff` is the whole source change against main 781da6f: new `upload-reading.tsx` (ProgressEdge, Bar,
ReadFailedBox, FirstReviewReading), `UploadChoice` `reading` prop, `ReviewScreen` `FirstSummary`, `CommandersLineView`
states, `ArrivalsSummary` `first`, copy in `import-review.ts` and `card-assignments.ts`. Reference for the build, not code
to apply blindly. `scratch-gen/README.md` is the render recipe. Copy for `/copy-review`: `COPY.md`.
