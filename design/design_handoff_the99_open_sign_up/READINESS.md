# Readiness Review: Open sign-up, and how we use AI

**Verdict:** 🟢 Green for PR 1 (the icon and `/ai`) and PR 2 (the three steps); PRs 3 and 4 add their own clarifications here when they are built
**Audited:** 2026-12-22, main 6a6c88ba
**Inherits:** the Terms and Privacy pages' layout, `design_handoff_the99_credits_modal/`, `design_handoff_the99_strangers_join/` (J4)

- **Scope (PR 1):** one icon on five surfaces, one static page, three links in the footers.
- **States:** closed, hovered, pinned open, at the screen's edge, and by keyboard. The icon is absent where nothing was
  written (no Overview yet, no write-up).
- **Data:** none. The page is copy.
- **Codebase fit:** the page is a `LegalDoc` drawn by `LegalPage`; the icon sits in the heading slots the surfaces share.

## Engineering clarifications
1. The page is public, so it is listed in `src/proxy.ts`, the pending routes and the Sentry route patterns.
2. The page's text lives in the copy editor's legal area; the icon's words are in `src/lib/copy/ai-use.ts`.
3. The icon's panel holds a link, so it is a small popover, not a tooltip: a press pins it, and Esc or a press elsewhere
   closes it.

## PR 2: the three steps
- **Scope:** `/sign-up` with no invitation, a dead invitation's page, and the way back from Google, on the switch `OPEN_SIGN_UP_ENABLED` (off).
- **States:** the boards' own, plus: back from Google while Clerk loads (Google's press busy), a sign-up Clerk no longer holds (back to the first step with the failed line, the email kept).

1. Clerk's enumeration protection must be on: it is what emails a member who types their own address. Restricted mode must be off. The switch's description says both.
2. Clerk's bot check needs its UI, fetched only by a document loaded at `/sign-up`, so every link there is a full page load (`SignUpLink`).
3. Both emailed presses are padded, so a fast answer never says whether an email has an account.
4. The name step always asks for the name on an emailed sign-up. After Google it asks only for what Google did not send.
