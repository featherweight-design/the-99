# Synopsis modals: the head (D5)

Design canvas: https://claude.ai/artifact/AM8n8hYJGQGcVL3kWLKLDV (boards in this folder; images in `art/`).
Status: **Approved by Hugh 2026-12-04** ("This LGTM"), R1. Every frame is the shipped modal with `scratch-gen/proposal.diff` applied, built from
main 4d8b6fa and rendered with the fixtures in `scratch-gen/entry.tsx` (Amonkhet theme, 390 and 1300).

Sources read: `design_handoff_the99_overview_stages/README.md`, `design_handoff_the99_walkthrough_followups/README.md` (8.5:
the Overview modal's commander-art head and the ◆ section headings), `src/components/decks/{synopsis-overview,synopsis-version,
synopsis-body}.tsx`, `src/components/decks/precons/{precon-overview,open-precon-view}.tsx`, `src/components/landing/precon-card.tsx`.

Closed and untouched: the section headings and their order (walkthrough follow-ups). Called here: the head of the Versions and
precon modals.

| Board | What |
|---|---|
| `Main.dc.html` | The answer, the calls, the Overview modal's head as shipped, engineering notes, gap report |
| `Versions.dc.html` | Versions synopsis modal, 390 and 1300, with shipped for reference |
| `Precon.dc.html` | Precon synopsis modal, 390 and 1300; the no-art head, 390 and 1300; shipped for reference |

## The answer

**All three modals share one drawn head, and the commander art stays on all three.** The head is the Overview modal's (8.5):
kicker, the Overview title and the close, then the commander's art band fading into the sheet. Each modal keeps its own shipped
kicker line.

## Decisions log

| # | Call |
|---|---|
| H1 | One head, the Overview modal's atoms: `ModalChrome`'s `eyebrow` head and the same `ArtBand` (150px desktop, 112px phone). No new head drawn. |
| H2 | Each kicker is its modal's shipped line: `synopsisCopy.version.aside` ("version 3 · committed Nov 18, 2026"), `preconsCopy.open.overview.modalAside` ("Mutant Menace · written for the precon list"). It moves into the head at both widths; the desktop header `aside` and the phone's faint body line (`data-testid="synopsis-aside"`) go, as 8.5 did for the Overview. No new copy. |
| H3 | Versions draws the version's own commander (the one it was committed with, `commanderOracleId`), not the deck's current one. |
| H4 | Precon draws the box's face commander from the precon's own printing (the shown edition; Collector's when that is open). Catalog art, never the reader's copy: a box commander not in the collection draws the same band. Matches the precon page's head thumbs. |
| H5 | No art: if the face commander's printing has no art crop, the next head commander's is used (a pair); if none has one, the band is left out and the head is kicker + title, exactly as the Overview modal renders today with no art. No placeholder, no box art, no reserved space. The commander card beside the paragraph drops too, as shipped. |
| H6 | Below the head nothing changes: the Versions record line stays the body's first line, under the band. |
| H7 | The landing's precon card opens the same `PreconSynopsisModal`, so it gets the head too, from the crop the card already draws. Teaser footer unchanged. |

## For engineering

- E1 `fetchVersionSynopsis` / `readVersionSynopsis` return `commanderArtCropUri` for the version's commander; `VersionOverviewLink` passes it as `commanderArt`.
- E2 Precon page: `PreconOverview` takes `commanderArt`; `open-precon-view` hands it the art crop of the first head commander that has one, in the shown edition's printing. `row.commanders` and `OpenPreconCard` carry `imageUri` only today, so the read adds the art crop.
- E3 `VersionSynopsisModal` and `PreconSynopsisModal` take `commanderArt` and pass the kicker as `eyebrow`; the `synopsis-aside` span goes (no test reads it).
- E4 A partner pair draws the first commander's art, as the Overview modal and the deck header do.

## Gap report

- Not drawn (covered by the calls): a partner pair (E4), the Collector's Edition (H4, its printing), the landing's precon modal (H7, same component), version modal states (it has only present).
- Fixture text: HD - Ghalta stomps and the Mutant Menace body were written for the drawing with cards we have art for. Mutant Menace and The Wise Mothman are real; that body is not its real Overview.
- Data the build needs that is not read today: E1 and E2.
- No new copy strings.

## Files

The `.dc.html` boards (images from `art/`), `canvas.json`, `art/`, `scratch-gen/` (`HOW.md` has the recipe; `proposal.diff` is a reference, not code to apply blindly).
