# Collection features (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **Collection Sync** (plan `2026-10-15-collection-sync.md`), always on. Its own switch, `COLLECTION_SYNC_ENABLED`,
  is retired (2026-10-30), and so is its parent's, `COLLECTION_EDIT_ENABLED` (collection editing is always on). A Sync merges an upload against a BASE, per holding key: file-only
  changes are taken, app-only changes kept, and a conflict (both moved, to different counts) is answered app or file,
  per card or by a bulk rule that decides every conflict, shown or not; nothing is pre-picked, and a confirm with one
  undecided refuses (`planSync`, `src/lib/collection/sync.ts`, pure). **The base is the last FILE, never the
  collection after it**: the stored `pendingItems` of the newest confirmed upload that is an ANCHOR (`readSyncBase`,
  `sync-base.ts`, owner-scoped in its own SQL and read under the write's per-user lock). An anchor is an upload with
  no ledger entry (pre-ledger, or confirmed with the ledger off: a Replace by construction), an `upload_replace`, or an
  `upload_sync` whose upload payload says `syncSummary.pick = "everything"`, and its entry is not reverted. Never an
  Add, and never a partial Sync (**Only what it adds**, **Only its tokens**), which did not take the file's removals.
  No anchor, or an anchor stored before migration 0008, is `noRecord`; no confirmed upload is `neverUploaded`. It
  writes through `writeRows` (never Replace's delete-all) as one `upload_sync` entry Revert takes back; the preview
  returns a `planDigest` over every planned row and the token plan, and the confirm REQUIRES it back and refuses as
  `stale` when the plan under the lock differs. A Sync that would change no card and no token writes nothing, the
  upload stamp included (`nothingToSync`). Tokens follow Replace's rule, except under Only what it adds, which is
  idempotent (`greatest(held, file)`, nothing deleted), and except for a HAND-MARKED token (source `manual`): under
  Everything or Only its tokens `keepHandMarks` drops the file's holding for it when the file did not change it since the
  base file's own token list (the anchor upload's `preview_payload.tokens`) or when the hand count is at least the file's,
  so a Sync never lowers a hand mark and asks nothing; with no base token list only the second test applies. The same
  filtered list feeds the plan, the digest and the write; the file's PRINTINGS for a kept token are still recorded. `pnpm probe:collection-sync` proves it on a scratch branch;
  `pnpm measure:sync` prints the buckets for one account inside a read-only, repeatable-read transaction, and is the
  acceptance check for Hugh's production account before the flip.

- **A way in without a collection** (plan `2026-10-15-no-collection-entry.md`), always on (its own switch, `NO_COLLECTION_ENTRY_ENABLED`, is retired, and so is collection editing's,
  `COLLECTION_EDIT_ENABLED`). PR 1 is the write, dark: `importDeck` with `own: true` and a uuid `actionId` adds the list's
  cards to the collection and writes the deck in ONE transaction (`importDeckOwned`, `src/lib/decks/import-own.ts`):
  the add first, the deck inside its `inside` hook, so a refusal leaves neither. The lines are `deckOwnLines`, pure:
  every body line and each commander at the printing the import kept, else the list's first named printing, else none;
  an unresolved line adds nothing, and nothing is reserved. The deck's id is minted first so the ledger entry (kind
  `add`) carries source `deck:<deck id>`: History lists it as `Deck add` titled `Added from <deck>` by the deck's
  current name, Revert takes it back like any add and leaves the deck, and a retry with the same `actionId` finds the
  deck through that source (no `decks` column). With `own` unset, the import is exactly as shipped.
  `pnpm probe:deck-own` proves it on a scratch branch.

- **Card scanning matches on the server** (plan `2026-10-16-card-scan.md`, Hugh's decisions relayed 2026-10-16),
  always on (the `CARD_SCAN_ENABLED` switch is retired, and so is collection editing's, `COLLECTION_EDIT_ENABLED`). The
  phone runs the detector and the dhvazquez fp32 embedder and sends the 256-float fingerprint to
  `POST /api/card-scan/match` (signed in, `private, no-store`, counted
  in the enforced `card-scan` rate bucket: over 150 a minute is 429). `scan_index` holds one pgvector `halfvec(256)` row per printing face
  of the every-printing gallery under an HNSW cosine index, and `scan_index_meta` its version and model (a request
  naming another model is 409). Each guess says its `kind` (`token` when `tokens` has its oracle id and `cards` does not, in `lookupGuesses`; an id in neither stays a card) and a token guess carries `owned`, the signed-in reader's own copies of it (`withOwnedTokens`, `heldTokenTotals`: hand count, else the upload's; a read that fails leaves it off). The scanner reads both: a read whose best guess is a token shows the pick panel ("Which token is it?", `pickToken`) in Auto and Normal, never adds on its own, and one tap adds one copy through `addToken`/`addTokenLine` at the printing the scan matched (`tokenPrintingId`, the one its picture shows; no printing step; the Added panel says `you own ×have → ×after`). The photo list never counts a token as a sure row, so "Add the sure ones" skips it (`photo-reader.ts`). `pnpm probe:scan-token-pick` proves it. Each guess is the nearest row of a card not already guessed (`lookupGuesses`, one
  repeatable-read transaction), so a card with hundreds of printings cannot crowd out the second and third
  guesses. `pnpm db:seed:scan-index <dir>` publishes `export_index.py all --server`'s files in ONE transaction on a
  NAMED target (`SCAN_INDEX_TARGET_URL`, `SCAN_INDEX_TARGET_BRANCH`, never defaulted, checked by `neon.branch_id`),
  refusing a wrong model, a row off unit length or fewer than 100,000 rows; never through the Neon MCP. Until it
  has run on a database, the endpoint there answers 503 `no-index`. Production's index comes by a copy, not a second
  embedding run: `pnpm db:copy:scan-index [--dry-run]` (Hugh runs it on production) takes the harness's three variables
  (`CATALOG_COPY_SOURCE_URL`, `CATALOG_COPY_TARGET_URL`, `CATALOG_COPY_TARGET_BRANCH`, never defaulted, the target checked by
  `neon.branch_id`), reads the source's rows in one repeatable-read snapshot, refuses rows the seed would refuse and a target
  whose catalog (`cards` or `tokens`, since the index holds token rows) lacks over 1% of the index's oracle ids, and publishes through the seed's own `publishScanIndexIn` in one
  transaction, verified by count and md5 against the source before it commits. Each embedding is written as the source
  printed it: read into floats and printed again, a halfvec does not always land on the same fp16 value, and the first
  run's verify caught exactly that. Measured on two scratch branches of local-dev: 103,823 rows in 121s at 1.5GB resident. `pnpm probe:card-scan-match` proves it on a scratch branch.
  **New printings are appended, not re-embedded** (`pnpm db:scan-index:delta <dir> [--dry-run] [--repair]`, same named-target
  rules as the seed; a dispatched workflow writes staging, never a local shell). `publishScanIndexDelta` inserts only the keys
  the index lacks (`on conflict do nothing`), keeps the HNSW index (no exclusive lock), reads every written row back and
  checks its cosine to the sent fingerprint is at least 0.999, counts, and moves the meta row to `<base>+d<YYYYMMDD>` (the
  stamp replaces an earlier one, never stacks) in one transaction. It refuses an index of another model (a new embedder is
  a full re-embed plus `db:copy:scan-index`), an index under the 100,000-row floor, and more than 20,000 rows. Full and delta
  publishers take one advisory lock (`scan-index-publish`), so they never interleave. `pnpm probe:scan-index-delta` proves it on a scratch branch.
  **The `Scan index` workflow builds that delta** (`.github/workflows/scan-index.yml`, a staging leg then a production leg: **production updates itself after each scheduled Catalog refresh**; a model change still needs the full re-embed plus `pnpm db:copy:scan-index`). It chains on a successful scheduled `Catalog refresh` and takes that run's `catalog-fetch` artifact, so the plan and the catalog describe the same day. `pnpm db:scan-index:plan <fetch dir> <out dir>` is read-only: it applies the lab's gallery rule (`scripts/lib/scan-plan.ts`: game layouts only, paper and not oversized, a front row per printing, a back row only for a double-faced layout with a back image) to the catalog tables, diffs the result against `scan_index` (a gap over the 20,000-row delta cap is worked down one capped run at a time), and writes `plan.json` (the missing keys) plus `parity.json` (64 rows the index already holds, rotating daily, with their stored vectors). A printing whose Scryfall `image_status` is not `highres_scan` is left out of the plan and retried every run, so it heals once Scryfall replaces the image. `scripts/scan-index/embed_delta.py` is the lab's fp32 embedder (same preprocessing, pinned weights checked by sha256). It re-embeds the 64 held rows first and fails the run when more than a few of them fall below cosine 0.999 (a replaced Scryfall image can move one; a changed model moves all), so a changed model, library or preprocessing cannot quietly produce a different index; an image that 404s or will not decode is skipped and planned again next run, and a run where over half the images fail (an image host outage) fails instead of publishing a partial delta. The rows it writes go through `db:scan-index:delta`. An empty plan ends the run after the plan step. `workflow_dispatch` takes `dry_run` to plan, embed and check without writing, and `production` to run the production leg after staging (a scheduled run always does; a staging failure cancels it). The production leg runs `main` under the `catalog-production` environment and writes only the database whose `neon.branch_id` is `SCAN_INDEX_TARGET_BRANCH` (`db:scan-index:delta` exits 2 on any other). Its guards: insert-only, the index's model must equal the delta's, the 20,000-row cap, the plan refuses a catalog whose `printings` lack the printing of more than 1% of the index's rows (`catalogShortfall`: a truncated refresh or the wrong database; the plan's own gap is no signal, 3.4% of staging's rows are printings the gallery rule now skips), the advisory lock, and a read-back of every written row (cosine, the count, and an md5 per 500-row chunk over key and oracle id). A failed leg turns the job red and files one Sentry error (`scripts/scan-index-alert.mjs`, `SENTRY_DSN`).
  **Tokens in the index (token PR 5) are opt-in per run (`--tokens`); both legs of the daily workflow pass it.** `db:scan-index:plan --tokens` adds token printings (`tokens` + `token_printings`, layouts `token` and `double_faced_token`, both faces of a double-faced token; emblems, art cards and `reversible_card` stay out; a token printing whose Scryfall image is `lowres` is indexed too, a card's never (`scanEligibility`: 163 of 3,216 token printings sat at `lowres` on 2026-12-09, TDM 0008/0009/0010/0016 among them, and measured 0.48 to 0.72 against saved scans where the nearest other row scored 0.36 to 0.38); `planTokenScanKeys` in `scripts/lib/scan-plan.ts`). The workflow passes `--tokens` on both legs (`scripts/lib/scan-index-workflow.test.mts` pins it). Production's index took its first token rows from the owner's `db:copy:scan-index` on 2026-12-10; from then on the production leg appends new token printings after each scheduled refresh, under the same guards as cards (insert-only, 20,000-row cap, model match, advisory lock, read-back). Each leg plans from its own database's `tokens` and `token_printings`, which that database's own printings ingest fills, so a leg can never plan a token whose catalog rows its database lacks; a catalog that lost token printings the index already holds fails `catalogShortfall` and plans nothing. A token whose catalog row production has not ingested yet waits for the next refresh. The known-printing check counts `token_printings` ids in both modes, so an index that already holds token rows still passes `catalogShortfall`. A token row's `oracle_id` is the TOKEN oracle id: `lookupGuesses` takes name, type line and art from `tokens`/`token_printings` when `cards` has no row, so a production build against an index without tokens answers exactly as before. The scan lab (`/lab/scan`, staging) scores at the oracle level, with one same-name rule: ✓/✗ is the player's tap, the guess stored is the token oracle id, and "What card was it?" (`searchLabCards`, `labelResult`) names a token by that same id. Dozens of tokens share a name (106 names, 448 of 1,020 tokens on 2026-12-09: every Insect, Elemental, Spider) and the picker can name only one, so `labelResult` re-grades a ✗ row right (`correct` = true; the stored guess and true ids do not change) when the picked token has the same name and type line as the guess token. Name alone would count an artifact creature for a plain one. Any other ✗ on a token means a different token. Lab taps record the index version as stored, `all-<date>` or `all-<date>+d<YYYYMMDD>` after a delta publish (`INDEX_VERSION`, `result.ts`); before 2026-12-10 a `+` version failed the check and a server-mode tap was dropped. Tokens stay out of `getCollectionStats` and nav gating.
  A new set's printings may lack a hi-res scan for a few days; the exporter that builds the delta (the `Scan index` workflow's plan step) skips a low-res card image until Scryfall's
  `highres_scan` is set and retries it every run (a token's lowres image is indexed, above), so a spoiler-week card missing from the scanner is expected, not a bug. The publisher appends whatever rows it is handed. Where the camera is blocked or
  absent, the scanner offers Choose photos (PR 5): each photo is read ONCE, in order, through the camera's own
  detector and embedder and one lookup (`usePhotoReader`), and nothing is added until the player presses. A photo
  row names the card and never a printing: the index matches the card, and the printing added is the sheet's (Auto
  takes the best-scored printing it matched, Normal asks), drawn on the list line.
  In the camera (Hugh, 2026-10-16), Auto adds a sure card with no press, at the printing the scan matched (#2146), and Normal opens that
  card's printings on the panel (the shipped `PrintingRegion`) and adds the one picked (by itself only when the card has a
  single printing); a card added and never out of
  the frame is not taken again (R1), and a second copy needs the frame to empty first (R2). Below the gate the panel
  still asks Not sure, and nothing reaches the collection before the review's Save.
  **Auto's add is OPTIMISTIC** (Hugh, 2026-10-16; Fast was renamed Auto in every string a player reads): the sheet's
  `addScanned` lists the card at once as a `pending` line and returns `{ settled }` (`AddOutcome` in `use-card-scan.ts`);
  the panel reads Added from the answer's own frame (never an adding line), the hook releases the read loop at once,
  and `loadPrintingChoices` runs behind the camera. Its printings landing give the line the first; none (or a throw)
  take the line back off, and the scanner undoes the Added panel, the duplicate rule and Review's count and says
  `view.removed`, dismissing that answer while it stays in view. `scanPending` holds the save, the search and the
  printing step while a line is pending. Normal's pick and the photos path stay as they were (photos await `settled`).
  **One confirmation per card held up**: the Added panel stays from the add until its card leaves the frame or another
  answer lands, at least `ADDED_MS`, and says how to add another copy from its first frame. A missed read, a hand
  passing or a lookup in flight does not swap it (`addedLeft` in `screen-state.ts`); `ADDED_UNSEEN_MS` unread with
  something else in view lets it go. Any answer that names the added card first, sure or not, is still that card. A token
  still goes back to its pick after `ADDED_MS`.
  **The scanner release is behind `SCANNER_RELEASE_ENABLED`** until 2027-01-20 (Hugh's account first): the shell decides
  it (`ScannerReleaseScope`), and off, `scanner-view-shipped.tsx` and the old rules stand. The next three bullets need it on.
  When it goes to everyone, delete that file, its test, `scanner-release-scope.tsx`, `release-flag.ts`, `steady`, `flipTo`, `@keyframes scan-fly`
  and the timing route's release half (or every player's scans are logged).
  **A question holds still too** (scanner release, `design/design_handoff_the99_scanner_release/`): Not sure and a token's
  pick stand through missed frames and rereads of the same cards, in their first order (`nextAsked`), under the same
  `ADDED_UNSEEN_MS`. Between cards, once one is on the list, the panel is one line (Show a card, Hold it still).
  **Each scanned card shows its printing and price**: `loadPrintingChoices` reads the player's store beside the printings
  (`printingPricesQuery`: the last known price, sold out or not) and each printing's rarity and set symbol. A price read
  that fails draws no price and the add goes on. The review's lines carry the set symbol and the price of one copy (`worth`; Edit copies draws neither), and its foot the
  total.
  **Review is a shelf over the open camera** on a phone: the sheet's own list, in its one place in the tree, drawn
  over the scanner. `resting` stops the reads, drops the one under way and pauses the picture, so nothing is added
  beneath it; closing it (✕, Escape, Back, a swipe, the camera above it) goes back with nothing to load. None of these
  opens it at the search. Clear, on the shelf only, asks, then empties the list. Save closes both.
  **The read loop reads no frame while the scanner waits on the server** (speed lane, 2026-10-16): a lookup in flight,
  an add waiting for the list, or Normal's printings loading, and each read starts only after the previous frame is
  painted (`afterPaint`). A read is one long run of the models, and every step of a response (its headers, its body,
  the render it sets off) waited for the read in progress, so reading on made a 100ms lookup take about 1.4s and an
  add about 0.9s. `pnpm measure:scan` times the scanner in desktop Chromium at phone width under a 4x CPU throttle,
  with a fake camera putting a card down and taking it away and the match answered locally; on 2026-10-16 it read
  frame to guess 3112ms before and 1852ms after, and add to on-list 911ms before and 102ms after. The scanner posts
  one timing row per session as it closes (`src/lib/scan/timing.ts`: frame to guess, add, mode press to the next
  read, Review to the list, the median read; no id, no card name) to `POST /api/card-scan/timing`, which logs one
  `[scan-timing]` line only while `SCAN_LAB_ENABLED` is on for the reader (staging); find them with
  `vercel logs --scope featherweight-design -p the-99-staging -q "scan-timing"`. It is off in production
  (`SCAN_LAB_ENABLED` is plumbing, so All features never raises it), except for an account with `SCANNER_RELEASE_ENABLED` on,
  until that switch goes on 2027-01-20 (production's lines: `-p the-99`).
  **The first scan's start-up** (lane 58, 2026-11-13): the runtime and both model files start downloading as the
  scanner mounts, beside the camera request, never after the camera has a picture; each session runs once on a blank
  input before the first card (onnxruntime-web's first run plans its memory). The model files are kept in Cache
  Storage (`src/lib/scan/model-cache.ts`) in a cache named after their pinned SHA-256s (`models.ts`), because Hugging
  Face answers a `no-store` redirect to a per-request signed URL, so the HTTP cache never kept them and every open
  fetched about 18MB. A download that does not hash to its pin is refused and never cached, and a new pin's cache
  deletes the old one. `sw.js` deletes only `static-*` and `offline-*` caches, so `scan-models-*` survives it. The
  detector's repository was relicensed AGPL-3.0 on 2026-10-21; the pinned revision is MIT, and the revision never
  moves without a licence review. The timing row carries `load` (open to both models warmed) and `firstRead` (open
  to the first answer drawn), and `scanMark` (`marks.ts`) leaves `performance.mark`s from `scan:open` to
  `scan:answer-drawn`, the model marks carrying where the bytes came from. `MEASURE_KEEP_CONTEXT=1 pnpm measure:scan`
  reopens the scanner in one browser context: run 1 is a cold start, later runs find the cache;
  `MEASURE_CARD_FIRST=1 MEASURE_DOWN_MBPS=20` puts the card down from the first frame and throttles the download. On
  2026-11-13 (4x CPU, 20Mbps) the Scan press to the first lookup read 10.5s, 10.3s, 10.7s cold and 10.1s on every
  reopen before (every open downloaded the models again), and 10.1s, 10.0s, 10.0s cold and 3.3s on reopen after.
  Each session is created the moment its own file is in: the first one fetches onnxruntime's WASM, so the small
  detector pulls it in while the embedder still downloads (waiting for both models put the WASM after them, and cold
  read 11.0s). The cold open is bound by the download; the hash check costs about 30ms. A model download in flight is
  shared (`loadModelBytes`), so a scanner mounted twice never fetches the files twice side by side.
  **The models outlast the scanner** (Hugh, 2026-12-27): the Add cards sheet holds them (`useScanReader`, `frame-reader.ts`)
  from its first Scan press until it closes, so Review and back to scanning opens on loaded models with no loading
  panel. The start-up marks belong to that load, not to each opening.
  **An unsaved list is kept** (Hugh, 2026-12-30): the Add cards sheet writes its list to this browser under the reader's
  key (`src/lib/collection/unsaved-cards.ts`, whose reader the shell names with `UnsavedCardsScope`) and puts it back at
  the next open. Save, Discard, a pressed Sign out and Delete account clear it. One open sheet holds it at a time, across tabs
  (Web Locks); a second tab's sheet keeps its own list as before. A save whose answer never came returns as a failed
  save with its action id, so sending it again cannot add twice. `you own ×N` on a kept line is as it was when added.
  **The embedder runs on WebGPU where the phone has it** (2026-11-14; `src/lib/scan/webgpu.ts`): the lab's two phones
  matched WASM to a cosine of at least 0.9999995 on all 770 frames, with the embedder at 29ms against 82 (iPhone) and
  85 against 236 (Android); the detector was slower on WebGPU on both, so it stays on WASM. Two runtimes: the WASM build
  (13.5MB) runs the detector and the embedder from the start; the WebGPU build (its asyncify WASM, 24.3MB, kept in
  Cache Storage under `ORT_WEBGPU_WASM_SHA256` in its own `scan-ort-*` cache and handed over as `env.wasm.wasmBinary`,
  which onnxruntime then holds for the page's life) starts loading only once the first answer is drawn
  (`scan:answer-drawn`), once per page (`gpuRuntime`, which the scan lab shares), and the embedder switches over when
  its session has run once. A runtime, session or warm-up failure, or a WebGPU run that throws, takes over 2s
  (`GPU_RUN_TIMEOUT_MS`) or answers anything but `EMBED_DIM` finite values, leaves the embedder on WASM for the rest of
  the session (the failed frame is run again on WASM); `scan:webgpu-off` marks it, `scan:webgpu-none` marks a device
  with no adapter, and a load or run cut off by the scanner closing marks nothing. onnxruntime keeps its CPU provider
  behind WebGPU, so a node WebGPU lacks runs on the CPU inside the WebGPU session, which no mark can see. `sw.js`
  purges only `static-*`/`offline-*`, so `scan-ort-*` survives it too.
  **The scan lab's WebGPU spike** (lane 58 round 2, 2026-11-13; `src/lib/scan-lab/spike.ts`, `webgpu.ts`): on
  `/lab/scan` (staging), "Compare WebGPU" ticked before Start loads onnxruntime's WebGPU build (its asyncify WASM is 24.3MB,
  HTTP-cached from jsDelivr) beside the WASM the lab always runs, from the same cached model bytes. It records one
  `backends` row (adapter, user agent, each backend's per-model create and first-run ms, or why WebGPU did not load), batches of up to 40 `frames`
  rows (each frame's detector and embedder inference ms on both backends, each run alone on identical input tensors, the
  embeddings' cosine and the detectors' largest raw corner difference, 1e6 when either output is not a number); both
  backends' times come from their own pair of sessions created one after the other in the WebGPU build. While server
  matching is available to the reader, every tapped card also gets a `run` row: the server's answer for the card's
  FIRST frame (whether it answered, guess, margin, ms), tied to the tap's `scan_lab_results` row, whose verdict and (after a ✗) true card
  decide whether that first frame was right. Rows go to `POST /api/scan-lab/spike` into `scan_lab_spike` (a `run` row
  only for the reader's own tap; purged with the account). It decides whether the scanner moves to WebGPU (only on
  parity) and the margin a first-frame lookup would need (zero wrong); nothing in the scanner reads it. With Compare on
  the lab's loop runs slower, so cadence logs and server waits recorded in such a session are not normal latency.
  **A card is asked about on its first frame** (`server-scan.ts`), never per frame: at most one frame-one lookup per
  card, kept only when sure; after an unsure one, the early lookup and the stable re-lookup below follow (at most 3 for
  an unsure card). The first card frame after the view empties is looked up, and that answer is kept only when it is
  sure (`SURE_MARGIN`; the card settles at once and nothing more is asked); otherwise it is dropped unseen. A blurred frame never asks again: the next frame-one lookup waits for an empty view. Lab
  evidence (staging, 2026-11-14, Android + iPhone, 92 tapped cards): 71 of 71 first frames at 0.10 or more were right,
  the worst wrong one read 0.034. **Then early**: once it has held `EARLY_DWELL_MS` (300ms, its second agreeing
  frame on a phone), and that answer is shown only when it is sure (`SURE_MARGIN`, 0.10, below); under it the card is
  asked again once it has held the full `DWELL_MS` (700ms) from the start of its run, and that answer is shown whatever it is. An
  empty frame still needs the full dwell, so a missed frame never reads as the card having left. On staging's lab
  frames (8 runs, 264 card frames, truth the run's most common card) 78 frames read at 0.10 or more and none was wrong;
  26 of the 80 between 0.02 and 0.10 were. `measure:scan` read frame to guess 1852ms before and 1486ms after.
  **The sure gate is `SURE_MARGIN` (0.10, `lookup.ts`)**, raised from the lab's 0.02 (d9 for Hugh, 2026-10-16): under it
  the scanner never adds by itself (Fast) and shows the guesses to pick from (Not sure), in camera and photos alike. On
  the lab's 360 real phone photos with a known card, 0.02 made 94% sure with 2.4% of those wrong, and 0.10 made 83%
  sure with none wrong (`~/the-99-research/card-scan/lab-rescore/rescore-full.json`, the shipped fp32 embedder).
  **Each read runs HNSW at `hnsw.ef_search` 1000** (pgvector's ceiling, transaction-local in `lookupGuesses`), because
  an index's recall depends on its build: at 400 a scratch build failed `probe:card-scan-match` and staging's own build
  put 3 of 400 hard answers across the sure gate (production 1); at 1000 neither put one across. `pnpm
  measure:scan-recall` (read-only; `MEASURE_URL`, a NAMED `MEASURE_BRANCH` checked by `neon.branch_id`) compares a
  database's own build against an exact scan per `ef_search`. A build that still misses at 1000 needs a rebuild with
  larger `m` / `ef_construction`, which is Hugh's to run on production.
  **Normal's printing step uses the server's scored printings** (`Guess.printings`, `orderPrintings`): a card with one
  printing is added at it with no step; any other card asks, sure or not. No score margin skips the step: #2915 added
  one (0.10) on the claim that printings sharing one picture score about equal, but staging's Command Tower C18 and C19
  rows (the same art) sit at cosine 0.556, and Normal filed a C19 card as C18 with no step (2026-11-14). The step leads with the scored printings, best first and selected,
  behind `Show all printings`, and Add this printing takes the selection. A guess without scores (an older server)
  draws every printing and a tap takes it, as before. The printings are read once per card in a scanner session,
  begun for every card the server names the moment it answers (`choicesFor`), and each scan's own short list's Scryfall
  small pictures are fetched as they land; the tiles draw the same small pictures (`scanThumb`).
  **A database with no scan index says so**: the match route's 503 `no-index` is a refusal (`notReady`, never retried),
  and the camera and Choose photos both say "Scanning isn’t ready yet" (`scan.notReady`) instead of a failed check.

- **The wishlist** (scope §2, Hugh's ruling Q7, 2026-10-12; Social R2), always on (its switch,
  `SOCIAL_WISHLIST_ENABLED`, which stood alone, retired 2026-10-30). `wishlist_items` holds cards wanted
  outside any deck at CARD level (any printing), with `quantity` the copies wanted IN ALL. **A card the collection
  holds that many of, deck copies included, is COLLECTED and leaves the list** (Social R2 G5, Hugh, 2026-10-15,
  reversing Q9's "stays until cleared"): `sweepCollectedIn` (`src/lib/wishlist/collected.ts`) deletes the line and
  records it in `wishlist_collected` for the tab's one-time strip, INSIDE the write that reached the want:
  `applyCollectionChange` (every ledger write, Revert included) and `replaceCollection`, after their rows. A
  rolled-back write takes the delete back with it. A FIRST want the player sets at or below what is held
  (`setWishlistQuantity`, under the same per-player lock) leaves no line and answers `held`, and is not recorded: the
  strip names what was collected since they last looked. The want is copies IN ALL, so a set never lowers an UNMET line
  off the list (`wantFloor`, under that lock): it is floored at one more than held, the steppers' − stops there too
  (2026-10-15, d9 for Hugh), and Remove is the way off. **A read never deletes**: every own read leaves out a line the collection already
  reaches, so a copy that arrived around the chokepoints hides the line until the next write sweeps it. The strip's ✕
  is `dismissCollected(viewer, shown)`, which forgets exactly the notices the strip drew (card and timestamp), never
  everything up to a time. `loadWishlistTiles` adds the
  catalog's name and full card image and the price read's figure (G1); `loadWishlistWant` is card details' want.
  **A revert puts back what its write collected**: the sweep's hand lines stay on the ledger entry
  (`collection_history.collected`), and `restoreCollectedIn` writes them again with their notices cleared, except a
  card other copies still cover, which stays collected. A deck's synced line needs no copy: the sync writes it again.
  An upload's Replace outside the ledger (`replaceCollection`) has no entry, so nothing to put back.
  `wishlist_collected` is purged with the account. The owner's own rows are read and written in `src/lib/wishlist/`;
  a FRIEND's wishlist is visible (Q7) and is read only through `src/lib/social/wishlist.ts`, which joins the viewer's
  friendship row in the same statement and returns the card (with the catalog's name and full card image, for the
  friend page's tiles) and the wanted count, never an owned count and no got: like every own read it leaves out a
  line the friend's collection already reaches (Social R2 PR 6), so a friend's tile reads `wants N` only.
  `pnpm probe:wishlist` proves it on a scratch branch.

- **Decks for your new cards** (`design/design_handoff_the99_new_cards/`), behind `NEW_CARDS_ENABLED` until 2027-02-10
  (Hugh's account first). `/collection/new-cards` puts each new card no deck has taken under the one deck it stands out for;
  no model call, and it never proposes a cut. Ways in: the line above the Collection list (`new-cards-strip.tsx`; always
  there under In no deck) and a button on the Add cards receipt (`NewCardsScope`, set by the shell).
  **New** (`lib/new-cards/arrivals.ts`): a rise in the `collection_history` ledger or an exact `added_at`, because a second
  copy keeps its holding's first date and the ledger holds 90 days. The first file, basics, and any card a deck lists, its
  draft included, are out. **Free** is the In no deck filter's own rule. **A match** (`shape.ts`) is a two-card combo with a
  card in the deck, or `SYNERGY_MIN` (0.15) with its commander. Labels only word the reason: matched on alone, 1 to 3% of
  what they picked was a card those decks really play (25 staging decks, 2026-12-31).
  When it goes to everyone: delete `lib/new-cards/flag.ts` and `new-cards-scope.tsx`, and retire the switch.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Collection Sync** (always on; its switch, `COLLECTION_SYNC_ENABLED`, and its parent's, `COLLECTION_EDIT_ENABLED`, are retired). A Sync merges an upload against a BASE per holding key; conflicts are answered app or file, nothing pre-picked, and a confirm with an undecided conflict refuses (`planSync`, pure). The base is the last FILE (the newest confirmed upload that is an ANCHOR, `readSyncBase`), never the collection after it. It writes through `writeRows` as one `upload_sync` ledger entry; the confirm REQUIRES the preview's `planDigest` and refuses as `stale` when the plan under the lock differs. A Sync changing nothing writes nothing. Proofs: `pnpm probe:collection-sync`, `pnpm measure:sync`.
- **Import a deck from its Archidekt link** (`design/design_handoff_the99_archidekt_link/`, behind `ARCHIDEKT_LINKS_ENABLED` until 2027-02-10, Hugh's account first). `importDeck` with `source: "link"` reads the deck's number (`deck-link.ts`), asks `archidekt.com/api/decks/{number}/` for that one deck (`src/lib/archidekt/client.ts`: no redirect, 10s, 6 MB, 15 per player per 10 minutes) and builds from their printing ids and Commander category (`parse.ts`). Their API is public but undocumented and their terms forbid automated requests; Hugh chose to go ahead and watch it (2026-12-31). **Watch** Sentry's `deck.archidekt-refused`, `-shape`, `-down`. **Stop** by killing the switch: the tab goes and the action asks for nothing. A private deck and a deleted one get one answer, as theirs do. On release: remove the switch, `subLink`/`subLinkMobile` replace `sub`/`subMobile`, and the Privacy page says a pasted link is looked up on Archidekt by our server.
- **A way in without a collection** (always on; `COLLECTION_EDIT_ENABLED` retired). `importDeck` with `own: true` and a uuid `actionId` adds the list's cards to the collection and writes the deck in ONE transaction (`importDeckOwned`), so a refusal leaves neither; the ledger entry carries source `deck:<deck id>`. With `own` unset, the import is as shipped. Proof: `pnpm probe:deck-own`.
- **Card scanning matches on the server** (always on; `COLLECTION_EDIT_ENABLED` retired). `POST /api/card-scan/match` takes a 256-float fingerprint (signed in, `private, no-store`); `scan_index` holds one pgvector `halfvec(256)` row per printing face. `pnpm db:seed:scan-index <dir>` publishes in ONE transaction on a NAMED target (`SCAN_INDEX_TARGET_URL`, `SCAN_INDEX_TARGET_BRANCH`, checked by `neon.branch_id`), refuses a wrong model, a row off unit length or under 100,000 rows, and never goes through the Neon MCP. `pnpm db:copy:scan-index` copies staging's index onto a named target through the catalog copy variables, verified by count and md5 before commit.
- **The wishlist** (always on; `SOCIAL_WISHLIST_ENABLED` retired). `wishlist_items` holds a card-level want with `quantity` copies IN ALL; a card the collection holds that many of is COLLECTED and leaves the list, swept by `sweepCollectedIn` INSIDE the write that reached the want. A read never deletes. A friend's wishlist is read only through `src/lib/social/wishlist.ts`. Proof: `pnpm probe:wishlist`.
- **Collection tiles and rows show the same facts on every sort** (Hugh, 2026-12-31; `design/design_handoff_the99_collection_same_info/`),
  behind `COLLECTION_SAME_INFO_ENABLED` until 2027-01-20 (Hugh's account first). On, `/collection` reads the list's set symbols
  (`loadSetIcons`, `src/lib/collection/set-icons.ts`: one map, tokens' sets included) and the rarity of each held printing that is not its card's own
  (`loadPrintedRarities`: `cards.rarity` is one arbitrary printing's), and hands `setIcons` to `GridView` and
  `RowsView`; null is the look before it, sort figures and all. A given map means: `SetSymbol` in the rarity's color, the price
  always (never on a token), no date, and an availability chip that takes a mark's place. Card details draws the date under the
  owned count (`AddedLine`), decided by the shell (`SameInfoScope`); never a token's, whose figure is its last count change. When it goes to everyone: make `setIcons` required, give the
  landing demo (`demo-steps.tsx`) its own map, and delete `showPrice`, `showAdded`, `SetRarityColumn`, `date-figure.tsx` and its
  test, `same-info-scope.tsx` and `same-info-flag.ts`.
