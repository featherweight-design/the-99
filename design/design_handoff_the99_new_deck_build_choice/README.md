# Handoff: New deck build options (R1, 2026-12-20)

Status: **approved by Hugh 2026-12-20** ("This LGTM. Please follow our process to have it deployed."). Canvas:
https://claude.ai/artifact/Laaui338mxft4pqvMfoczb (boards Main, Phone). Every frame is rendered from main 4374c0cf plus
`scratch-gen/proposal.diff`, at phone 390 and desktop 1300, with the real `CreatePicker` (Thranduil, the Elvenking picked,
nine fixture commanders, `scratch-gen/entry-p.tsx`).

## Why

Hugh, 2026-12-20: "Clicking 'Create deck' from 'New deck' should show the same options as from a Commander screen (e.g.
Just the commander, Guided, etc.) but just builds the deck." The picker door of `/decks/new` (`CreatePicker`, create mode)
called `createDeck(commander, name, [], partner)` with no build kind, so it always ran the free fill. The pre-filled door
(`/decks/new?commander=…`, `CreatePreFilled`), reached from the commander page, offers `BuildChoice`.

## What changes

The picker door offers the same `BuildChoice` rows, and its create passes the chosen build kind. Import mode
(`mode: "import"`) is unchanged.

## Decision log

### Locked (Hugh)
- L1 The same options as the commander page's New deck screen; match the existing pattern, no new control.
- L2 Phone and desktop ship together.
- L3 Q1 (phone sheet vs inline) and Q2 (remember last choice) approved as drawn: sheet on phones, always opens on Free build.

### Calls
- N1 The real `BuildChoice` (`src/components/decks/build-choice.tsx`), unchanged: Free build, Guided build (2 credits),
  Just the commander, with its own label "How we build it", copy (`guidedBuildCopy.choice`) and rules: the Guided row dims
  with its reason when credits are short (`guidedChoice` state `short`/`none`) and is not drawn when the offer is null
  (Upgrade switch off, or the read failed). `picks={[]}`, `commanderHref={null}`. Free build is the default, so a press
  that changes nothing builds exactly what it builds today.
- N2 Desktop (≥768): the rows render in the Selected box under the deck name field, only once a commander is picked. The
  box's button label follows the row: `guidedBuildCopy.press[build]` (`Create deck →` for Free and Just the commander,
  `Next · Strategy` for Guided); `Creating…` while pending as today.
- N3 Phone (<768): the dock is unchanged (summary line + `Create deck →`). Its press, when the deck can be created, opens a
  bottom sheet (`ui/sheet` `Sheet` + `SheetHeader`, title = the trimmed deck name, close ✕) holding `BuildChoice` and one
  full-width primary button that builds, labelled as N2. Rows are never drawn in the phone flow: they would add ~460px above
  the list on every pick and move it under the thumb.
- N4 Guided opens the existing `GuidedSheet` (strategy, bracket, cards) as `CreatePreFilled` does; its confirm calls
  `createDeck(…, partnerId, null, "guided", picks)`. On a phone the build sheet closes when the guided sheet opens.
- N5 A partner rides along into every build kind. `createDeck` already takes `partnerOracleId` for all kinds, and the guided
  run reads the deck's partner (`lib/guided/inputs.ts`).
- N6 The picker knows the commander only on the client. The page reads the reader's allowance once at load (the same
  `loadGuidedOffer` read with no commander, gated by `preconUpgradeEnabled(env)` exactly as the pre-filled page gates it;
  null when off or on a failed read, and then no Guided row is ever drawn). On each pick (and partner change) a server
  action reads that commander pair's strategies (`loadGuidedOffer(userId, commanderIds, env)`, same gate, null on failure).
  While it is in flight the Guided row keeps its look and draws the busy edge (`aria-busy`, `aria-disabled`, not
  selectable; pending-pattern K1), then settles to ready, or dims with its reason. A stale reply (an earlier pick's) is
  dropped. The create button is never blocked by it (Free stays the default).
- N7 Picking another commander resets nothing else: the chosen build kind stays. A Guided pick whose offer turns out
  unavailable reads as Free (the pre-filled screen's rule: `build = picked === "guided" && !ready ? "free" : picked`).
- N8 `createDeck` analytics: source `"scratch"` for Just the commander, `"free"` for Free, `"guided"` for Guided, as
  `CreatePreFilled` reports (today the picker reports `"scratch"` for its free fill).

### Not drawn (follow the calls)
- The guided sheet itself: unchanged, as from the commander page.
- Errors: a refused create shows where it does today (the Selected box / dock line); on the phone sheet, in the sheet under
  the rows (error-placement W1, pressed in a sheet).
- Pairing mode (partner list): the rows stay under the name field; the sheet opens only from the dock.

## Files
- `*.dc.html`, `canvas.json`, `support.js`: the canvas (open `Main.dc.html` from disk).
- `art/n1-*.webp`: frames. `scratch-gen/`: the rig, fixture, `proposal.diff` and `HOW.md` recipe.
