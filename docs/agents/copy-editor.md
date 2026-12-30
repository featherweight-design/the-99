# On-page copy editor

An admin on staging turns on an edit mode, clicks any piece of text in the app, rewrites it, batches the edits and presses **Open pull request**. The result is the same PR the copy sheet makes (`copy:import` is the only commit path; see [copy-sheet.md](copy-sheet.md)). Design: `design/design_handoff_the99_copy_editor/` (its READINESS verdict was Yellow; the nine gaps were resolved from the nearest drawn pattern and are 🔸 rows in each PR's design-review table).

## The gate (server-side, every route and the door)

`src/lib/copy-editor/gate.ts`, `copyEditorOpen(userId)`. Three legs, all required, any one failing is a bare 404:

1. the user is on the admin allowlist (`isAdmin`),
2. `ADMIN_ENV_LABEL` reads `staging`,
3. `VERCEL_PROJECT_PRODUCTION_URL === "staging.the-99.dev"` (`staging-host.ts`).

Leg 3 is an allowlist, never "not production": staging's own deployment reports `VERCEL_ENV=production`, so a not-production test shuts the editor on staging itself (shipped that way once, fixed in #3313). The variable is a Vercel system variable per project (its shortest production domain, only while system variables are exposed). A shorter alias on the staging project, or system variables turned off, shuts the editor silently; change `STAGING_HOST` to match. A local dev server sets it by hand. No feature switch: the gate is the switch.

## Data

- Rows come from `pnpm copy:rows` (`scripts/copy-editor-rows.mts`), run before `next build` and `predev`, written to `.generated/copy-rows.json` and served by `GET /api/copy-edit/rows`. The build step skips only when the deployment is production AND not the staging project.
- The browser therefore knows the text as deployed, not main. Each edit carries `from` (the deployed text); the submit route compares it with main and answers `409 {error:"stale", keys}` for lines that changed since.
- A submission the parser refuses answers `400 {error:"bad-edits", message, keys}`: `message` is one of `parseSubmission`'s fixed phrases and `keys` the edit it names. The tray shows it (`failed.invalid`) and marks that row. An emptied line is refused by `problems()` in the editor, so the parser's 400 for it is a backstop. The route reports a refused edit list and a 502 to Sentry (`copy-edit-submit-bad-edits`, `copy-edit-submit-dispatch`); a malformed JSON body (`bad-json`, never sent by the editor) is refused unreported, and the client reports any other unplanned status once per page (`captureClientError`), but not a 400, which the route already reported. It was invisible before: a 400 showed the generic "unavailable" toast and nothing reported.
- **Matching** (`src/lib/copy-editor/match.ts`): exact text first, then templates. Beside a whole line that matches word for word, a template is offered only when its fixed words are at least half the line's letters, so `{a} and {b}` does not ask about every sentence with an "and". A template needs `MIN_LITERAL` (3) LETTERS of fixed text, so a template whose only words are one or two letters (`{h1} of {h2}`, `in {deck}`) is not matched either, a known cost: that rendered line gets no outline (its row is still editable in the copy sheet), and `{h1} · {h2}` or `{question}. {date}, {tail}.` never match page text (150 rows were that shape; they claimed any line with a dot or comma). The scan (`scan.ts`) tries the parts of an element that mixes text with child elements (a bold lead plus a body) before accepting a whole-text template fit, so each part keeps its own row. `node scripts/probe-copy-editor-steps.mjs` presses the landing's step parts (injected into `/decks`: the landing is signed-out, the editor admin-only) and reads the key the tag shows.
- **Pieces of a line.** A plural, an optional clause or a helper's words have rows of their own (copy-sheet.md, the second pass). A piece carries `part` and is offered only when no whole line fits as well, so "1 card" does not ask which of twenty lines it is; it is edited in the line's own editor, as one of its variations. Every row of a line with more than one is `kind: "branch"`.
- **Edge spaces.** A clause the code joins to the one before it starts with a space the field does not show. The editor puts today's edge spaces back on save (`settled`), and `problems()` refuses only a changed one. Today's own words are never refused, so one variation that breaks a newer rule does not block the others.
- A mark drawn beside a label (`+ Add`, `More ›`) is dropped when the text as drawn has no row (`MARKS`, `match.ts`).
- Data text (card names, theme names) is not copy and gets no marker. A field's placeholder is targetable (an empty field is outlined as a whole, and the editor shows the placeholder as the visible text); the other hidden text (aria-label, title, alt, a button's value) is not targetable on the page: All lines reaches it.
- Edits live in `localStorage` (`the99.copyEdits`); words typed and not yet added live in `the99.copyDrafts` as they are typed, so ✕, Escape, a press outside or a reload never loses them and the line reopens on them (Add, Remove edit and Cancel let them go; a draft is not submitted); the submission record in `the99.copySubmitted` so a reload keeps following the PR.

## Fill-ins

A `{name}` in a field is a chip (`fill-field.tsx`): drag moves it, its ✕ or Backspace/Delete beside it removes it. The rule is the copy sheet's (see copy-sheet.md, Fill-ins): any fill-in may be dropped, an unknown one is refused, in the editor, the submit route and the import alike. Rows carry `fills`; a row without it (an older rows file) falls back to its placeholders. The insert engine is built and held: `unusedFills(row, text)` lists what a line could add back and `FillFieldHandle.insertFill(name)` puts a chip at the caret, but no control shows them yet.

## Rules: one set

Client checks call `problems()`, `wordCap`, `wordCount` from `src/lib/copy-editor/validate.ts` (`src/lib/copy-editor/edits.ts`). There is no second rule set. The route re-validates, the workflow re-validates, and `copy:import` validates again.

## Submit path

`POST /api/copy-edit/submit` (gate, `readCapped`, `parseSubmission`, stale check, `problems()`, rate limit `copy-edit-submit`, then dispatch). Caps: `MAX_EDITS` 100, `MAX_TEXT` 1,500 per text, `MAX_EDITS_CHARS` 60,000. The route never creates a branch or writes content; it names a branch (`copy-edit-YYYYMMDD-HHMMSS-xxxx`, hex suffix) and dispatches `.github/workflows/copy-edit.yml` with it and the edits JSON. The workflow builds the sheet (`scripts/copy-edit-csv.mts`, which checks again), runs `pnpm copy:import`, and opens the PR with CI.

Tokens (names only; Hugh sets values):

- `COPY_EDIT_DISPATCH_TOKEN`: fine-grained PAT, Actions write and Pull requests read, staging Vercel project only, Production scope, Sensitive. Starts workflows and reads PR state, nothing else.
- `COPY_EDIT_PR_TOKEN`: Actions repo secret, Contents and Pull requests write. Reaches one workflow step (the import). A PR opened with `GITHUB_TOKEN` would not start CI.

## Status and the tray

`GET /api/copy-edit/status?branch=` finds the PR for the branch (`open` with link), else the workflow run by display title `Copy edit <branch>` (the workflow's `run-name`; without it no run could be found): queued or running is `pending`, a failed run is `failed` (the tray says the edits were not sent, restores them and offers Try again), no run or a success with no PR yet is `none`, a read error is `unknown`. The tray (`tray.tsx`, `use-submission.ts`) polls every 4 s (30 s once a PR is open) and gives up after 15 minutes; `lagging` shows after 3.

## All lines

The bar's All lines button (`all-lines.tsx`, `lines.ts`) lists every editable line by area, with a search, for the words no page shows on demand: emails, push, errors, empty and first-run screens, toasts, screen-reader text. A line opens the same editor. **A new copy file goes in `AREAS` (`src/lib/copy-editor/lines.ts`)**: `lines.test.ts` fails on a file it does not name, and until then its lines sit under Navigation, loading and shared words. The panel holds the sheet height (`sheet-height.md`) and takes no `aria-modal`, which `useModalUp` would read as a page modal. Read-only rows and lines with no words are left out. Escape goes back one step: the editor, the search, the area, the list. Handoff: `design/design_handoff_the99_copy_editor/addendum-all-lines/`.

## Whole pieces

A feature post's `note` and `went` (`news-posts.ts`, `isProse` in `validate.ts`) are one row each, with a blank line between paragraphs. A press on any paragraph opens the whole piece in a writing box (`prose-field.tsx`), so paragraphs can be added, moved and taken away. `settled` keeps one blank line between them, and `MAX_PROSE` is the cap. Handoff: none; it is an admin-only field.

Any other line that holds a blank line (the landing demo's steps) stays in the ordinary field: Enter (and a pasted break) types the kind of break the line already has (`enterBreak`), its breaks can be taken out, and a new kind cannot be added (`keepBreaks`, `problems`). The demo's step lines are drawn as paragraphs, so one with a single paragraph may gain another (`takesParagraphs`). In any other line Enter does nothing.

## Every line in reach

New copy must be editable on the page (Hugh, 2026-12-28). `pnpm check:copy-sheet-roundtrip` (CI) draws every line of 20 letters or more with its fill-ins filled and fails when `matchText` does not find it, when the breaks or edge spaces it already has would refuse every edit, or when it is longer than a submission takes (`scripts/lib/copy-sheet/reach.mts`). It cannot see how a component splits a line up; a shorter line that loses to another template is reached from All lines.

## Preview screens

`/preview/screens` (admin only, linked from Admin › Today) opens the screens a writer cannot reach on their own account: signed out, empty, shown once, broken, and both sides of open sign-up. `src/lib/preview/screens.ts` lists each screen and its states; `src/components/preview/draw-screen.tsx` draws the app's own component for each from sample data, so the editor's rows are the ones players read. `PreviewStage` stops presses, submits, drops and keys before the component sees them (never `inert`, which the editor skips), so nothing is saved or sent. A screen whose component draws every state is one line in that file's `AREAS`; the rest are cases in its `switch`. The app's own emails (invite, code, launch, problem report) are drawn from their real builders in `draw-emails.tsx`, with the inbox lines, the plain-text version's own words and the picture alts around them; Clerk's emails are set in Clerk, and words inside the launch email's feature pictures are pixels. Delete account, the push steps, the install sheet and the check-in are dialogs, which keep their presses: Delete account's `preview` returns before every Clerk call and never holds the real action. The four sign-in and join flows take a `preview` prop naming the moment they open on, and ask Clerk nothing while they hold one.

A new empty, error, signed-out or once-only screen is added there in the PR that ships it. A state listed with no drawing does not type-check.

## Over a modal

A modal holds the rest of the page `inert` (`useInertPage`), and a press on an inert element falls to the modal's scrim and closes it. The copy editor's three roots (the door pill in `provider.tsx`, the bar and tray root in `overlay.tsx`, the waiting notice) carry `inertExemptProps`, so the hold leaves them live and Edit copy works with a sheet such as the admin check-in preview open. Those roots are drawn through one portal into a root under `<body>` (`provider.tsx`), because a modal portalled to `<body>` (the landing demo's dialog, a tour) holds the whole shell tree inert, and an exempt node inside an inert ancestor is still inert; the chrome sits at z-100 to z-111, above every layer a reader can press (the release takeover, z-90, is the highest; only the launch loader covers it). A full-screen modal covers the phone's header pencil, so the pill shows at every width while any `aria-modal` surface is up (`useModalUp`). `pnpm probe:copy-edit-demo` proves the demo and a tour at 390 and 1300. The admin preview renders outside the sticky filter bar in `feedback-list.tsx`, since that bar's z-1 stacking context held the sheet under the admin header and hid its title and close mark. The phone door is the pencil in the mobile header, which sits under every sheet's scrim; it cannot be pressed while a sheet is up, so the pill shows beside it then (see above, `useModalUp`), and a mode started before the sheet opens keeps working through the exempt Done bar. `node scripts/probe-checkin-edit-copy.mjs` (`pnpm probe:checkin-edit-copy`) proves it.

The outlines and the tag sit in the same band (z-100). They were at z-35, under every sheet, menu and scrim, so a modal's lines took a press but showed no outline: the guided flow read as not editable (2026-12-21). While a modal is up the scan skips what it holds `inert`, and an outline is drawn only where its line is on top (`mostlyOnTop`, `onTop` in `scan.ts`), so text behind a menu gets none. The bar has a ⇅ button while a modal is up: it moves the bar to the other edge, off a sheet's title or foot.

**Open menus.** A menu closes on an outside press, on blur, on Escape and on a page scroll. `page-guard.ts` keeps each of those from it: capture listeners on `window`, installed with the provider and so earlier than any menu's, hide the chrome's presses, focus and scrolls from the page always (a field that saves on blur still saves: `savesOnBlur`; touchstart is left alone, since a sheet's scroll lock reads it), and the page's own presses while the mode is on. So: open the menu, press Edit copy, press a row. New editor chrome goes inside the provider's portal root (it carries `chromeEvents`); a door drawn elsewhere takes `data-copy-door` and `doorEvents`. A press on a native `disabled` control sends no click, so the guard reads it from its pointer events. Not covered: a tooltip that shows only while the pointer is on its trigger.

Escape: the line editor listens for it on `window` in the capture phase, so it takes the key wherever focus sits. Over a sheet, focus can still be on the sheet's title when the editor opens, and the sheet's own window listener would close the sheet under the open editor. The first Escape closes the editor, the next is the sheet's.

## Proof

`node scripts/probe-copy-editor.mjs` (needs a dev server with `ADMIN_USER_IDS`, `ADMIN_ENV_LABEL=staging`, `VERCEL_PROJECT_PRODUCTION_URL=staging.the-99.dev`): door, outlines, targeting, editor (fill-ins removed by ✕ and Backspace, an unknown one refused, a dropped one saved), tray (submit and status mocked), and `PROBE_GATE=closed` with one leg missing at a time. Live dispatch proof: the workflow half was run on main with `gh workflow run copy-edit.yml` (opened a PR with CI; closed unmerged, branch deleted). **The route-side dispatch (the submit route calling GitHub with `COPY_EDIT_DISPATCH_TOKEN`) is proven only once an admin presses Open pull request on staging and a PR appears.** That needs a signed-in admin session, and there is no sanctioned headless sign-in to staging, so it waits on Hugh's one real press. Until then it is unproven end to end. `PROBE_ONLY=placeholder` runs the placeholder leg alone: on Home (an account with cards, so the search panel draws) at 390 and 1300 it outlines the panel's search field, edits its placeholder and checks the stored edit; it fails with the placeholder scan reverted.

## Files

`src/lib/copy-editor/` (gate, rows, match, edits, lines, key-label, github, submit, submission, validate), `src/components/copy-editor/` (provider, page-guard, overlay, scan, editor, fill-field, all-lines, tray, use-submission), `src/app/api/copy-edit/{rows,submit,status}/`, `src/lib/copy/copy-editor.ts` (the editor's own copy), `scripts/copy-editor-rows.mts`, `scripts/copy-edit-csv.mts`, `.github/workflows/copy-edit.yml`.
