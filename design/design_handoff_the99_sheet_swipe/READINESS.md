# Readiness Review: Swipe shelves closed

**Verdict:** 🟢 Green
**Audited:** 2026-12-22, by the session that drew it (not a cold read)
**Plan PR target:** `feat/sheet-swipe`

- 🗺️ **Scope** ✅ Which sheets are in, which are not, and where Done stays are each listed.
- 🎭 **States** ✅ At rest and mid-swipe are drawn. Scrolled, stacked, typed text, a running write and a turned seat are rules
  W2 to W6. Reduced motion closes with no slide.
- 🔌 **Data** ✅ None. No schema, action or payload change.
- 🧱 **Codebase** ✅ `useSheetDrag` (`src/components/ui/sheet-drag.ts`) already carries the handle; the swipe joins it, with the
  card sheet's own flick speed and spring.
- ♿ **Cross-cutting** ✅ The ✕, the scrim and Escape are untouched, so the swipe is never the only way out.
- ⏰ **Drift** ✅ Drawn from main after #4102 and #4106.
- 📝 **Decisions** ✅ Approval dated. Hugh was asked whether Done should go from the three other lists and did not ask for it,
  so it stays.
