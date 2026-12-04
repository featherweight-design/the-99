# Upload confirmation R1 · copy for /copy-review

US English, no em dashes. Keys in `src/lib/copy/import-review.ts` unless noted.

| Key | String | Where | Status |
|---|---|---|---|
| `summary.counting` (card-assignments.ts) | Counting the commanders you can build… | Receipt commanders box while counting | new |
| `summary.buildableUnknown` (card-assignments.ts) | See which commanders your cards can build | Receipt commanders box, count failed or zero | new |
| `summary.eyebrowFirst` (card-assignments.ts) | Collection added | Receipt step line, first import | new |
| `summary.ledeFirst` (card-assignments.ts) | Your collection is in. Here’s what it can build. | Receipt lede, first import | new |
| `review.titleFirst` | Review your collection | Desktop title, first upload | new |
| `review.stepFirst` | STEP 2 OF 2 | Desktop step line, first upload (was STEP 2 OF 3) | new |
| `review.firstFigure` | 1,890 cards to start your collection (1 card to start your collection) | First-upload summary, beside the figure | new |
| `review.reading` | Reading your file… | Status while the server reads: first-upload file line, choice lede line | new |
| `upload.preparing` | Comparing with your collection… | Status while the choice compares, in the lede’s line | shipped |
| `errors.unreadable` | We couldn’t read this file | Step title on a parse failure (period dropped as a title) | shipped |
| `errors.uploadFailedHead` | We couldn’t upload that file | Step title when the upload itself failed | new |
| `errors.noColumn.*` | This file has no Quantity column / The 99 needs a Name and a Quantity column… How to export, or paste the list instead. | Alert box | shipped |
| `errors.fromApp.*` | This looks like a Moxfield file. How to export from Moxfield | Alert box, when the header names an app | shipped |
| `errors.notUtf8Title` | This file isn’t a UTF-8 CSV | Alert box bold line (first half of shipped notUtf8) | new |
| `errors.notUtf8Body` | Export it as CSV (UTF-8), or paste the list instead. | Alert box body (second half of shipped notUtf8) | new |
| `errors.noCards.title` | No cards in this file | Alert box: file parsed to no card row | new |
| `errors.noCards.body` | Every row was empty or unreadable. Export your collection again, or paste the list instead. | Alert box body | new |
| `errors.uploadFailedTitle` | That upload didn’t finish | Alert box: network or timeout | new |
| `errors.uploadFailedBody` | Nothing in your collection changed. Check your connection and try again. | Alert box body | new |
| `errors.chooseAnother` | Choose another file | Alert box primary (ships on deck import) | shipped elsewhere |
| `firstRun.pasteList` | Paste a list | Alert box secondary | shipped |
| `upload.retry` | Try again | Alert box primary, upload failure | shipped |
