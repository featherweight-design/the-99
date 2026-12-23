# Readiness Review: Landing page, demo, moments and About, the final refresh

**Verdict:** 🟢 Green for PR 1 (landing page, demo, moments and tours) and PR 2 (About)
**Audited:** 2026-12-23, main 4d048697
**Inherits:** `design_handoff_the99_guided_build/` and its v2 result screen, the landing demo, the moments registry, About's pages

- **Scope:** one landing section, one demo step, one new moment, three copy changes, one About section. No new route, no
  migration, no new switch.
- **States:** the landing section and the demo step are static. The moment shows only to a reader with a deck and no Guided
  run, on a Guided build that is switched on, once.
- **Data:** the example is a stored finished run with no account or deck ids, read from the repo. Nothing on the landing
  page or in the demo reads the database or calls a model.
- **Codebase fit:** the demo step draws the app's own result screen (`ResultView`) with an `example` prop for the words that
  would otherwise speak to the reader. The moment is one registry row and one anchor.

## Engineering clarifications
1. The example lives in its own module, not in the demo's exported file, so a new export of the demo never touches it.
2. The step's chunk loads with the demo, never with the landing page itself.
3. In the finished demo each card in the step opens its details, read free from the catalog.
4. The moment's switch is Guided build's own. It never shows where New deck would not offer the build.
5. About's pictures are taken on Hugh's machine, and its tests pin them, so its PR stays a draft until they are.
6. The demo's saved results are refreshed with free reads first. Anything that needs a paid run is asked first.
