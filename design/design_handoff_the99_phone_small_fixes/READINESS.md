# Readiness Review: Three small phone fixes

**Verdict:** 🟢 Green
**Audited:** 2026-12-22, by the session that drew it (not a cold read)
**Plan PR target:** `feat/phone-small-fixes`

- 🗺️ **Scope** ✅ Which tab, which fields and which pages are each named, and what is left alone.
- 🎭 **States** ✅ Before and after are drawn. At the top, on a sub-page, offline, under a sheet and reduced motion are rules
  P1 to P6.
- 🔌 **Data** ✅ None. The return asks `/api/live`, which reads no database, then redraws the page as a refresh does.
- 🧱 **Codebase** ✅ `reveal()` carries the glide, `SearchField` is the one search input, and the Friends list already redraws
  on focus.
- ♿ **Cross-cutting** ✅ The tab stays a link with its name and `aria-current`. Reduced motion jumps.
- ⏰ **Drift** ✅ Drawn from main at f6289cc6.
- 📝 **Decisions** ✅ Approval dated. No open questions.
