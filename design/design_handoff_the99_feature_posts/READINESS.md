# Readiness Review: New in The 99

**Verdict:** 🟢 Green
**Audited:** 2026-12-26
**Inherits:** Home's lead story, the About index, the copy editor

- **Scope:** a card on Home, `/new`, `/new/<slug>`, a row on About, eight pages of words. One new switch, `FEATURE_POSTS_ENABLED`.
- **States drawn:** Home with the card, phone and desktop; a page with and without the reader's own commanders; the list; About with the row. Not drawn: the card closed (Home as it is today).

## Engineering clarifications
1. The switch off: no card, no row, and `/new` answers 404.
2. The pages are public. Signed out, the app-wide switches decide.
3. Closing the card is Instant; the rest are navigations (`docs/agents/press-registry.md`).
4. The words are drafts for Hugh to rewrite in the staging copy editor, so every line is a copy leaf and a note opens whole. The editor's writing box for a note is new and was not drawn.
5. The dates on Strategies and Lore are placeholders until each feature is on for everyone.
