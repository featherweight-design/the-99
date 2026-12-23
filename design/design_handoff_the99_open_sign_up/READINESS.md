# Readiness Review: Open sign-up, and how we use AI

**Verdict:** 🟢 Green for PR 1 (the icon and `/ai`) PR 2 (the three steps), PR 3 (every invite-only line) and PR 4 (source links)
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

## PR 3: the home page and every invite-only line
- **Scope:** the home page's panels, the box on the public pages, the sign-in, store codes, invite QRs, friend links, Add a friend, the Terms, `/llms.txt` and the short sign-in page, all on `OPEN_SIGN_UP_ENABLED`. The launch email's button is not on the switch: that mail is only sent once sign-up is open.
- **Not here:** the privacy page's new line describes the source links' cookie, so it ships with them (PR 4).

1. The panel names the welcome credits only while a new account gets them.
2. The Terms' day is `OPEN_TERMS_UPDATED`: set it to the day the switch goes on, with an About note.
3. A friend link's Join goes to sign-up and comes back to the link, whatever invites its owner has left.

## PR 4: source links in Admin
- **Scope:** the Links section on Admin › People › Invites, `/from/<ending>`, and the privacy page's line about its cookie. No switch: with no link made, nothing is remembered and nothing changes.

1. A link counts for an account only when the account is newer than the visit, so a member opening one is not a sign-up.
2. Each sign-up is in one row: its link, else a store code, else a friend, else No link. A friend link counts when the new account asks through it within a day.
3. Came back is Home opened 7 or more days after the first time, the same measure as the weekly store count. Home's visits are the check-in's record, so they start once the account has cards or a deck, and need the Feedback switch on.
4. The other rows show once there is a link; the counts begin with the first account made after this ships.
5. A refused copy reads "Couldn’t copy" on the press for two seconds.
