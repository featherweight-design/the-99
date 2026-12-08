# Collection export, PR 2: the UI

Handoff: `design/design_handoff_the99_collection_export/` (R5, approved by Hugh 2026-12-08). READINESS: Yellow (design-side draft) and the independent audit, also Yellow, with every gap lane-resolvable (no Design round). This plan is the lane's reading of both, and where they leave a gap it records the call.

PR 1 (#3794, merged) shipped the backend: `GET /api/collection/export` (streamed, signed-in, 10 per hour, `private, no-store`), `src/lib/collection/export-csv.ts`, `export-read.ts`, and a press-registry stub row. This plan covers PR 2, the only UI PR. No migration, no feature switch (Hugh's standing rule: ride none), no import change.

## PR boundaries

One PR if it stays under ~20 files and ~800 lines; the expected list is 16 files. If it runs long, it splits at one seam, named now so nothing is decided mid-build:

- **PR 2a, the desktop door and the dialog:** `collection-export-dialog.tsx`, `export-icon.tsx`, `collection-export.ts` (copy), the head's Export button, `stats.tokens` through the layout and `refreshCollectionHeader`, the token-only page gate, the press-registry row, `probe:export-busy` at 1300.
- **PR 2b, the phone ⋯:** `collection-cards-menu.tsx`, the `FilterBar` `menu` slot, `browser.tsx` counts, the probe's 390 and 360 cells.

Neither half is stacked on the other: 2b opens only after 2a merges.

## What the PR ships

| File | Change |
| --- | --- |
| `src/components/collection/collection-export-dialog.tsx` | New. The deck Export dialog's chrome (`useDialogA11y`, inert page, 560 px modal at md, bottom sheet on the phone). Counts, the file's columns, a Type line, one press: Download CSV. |
| `src/components/collection/collection-cards-menu.tsx` | New. The phone ⋯ (`DeckMenuSheet`, `SHEET_ROW`): Update collection, Export collection. `md:hidden`. |
| `src/components/collection/export-icon.tsx` | New. The deck Export's download mark. |
| `src/lib/copy/collection-export.ts` | New. Every string, DRAFT for `/copy-review`, no em dashes, US English. |
| `src/components/collection/collection-place-head.tsx` | Update, Export, Add cards at md+. Export gates on `totalCards + tokens > 0` (below). |
| `src/components/collection/filter-bar.tsx`, `browser.tsx` | `menu` slot in the compact toolbar; the ⋯ is passed its counts from the loaded rows. |
| `src/app/collection/(list)/layout.tsx`, `src/app/collection/actions.ts`, `src/lib/home/summary.ts` | `stats.tokens` (copies, via `heldTokenTotals`) on the first read and on `refreshCollectionHeader`. A new cached `getHeldTokenCopies`, so `getCollectionStats` and its other callers (Home) do not pay for it. |
| `src/app/collection/(list)/page.tsx` | The empty branch also needs a token-only collection: see Gaps, G6. |
| `src/lib/collection/export-client.ts` | New. The fetch-and-save helper (below), so the dialog stays a view. |
| `scripts/probe-export-busy.mjs`, `package.json`, `docs/probes.md` | New probe and its catalogue entry. |
| `docs/agents/press-registry.md` | The stub row becomes real. |
| tests | Dialog, cards menu, head gate, client helper, layout/refresh stats. |

## Decisions the audit asked this plan to make

### The token-only gate (audit gap 3)

`collection-place-head.tsx:210` gates every head button on `hasCollection = stats.totalCards > 0`. A player holding only tokens has `totalCards = 0`, so no Update, Export or Add cards.

- **Export's gate** is `stats.totalCards + stats.tokens > 0`. Update and Add cards keep their own gate: they are about cards, and changing them is not this feature.
- The page has the same hole one level down. `src/app/collection/(list)/page.tsx:158` draws the empty page when `stats.uniqueCards === 0`, and `getCollectionStats` counts `collection_items` only. A token-only reader therefore gets the empty page, with no `CollectionBrowser`, no phone ⋯, and no way to see the tokens they hold. The README's G6 asks exactly for this check. The call: the empty branch tests the rows the page already loaded (`cards.length === 0`, tokens ride that list as `kind: "token"`), so a reader with tokens and no cards gets the browser. This is a behaviour change on the page for token-only readers, found by reading the file, and it is the only way G6's door can exist. It is called out in the PR body, and it ships with a test that a token-only collection renders the browser.
- The head's stats strip and the History/Sets tab gates keep reading cards. A token-only reader's Sets tab staying hidden is shipped behaviour and not touched.

### The client's refusal rule (audit gap 2)

The route answers a signed-out request with a JSON 401, but `src/proxy.ts` gates `/api` and an expired session can still be answered with an HTML sign-in page. The client therefore treats a press as **saved only when all of these hold**, and anything else is refused:

1. `response.ok`;
2. `Content-Type` starts with `text/csv`;
3. `await response.blob()` resolves (a stream that errored mid-file rejects it, which is what PR 1's `controller.error` is for);
4. the blob is non-empty.

A refusal draws one `MutationError` under the Download press, inside the dialog (W1), cleared by the next press. A 429 (`src/lib/rate/refuse.ts`) reads as the same line, whose copy says to try again. No toast. The helper lives in `src/lib/collection/export-client.ts` so the rule has a unit test (HTML 200, JSON 401, 429, a blob that rejects, an empty body, and the clean case).

### Close while busy (audit gap 7)

The dialog owns an `AbortController`. Closing the dialog (✕, Esc, backdrop) while the press is busy aborts the fetch and draws nothing: no toast, no saved line, no file. The reader asked to leave. The abort is not a refusal, so no error is reported to Sentry.

### The Add and Sync double (audit gap 5)

The file re-uploads to the same counts in **Replace** mode only; Add mode adds the file's counts to the collection's, and Sync would too. The dialog copy must not say "upload it back" without the mode. Draft line (for `/copy-review`): the file "uploads back with Update collection, in Replace mode." No other mode is named. The Type column's line says the upload ignores it. This is a copy decision and ships as a DRAFT string; no UI is drawn differently.

### Hand-edited counts and unmarked tokens (audit scope)

The file carries effective counts. A token the player has unmarked (hand zero) is not in the file, so if an old upload file still lists it, the next Replace upload brings it back. That is the shipped behaviour of the upload layer, not an export defect, and the dialog does not explain it.

### Skipped tokens

PR 1's route sets `X-Export-Skipped-Tokens` when a held token could not be given a printing id. The client reads it after a clean save and, when it is above zero, draws one line under the Saved line naming the count ("N tokens could not be exported."). The README draws no such state, so this follows the nearest drawn pattern (the Saved line's `role=status` row) and is recorded as a 🔸 row in `## Design review`. If Design disagrees later it is a copy-and-placement change only.

### Press class

Download CSV is a **Waits** press (the README's X4 and the audit agree; the file is the server's answer). The press acknowledges within one frame with `BusyEdge`, keeps its label, and takes `aria-busy` and `aria-disabled` (never native `disabled`); a second press is ignored. Past 2 s the dialog adds "A big collection takes a few seconds." (`role=status`). Nothing is dimmed anywhere: no opacity below 1 on any waiting state, per the pending pattern (Hugh, 2026-12-08). The probe asserts it.

The registry row changes from "not measured" to the measured p95 below. If that p95 is over 1 s the class becomes Heavy by latency, which changes no drawing (X3 already covers the long wait).

### Staging p95

Measured read-only on staging on 2026-12-08, through the Neon read-only compute. Staging's busiest account holds **3,684 collection rows** (4,925 copies); the next holds 3,393; no staging account is near the 18,000 rows the handoff names. So the 18k figure cannot be measured on staging and is **not estimated here**. The execution time of the card page query was also not measured: the Neon guard refuses `EXPLAIN ANALYZE` on staging, and a plain SELECT carries no timing.

What the PR does instead, stated now so nobody reads a number that is not there: the probe reports the route's own time-to-last-byte for the audit account at 1300 and 390 against the dev server, and the registry row records "not measured at 18k; staging's largest is 3.7k rows" with the probe's figure. At 18k rows the card read is nine 2,000-row keyset pages of one indexed join; how long that takes is exactly what is unmeasured. If Hugh wants a real 18k number, it needs a scratch branch seeded to 18k rows (0.25 CU, created and deleted by the lane); that is a follow-up the lane will not start unasked.

## Route by viewport inventory

Widths: phone 390 (and 360 for the toolbar fit), desktop 1300. Every cell is ticked at close-out against the running app, not the diff. Cells marked "—" do not exist at that width.

| Route / surface | 390px | 1300px | Shares with |
| --- | --- | --- | --- |
| `/collection` Cards, rest (head Update · Export · Add cards at md; ⋯ at the end of the toolbar below md) | ☐ | ☐ | origin |
| `/collection` Cards, phone ⋯ sheet open (head "Your collection", two rows) | ☐ | — | `DeckMenuSheet` (`deck-menu-sheet.tsx`) |
| Export collection dialog, open (counts, columns, Type line, Download CSV) | ☐ | ☐ | `ExportDialog` chrome (`export-dialog.tsx`) |
| Export dialog opened from the ⋯ with a filter or search on (adds "Your filters don't change the file.") | ☐ | — | origin |
| Download pressed, busy edge, label kept | ☐ | ☐ | `BusyEdge` |
| Download pressed past 2 s ("A big collection takes a few seconds.") | ☐ | ☐ | origin |
| Saved ("Saved the-99-collection-{date}.csv to your downloads.") | ☐ | ☐ | origin |
| Refused (`MutationError` under the press) | ☐ | ☐ | `MutationError` (`decks/mutation-error.tsx`) |
| `/collection` Cards, token-only collection (browser renders, head Export shows, ⋯ shows) | ☐ | ☐ | origin |
| `/collection` empty collection (no head buttons, no toolbar, no door: X7) | ☐ | ☐ | shipped empty page |
| `/collection` Sets, Proxies, History, Wishlist (no ⋯, no Export: Q1) | ☐ | ☐ | shipped tabs |
| Cards toolbar at 360 (row B fits Filters, Sort, count and ⋯) | ☐ (360) | — | `FilterBar` compact form |

**Sameness checks** (feature-acceptance artifact 3). Import equality: the dialog imports `useDialogA11y` and `inertPage` from `a11y/`, `BusyEdge` and `MutationError`, `DeckMenuSheet` and `SHEET_ROW`, and `TOUCH_HIT`; the phone ⋯ and the head Export both mount the one `CollectionExportDialog`. Marker presence: `collection-export` (head Export), `collection-cards-menu` (the ⋯), `collection-export-phone` (its row), plus `collection-export-dialog` on the dialog. The inventory JSON (`docs/superpowers/inventories/collection-export.json`) and the contact sheet ship in the UI PR, against `pnpm dev` before the PR opens.

## Tests and probes

- **Unit and component tests:** the client helper's refusal table above; the dialog (busy, slow line at 2 s, saved, refused, abort on close, the skipped-token line); the head's gate for cards-only, tokens-only, both, neither; the ⋯ rows and the filter note; layout and `refreshCollectionHeader` carrying `stats.tokens`; the page rendering the browser for a token-only collection.
- **`pnpm probe:export-busy`** (`scripts/probe-export-busy.mjs`): read-only, so it runs on `local-dev` with the audit account and never writes. At 390x844 and 1300x900 it holds the export reply 2 s (`page.route`) and asserts the Download press draws `[data-busy-edge]` and `aria-busy="true"` within two frames, keeps its label, is not natively disabled, has computed opacity 1 at rest and while busy, and that a second press sends no second request; past 2 s the slow line shows; the saved line follows. Refused paths: a 401 JSON, a 200 `text/html` sign-in page, and an aborted body each draw the one refusal line, show no toast, and leave the file unsaved. Closing while busy aborts the request and draws nothing. Mutation: drop `<BusyEdge>` from the dialog, and add native `disabled`; the busy and opacity checks must fail with `--expect-fail`. Recorded in the PR body under `## Probes` and in `docs/probes.md`.
- **No browser proof yet.** PR 1 shipped a route with no browser surface. Every UI claim above has no browser evidence until PR 2's probe and contact sheet run.

## Review path

PR 2 is a UI PR with a client fetch, not a route or schema change. It gets the Claude review (`caveman:cavecrew-reviewer` with the addendum), a `## Design review` table, the contact sheet at 390 and 1300, `design-review` before `gh pr create`, and `feature-acceptance` at the PR and again at feature close. The §10b pre-open review runs before the PR opens.

## Out of scope

Token scan work and scan surfaces, token CSV export from the token manager (PR 8), the pending-pattern sweep, filter chassis, life tracker. `MutationError` stays in `src/components/decks/` unless a file this PR already edits makes the move to `ui/` free (error-placement R1 wants it there; it is not worth a separate diff here).
