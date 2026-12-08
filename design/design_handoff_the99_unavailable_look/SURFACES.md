# Surfaces the unavailable-look ruling changes (main 664aa5fc)

Round 2 (2026-12-08): one dim value, 0.5, everywhere. Filter chassis and life tracker surfaces are in `../design_handoff_the99_undim_chassis_tracker/SURFACES.md`.

## 0. Other 0.42 dims (drawn in one-dim.diff)
- `sets/set-grid-view.tsx`: dead filter value `opacity-[0.42]` + `--fg-locked` → `opacity-50` + `--fg-muted`.
- `decks/cart/cart-filter-sheet.tsx`: dead filter value → `opacity-50`.
- `rule-zero/setup-sheet.tsx`: seat that can't be picked → `opacity-50`.
- `tracker/who-sheet.tsx`: guest row at six seated (`aria-disabled:opacity-[0.42]`) and seat tile (`off`) → `opacity-50`.
- Kept at 0.42: `social/friend-card.tsx` `CardBack` dim. It is card-back content (K8), not a control, and `join-flow-flyer.test.tsx` pins it.

## 1. Primitives (in proposal.diff)
- `src/components/ui/button.tsx`: `UNAVAILABLE` (0.5) and its `_FILLED`, `_TONED` (new), `_OUTLINED`, `_TEXT` forms; `PRIMARY`, `GHOST`. Tests: `button.test.tsx`.
- `src/components/ui/checkbox.tsx`: box `peer-disabled:opacity-50`; `UNAVAILABLE_LABEL`, `UNAVAILABLE_ROW` (new). Tests: `checkbox.test.tsx`.
- `src/components/ui/opt-in-checkbox.tsx`: label text and row take them.

## 2. Shipped K5 callers that go from dashed to dim with no edit of their own
Direct `UNAVAILABLE_FILLED`: `admin/account-page.tsx`, `admin/flyer-new-form.tsx`, `admin/invites-section.tsx`. Hand-rolled K5 text: `admin/group-delete.tsx` (`aria-disabled:text-[--fg-muted]` -> `UNAVAILABLE_TEXT`).

Every `PrimaryButton` / `GhostButton` / `PRIMARY` caller that passes native `disabled`. A `disabled={pending}`-style one is a WAITING control and must move to `waiting()` (ui/pending-mark) in the sweep, or it will dim while waiting:
- `cards/card-combo-sheet.tsx`: disabled={isPending || added} 
- `collection/add-cards-sheet.tsx`: disabled={saveHeld || undefined} disabled={saving || swapping} disabled={saving} disabled={searchDisabled} 
- `collection/combos-view.tsx`: disabled={wished} 
- `collection/edit-copies-sheet.tsx`: disabled={!canSave} disabled={choosing !== null || saving || !hasUnheldPrinting} disabled={saving || choosing !== null} disabled={saving} 
- `collection/issue-inspector.tsx`: disabled={disabled || undefined} disabled={disabled} disabled={errorsTotal === 0} disabled={unmatchedTotal === 0} 
- `collection/review-screen.tsx`: disabled={held || undefined} disabled={pending || comparing} disabled={pending} 
- `collection/upload-choice.tsx`: disabled={continueDisabled} disabled={off || undefined} 
- `collection/upload-entry.tsx`: disabled={pending || !pasteText.trim()} disabled={pending} 
- `commanders/rack/filter-sheet.tsx`: disabled={active === 0} 
- `decks/arrange-decks.tsx`: disabled={saving || settling} 
- `decks/combos-close-sheet.tsx`: disabled={isPending || spent} 
- `decks/commit-sheet.tsx`: disabled={pending || commitDisabled || unresolved} disabled={pending} 
- `decks/create-picker.tsx`: disabled={!canCreate || isPending} disabled={isPending} 
- `decks/create-pre-filled.tsx`: disabled={isPending || deckName.trim().length === 0 || waiting} disabled={isPending} 
- `decks/discard-draft.tsx`: disabled={disabled} disabled={pending || disabled || unresolved} disabled={pending} 
- `decks/folder-create-dialog.tsx`: disabled={!canCreate} disabled={pending} 
- `decks/game-log-form.tsx`: disabled={!result || busy || podPending || dateUnusable} disabled={busy || podPending} disabled={busy} disabled={disabled} disabled={podSizeHeld(n, seats.length) || undefined} 
- `decks/games-filter-controls.tsx`: disabled={none} 
- `decks/games-view.tsx`: disabled={loading || undefined} 
- `decks/import-entry.tsx`: disabled={!canSubmit} disabled={failure?.kind === "addUnsure"} 
- `decks/notes/note-field.tsx`: disabled={!canSubmit && !pending} 
- `decks/notices-body.tsx`: disabled={foot.busy} 
- `decks/pass-sheet.tsx`: disabled={pending} 
- `decks/precons/precon-link-dialogs.tsx`: disabled={chosen === null} disabled={disabled || pending} disabled={pending} 
- `decks/precons/start-precon.tsx`: disabled={!valid || pending} disabled={pending} 
- `decks/provenance-line.tsx`: disabled={pending} 
- `decks/rename-form.tsx`: disabled={!canSave} disabled={isPending} 
- `decks/review-changes.tsx`: disabled={writeBusy} 
- `decks/seat-picker.tsx`: disabled={here || undefined} 
- `decks/shelf-menu.tsx`: disabled={!canSave} disabled={pending} 
- `decks/spine-desktop.tsx`: disabled={!rename.canSave} 
- `decks/spine-mobile.tsx`: disabled={!rename.canSave} 
- `decks/suggestion-tile.tsx`: disabled={isPending} 
- `decks/top-off-frame.tsx`: disabled={inflight || tickedCount === 0} disabled={inflight} disabled={props.disabled} disabled={tickedCount === 0 || inflight} 
- `decks/update-entry.tsx`: disabled={!canSubmit} 
- `feed/feed-item.tsx`: disabled={sharing.busy} 
- `home/feed-offer.tsx`: disabled={on.length === 0} 
- `sets/set-grid-view.tsx`: disabled={!anyFilterOn} disabled={!clearLive} disabled={disabled} disabled={o.disabled || undefined} disabled={o.disabled} 
- `social/friend-share-empty.tsx`: disabled={pending} 
- `social/trade-confirm.tsx`: disabled={busy || (preview === null && phase !== "failed")} disabled={busy} disabled={receipt.phase === "undoing"} 
- `social/trade-sheet.tsx`: disabled={line.oracleId === compose.agreed} 
- `social/trade-tab.tsx`: disabled={held} 
- `social/trades-head.tsx`: disabled={held} 
- `ui/filter-panel.tsx`: disabled={disabled} disabled={option.disabled || undefined} disabled={selected.length === 0} 

## 3. Sweep: remaining `disabled:opacity-*` (35 to 80) by file
Each unavailable one moves to `UNAVAILABLE` (0.5; `_TONED` / `_TEXT` where its ink is accent or danger). Each waiting one moves to `waiting()` + the busy edge. Round 2: filter values (C9) and tracker controls (C13) move to 0.5 too; their list is `../design_handoff_the99_undim_chassis_tracker/SURFACES.md`.
- `cards/card-combo-sheet.tsx`: 1
- `cards/fits-rows.tsx`: 2
- `collection/add-cards-sheet.tsx`: 1
- `collection/add-line.tsx`: 1
- `collection/confirm-modal.tsx`: 2
- `collection/edit-copies-sheet.tsx`: 2
- `collection/history-list.tsx`: 1
- `collection/revert-confirm.tsx`: 2
- `collection/review-screen.tsx`: 5
- `collection/scan/photo-list.tsx`: 2
- `collection/scan/scanner-view.tsx`: 1
- `collection/short-deck-chooser.tsx`: 2
- `collection/short-deck-warning.tsx`: 2
- `collection/sync-review.tsx`: 1
- `collection/upload-choice.tsx`: 1
- `collection/upload-entry.tsx`: 4
- `collection/upload-reading.tsx`: 1
- `collection/ways-group.tsx`: 2
- `copy-editor/buttons.ts`: 1
- `copy-editor/editor.tsx`: 1
- `copy-editor/tray.tsx`: 1
- `decks/arrange-decks.tsx`: 2
- `decks/auto-tag.tsx`: 1
- `decks/clear-auto.tsx`: 2
- `decks/combos-close-sheet.tsx`: 1
- `decks/create-picker.tsx`: 2
- `decks/create-pre-filled.tsx`: 1
- `decks/deck-card-overflow.tsx`: 1
- `decks/deck-card-tile.tsx`: 2
- `decks/deck-card-undo-tile.tsx`: 1
- `decks/decklist-row.tsx`: 1
- `decks/discard-draft.tsx`: 2
- `decks/game-log-form.tsx`: 1
- `decks/got-it-confirm.tsx`: 1
- `decks/guided/guided-run-view.tsx`: 1
- `decks/import-entry.tsx`: 1
- `decks/maybe-box.tsx`: 1
- `decks/notes/note-field.tsx`: 1
- `decks/precons/precon-pick-view.tsx`: 1
- `decks/precons/upgrade/upgrade-flow.tsx`: 1
- `decks/pull-control.tsx`: 3
- `decks/put-back-control.tsx`: 1
- `decks/receipt-modal.tsx`: 3
- `decks/stand-in-limit.tsx`: 1
- `decks/stand-ins-sheet.tsx`: 2
- `decks/suggested-changes-confirm.tsx`: 1
- `decks/suggestion-tile.tsx`: 1
- `decks/swap-receipt.tsx`: 1
- `decks/todo-card.tsx`: 1
- `decks/token-deck-box.tsx`: 1
- `decks/tokens-shopping-view.tsx`: 2
- `decks/top-off-frame.tsx`: 4
- `decks/top-off-rows.tsx`: 2
- `decks/tuning-panel.tsx`: 1
- `decks/update-entry.tsx`: 1
- `join/join-parts.tsx`: 3
- `landing/demo/demo.tsx`: 1
- `landing/launch-panel.tsx`: 1
- `rule-zero/close-table.tsx`: 2
- `rule-zero/setup-sheet.tsx`: 1
- `rule-zero/swap.tsx`: 1
- `social/friend-landing-buttons.ts`: 1
- `social/friend-wishlist-have.tsx`: 1
- `social/pod-add-friends.tsx`: 1
- `social/pod-card.tsx`: 1
- `social/pod-menu.tsx`: 1
- `social/pods-pane.tsx`: 1
- `tracker/panel.tsx`: 1
- `tracker/sheet.tsx`: 3
- `tracker/spine.tsx`: 1
- `tracker/who-sheet.tsx`: 1
- `ui/button.tsx`: 1
- `ui/checkbox.tsx`: 2
- `ui/credit-button.tsx`: 1
- `ui/undo-row.tsx`: 1

## 4. Waiting drawn as unavailable (native disabled while a save is out)
- `settings/friend-decks-section.tsx`, `settings/news-section.tsx`, `settings/wishlist-section.tsx`: `<Checkbox disabled={saving}>` -> `busy={saving}` (Instant tick, never a dim).
