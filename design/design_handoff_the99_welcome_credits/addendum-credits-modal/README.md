# The 99 · Welcome credits · addendum: one credits modal (D9)

**Approved by Hugh, 2026-12-05, with row option B** ("I like B as well, let's open a PR"). Supersedes the welcome R2 `Where credits work` sheet and walkthrough follow-ups 11.12's `What uses credits?` sheet: both become this one modal.

Hugh's D9 prompt: the two modals that explain where credits are spent have drifted; bring them into alignment. He liked that Home's sheet gives places to use credits, and found the newer sheet cleaner.

**About these files.** The boards are design references in HTML; open them with `support.js` beside them. Every frame is the app's own components (ModalChrome, the With credits card, CreditTips' ⓘ, GetMoreLink, Lock) built from main 4d8b6fa with `scratch-gen/credits-modal.tsx` added, Amonkhet theme, rendered headless at 390 × 844 and 1300 × 900 (desktop cropped around the dialog). No new tokens, no new motion, no new dependencies. Canvas: https://claude.ai/artifact/MsiWiE78qnFJxb2vEyZArn

| Read | For |
|---|---|
| **`Main.dc.html`** | The answer, C1–C12, E1–E5, the two shipped modals for reference. |
| `Phone.dc.html` | 390 sheet in option B: full length, at the fold, no credits left, ⓘ open, before a collection, cards with no deck. |
| `Desktop.dc.html` | 520 dialog in option B: with a deck, no credits left, ⓘ open, from /credits while expiring; the shipped two for reference. |
| `Options.dc.html` | The record of Hugh's R1 note (Try it stacked over the cost looked awkward): rows A, B and C. **B was picked**; A and C are not to be built. |

## The answer

**One modal, not two.** Nothing about the two jobs needs a second surface: both say what spends a credit and what doesn't. The reconciled modal takes the cleaner sheet's frame (the 520 ModalChrome sheet, the bordered _With credits_ card with its chip, the ⓘ on each row, one cost column, a _Free, always_ group) and carries the older sheet's places into it: every row keeps its where-it-lives line, and that line is now the press (option B, picked by Hugh 2026-12-05). Every entry point opens it, with the same content; only the reader's facts change it.

## Rulings

| # | Ruling |
|---|---|
| C1 | **One component replaces both.** `WhereCreditsWork` (SocialModal 440) and `WhatUsesCreditsSheet` (ModalChrome 520) become one modal on ModalChrome, width 520, `fit`: a phone sheet sized to its rows, a 520 dialog on desktop. |
| C2 | **Title: Where credits work.** The shipped welcome title, since the rows now say where. The link phrases stay as shipped: _What uses credits?_ on every credit line, _Where they work_ on the Home strip and the Welcome cell. |
| C3 | **Order:** the status line (C8), the _With credits_ card, the _Free, always_ group, then the foot (C9). |
| C4 | **A row is two lines (option B, Hugh 2026-12-05).** Line 1: the name with its ⓘ, and the cost at the right, as the cleaner sheet draws it, so costs read as one column. Line 2: the where line, and it IS the Try it: _A deck’s Tuning tab ›_ in accent mono with an --accent-dim underline, a 24px-tall target (44px on a phone by its padded hit area), linking to the tool's landing. No separate Try it word and nothing stacked at the right. A row with no landing keeps a plain faint where line. Accessible name of the link: Try {tool name}, {where}. Reading order: name, cost, where. This supersedes the welcome sheet's Try-it-above-the-pill layout (R1b 2026-11-12). |
| C5 | **Words.** Names and where lines are the in-app rows' (`writtenForYouCopy`); each ⓘ opens the landing's tip for that tool, as today. Costs are full units in Hugh's form: _1 credit_, _1–2 credits_ (Suggested changes), _2 credits_ (Upgrade this precon); the card's chip stays _1–2 per run_. The public landing keeps its own column (it has no places to send a reader). |
| C6 | **Try it follows the reader's decks, from every entry point** (the shipped welcome-sheet rule). Before a collection: no where line is a link, the lock line _Opens once your cards are in_ once. Cards, no deck: Help me choose and Upgrade this precon lead with their where lines as links, then the needs-a-deck line once over the rest. With a deck: the where line links wherever a tool has a landing; Which deck needs it most? has none, so its where line stays plain. **Superseded in build:** Which deck needs it most? keeps the shipped `FIND_A_DECK_HREF` landing (`/collection?avail=free`), so its where line is a link with a deck. |
| C7 | **Free, always** (heading, with _No credits needed._ beside it) replaces both the _No credit needed_ line and the one-line footer. Its rows are the free tools with a landing: Consider, Mana Balance (new row) and Find a deck, each with its where line as the link and no cost text, since the heading already says free. The shipped list of everything else that is free follows as one quiet line. |
| C8 | **The status line**, at the top, says where the reader stands. A live welcome lot: the shipped grant line (_You have 15 welcome credits until January 4. Your free credit each day is spent first._), in --warning when expiring. No credits left: the shipped standing line, _0 of 1 left · reset at 2:01 AM_. Otherwise none. The long _Managing your collection and decks…_ line leaves this modal; /credits and the landing keep it. |
| C9 | **Foot: Get more credits →** (the shipped L4 link) while payments are on, from every entry point except /credits, where the reader already is. It replaces the teaser _See packs and the monthly plan_ here. Payments off: no foot. |
| C10 | **Entry points, all one modal:** Home's strip (_Where they work_), the /credits Welcome cell (_Where they work_), and every _What uses credits?_ link (the credit lines under each press, the Analysis note, the Credits page head). Same rows, same order everywhere. Signed out (the public landing, a public precon) the phrase stays plain text, as shipped. |
| C11 | **No credits left changes only the top and foot.** The rows keep their costs and links: looking at a tool is free, and the tool's own press already says it is out and when it comes back. |
| C12 | **The ⓘ behaves as shipped** (CreditTips): a tooltip floating over the rows below from 768, opening in the list's flow under its row on a phone (A4). It sits right after the name, so it never meets the cost. |

## For engineering

| # | Gap |
|---|---|
| E1 | The credit-uses loader (`CreditUsesContext`) returns what the modal needs beyond `suggestedTwo`/`upgradeUnits`: the welcome-sheet shape and rows (`welcomeSheet`), the welcome facts, the standing line, and whether payments are on, so a credit line opens the full modal. |
| E2 | One component in `src/components/credits/`; welcome-strip, balance and credits-text open it. The rows reuse CreditTips' ⓘ and tip with one new slot (the where line, a link when the row has a landing) rather than a second copy. |
| E3 | Copy: `welcomeFreeCopy` gains Mana Balance (`tuningHubCopy.mana.name`, where _A deck’s Tuning tab_, lands on Tuning) and its _free_ pills and line retire; the sheet teaser string leaves this surface; `landingCopy.credits.suggestedV2` reads _1–2 credits_. Through /copy-review. |
| E4 | The first-run tour's Credits stop (`tourCreditsFor`) and its chips are unchanged. |
| E5 | Tests that read `data-welcome-*` on the old sheet move to the new one; `credit-gates.test.ts` is untouched (the modal reads standing, never compares used and limit). |

## Copy

Every string is shipped except: the Mana Balance free row (name from `tuningHubCopy.mana.name`, where `A deck’s Tuning tab`), the link's accessible name `Try {tool}, {where}`, and `1–2 credits` replacing `1 to 2 credits` in the row cost. US English, no em dashes, credits vocabulary from `src/lib/copy/credits-page.ts` and `creditsCopy`. Through /copy-review (E3).

## Not drawn

Not drawn, covered by the calls: partly spent (C8, the shipped partly line), a paid reader with credits (no status line), payments off (no foot, C9), Upgrade off or Suggested changes v2 off (row gone, chip and cost fall back to _1 per run_ / _1 credit_), the Low Sun and First Frost themes (tokens only). Fixtures: one deck, Upgrade on, v2 on. Prices, buying and the allowance rule are out of scope.
