# Look around before signing up (2026-12-29)

Hugh asked for a way to look at the app before joining: a poster or community invite opens straight on an email field and bypasses the landing page. Canvas, approved by Hugh 2026-12-30 00:11Z ("This LGTM"): https://claude.ai/artifact/51GbPR73AyPyZdMg4fjiyM. The proposed screens are in `art/` (`-p` phone, `-d` desktop).

## Calls

- **L1 The link.** `/join/<CODE>`, email step only: "See how it works" under Send code, in the shipped words (`publicPagesCopy.signedOut.tour`) and the page's own link style (`LINKS`, `link(false)`). Send code stays the main press.
- **L2 Where it goes.** The landing page, carrying the code (`/?invite=<CODE>`).
- **L3 The landing, opened that way.** While the code still takes people, every launch panel is the open sign-up panel, and Sign up leads back to `/join/<CODE>`. The demo's end follows by itself (`useOpenSignUp`). A mistyped, full, ended or retired code draws the ordinary landing.
- **L4 Words.** The approved open sign-up ones, with "Create your free account" as the title (Hugh, 2026-12-28: "make" becomes "create").
- **L5 Shop and community codes only.** A friend's QR invite runs out after 15 minutes, so its page has no link.
- **L6 No lone last word.** The panel's text wraps `pretty` and the closing headline is balanced, for every visitor.
