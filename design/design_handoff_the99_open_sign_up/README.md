# Open sign-up, and how we use AI (2026-12-22)

Sign-up opens to everyone in a soft launch about January 28. This handoff covers the sign-up steps, the words that change
with them, the home page, the Admin source links, and the "AI" icon with its public page.

Canvas: https://claude.ai/artifact/MRQys7tWmBTa8ELWss8Mzr. Rendered from main 9e4dd175 with `proposal.diff` on top.

**Approved by Hugh 2026-12-22 ("Everything LGTM, please proceed with implementation").**

## Boards
| File | What it holds | Ships in |
|---|---|---|
| `AI.dc.html`, `Icons.dc.html` | The `/ai` page and where the icon goes | PR 1 |
| `Main.dc.html`, `States.dc.html` | The three sign-up steps and their states | PR 2, behind an Admin switch that stays off |
| `Home.dc.html`, `Elsewhere.dc.html` | The home page and every invite-only line that changes | PR 3, on the same switch |
| `Links.dc.html` | Source links in Admin | PR 4 |

## The calls for PR 1
- **The icon** is "AI" in a small box beside the heading. Hover, press or Enter shows *Written with AI, may be
  inaccurate* and a link to `/ai`.
- **Where it goes:** commander write-ups, Overviews (your decks and precons, and their full-Overview modals), and once in
  Where credits work, where the words are *Uses AI, may be inaccurate*. **Not on tool results** (Hugh's adjustment): the
  reader pressed for those, so a mark on each one repeats what they know.
- **The page** (`/ai`) uses the Terms layout and is linked from the home page, Privacy and Terms.
- **Held back:** the approved line that says lore is written by a person joins the page when the first commissioned piece
  is out (about February 15).

## The calls for sign-up (PRs 2 to 4)
- Three steps: email or Google; the six-digit code; first name and password. Buttons say *Sign up*, never *Sign up free*.
- Clerk sends no code to an email that already has an account, so the code screen describes both cases and never says which.
- Store codes keep working after sign-up opens. A dead invitation or a full code leads to sign-up.
- A friend link's Join no longer spends an invite.
- A source link sets a 30-day first-party cookie; visits are counted in the browser.

`proposal.diff` is the code drawn for the canvas, not the shipped code.
