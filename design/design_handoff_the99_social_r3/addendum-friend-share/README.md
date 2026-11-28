# The 99 — Share my spares with a friend (Social R3 addendum) · design handoff

`design_handoff_the99_social_r3/addendum-friend-share/` · 2026-11-28 · **R2b, approved by Hugh, 2026-11-28** ("this all LGTM and we can open a PR").
Build from these files once every line has been through `/copy-review`.

**Source of truth.** Social R1 (`design_handoff_the99_social_r1/`, README 14 and Q3: sharing spares is one checkbox on each pod
card); the shipped surfaces on main eb415ab: `friend-head.tsx`, `friend-strip.tsx`, `friend-spares-tab.tsx` (`Empty`),
`pod-card.tsx` (the share label), `ui/checkbox.tsx`, `ui/button.tsx` (`PRIMARY`, `GHOST`, `ACTION_SIZE`),
`settings/spares-section.tsx` (`WhoSees`), `feed/feed-item.tsx`, `home/dashboard.tsx`, `shell/nav.tsx`, `lib/copy/{social,feed,push,settings}.ts`.

Canvas (Design artifact, account 1): https://claude.ai/artifact/FCaB1EjC57hsSgxJmSJSFd

**Locked by Hugh (2026-11-28).**

- A per-friend share, `Share my spares` on the friend's page, beside the pod checkboxes. Off by default.
- One share grants viewing, spare requests and trades.
- A friend who isn't shared with sees an explanation plus `Ask {name} to share`. That notifies the sharer, who answers by turning the share on.
- The ask is rate-limited.
- R2b: the label is `Share my spares`, with no name: a long name would wrap it, and the page and the notification already name the friend.

## The answer in one line

The box sits on the friend's page, under the head and above the tabs, as the pod box sits on the pod. A friend you
don't share with finds your spares face down, with one press to ask; you get the ask on Home and as a push, and answer
it with one press that shares. Settings › Spares lists everyone who sees them, pods and friends together.

## Files

| File | What |
|---|---|
| `Main.dc.html` | The calls, the questions (all answered as drawn), engineering notes. Start here. |
| `Play.dc.html` | Prototype: ask on Colin's Spares tab, then share from Colin's Home. |
| `T-Phone.dc.html`, `T-Desktop.dc.html` | The box on the friend's page: off, on, asked, a pod already shares, on with a pod too. |
| `E-Phone.dc.html`, `E-Desktop.dc.html` | Friend › Spares empty: not shared, asked already, shared with no spares. |
| `W-Settings.dc.html` | Settings › Spares › Who sees them at 23 friends: collapsed, Show all pressed, nobody; phone and desktop. |
| `N-Ask.dc.html` | The ask on Home (open, answered), the push, where a tap lands, desktop Home, the asker told, the desktop banner. |
| `STATES.md` | Every state, where it is drawn, its rule. |
| `READINESS.md` | Verdict and engineering needs. |
| `copy strings.ts` | Every new string, for `/copy-review`. |
| `previews/*.webp` | Each board rendered flat (Play is interactive; open it on the canvas). |
| `art/`, `support.js`, `canvas.json` | Art crops the boards draw, the runtime, the canvas index. |
| `scratch-gen/` | `gen.py` writes every board (`--files` for this folder's `art/` paths); `prevshot.js` renders the previews. |

## Calls

### The box (T)

| # | Call |
|---|---|
| T1 | **On the friend's page, under the head and above the strip.** `Share my spares`, the pod card's own `Checkbox` and 44px label (13px, `--fg-body`), 10px under the head; desktop holds it to 520px, left with the name. Every tab shows it; the Spares tab under it stays the friend's. Off by default, no confirm, saved on press with the pod card's busy state. Spoken name: `Share my spares with Colin`. |
| T2 | **A faint mono 11px line only when it says something**: on, `Colin can see them, ask for one and offer a trade.`; off but a pod covers it, `Colin already sees them through Tuesday Pod.`; on and a pod too, `Colin also sees them through Tuesday Pod.` Off and nothing else: no line (R1 G10). |
| T3 | **An open ask shows on the row**: the accent diamond and `Colin asked to see them · 2 days ago` in `--accent-text`. Ticking the box answers it: the ask closes and its Home row turns into the receipt. |
| T4 | **One grant, three powers**: a direct share opens viewing, spare requests and trades, exactly what a shared pod opens today. It belongs to the friendship, so unfriending deletes it. The grants add up: unticking never hides spares a pod still shares. |

### Friend › Spares, empty (E)

| # | Call |
|---|---|
| E1 | **The Spares tab draws no figure** while the friend shares nothing with you (today it draws 0, which reads as "no spares"). Shared and empty: 0. |
| E2 | **Not shared**: the shipped `Empty` box (dashed, 12px radius) with a fan of three card backs and the friend's face over them. `Colin’s spares are face down` / `Colin hasn’t shared them with you yet. Once they do, you’ll see every card they have spare, and can ask for one or offer a trade.` `PRIMARY` (bone) `Ask Colin to share` at `ACTION_SIZE`, full width on a phone; mono `Colin gets one notification. You can ask once every 14 days.` Desktop: the fan left, the words at their 600px measure. |
| E3 | **Asked**: the same fan with the accent diamond on the face. `You asked Colin to share on Nov 26. When they turn it on, their spares show here.` The press stays, held: `GHOST` `✓ Asked`, disabled; `You can ask again on Dec 10.` |
| E4 | **Shared, no spares**: the cards turn over, dashed and blank. Today's `Colin has no spares to show`, body `Colin shares with you. When they have a copy no deck of theirs is asking for, it shows here.` No press. |
| E5 | **The tab's line names a direct share**: `Shared with you.`, or `Shared with you and Tuesday Pod.` (today `Shared with {pods}.`). |

### Who sees them (W, Settings › Spares)

| # | Call |
|---|---|
| W1 | **Replaces the `Offered to {pods}` pointer box** with one list of friends, each with how they see them (`Directly`, `Tuesday Pod`, `Directly · Tuesday Pod`), faces 30, 52px rows, a › to their page. The count line names the split: `23 friends see your spares: 3 directly, 20 through Tuesday Pod and Friday Night.` Friends only: a pod member who isn't your friend never sees your spares, so is never listed. |
| W2 | **Three groups for a long list**: open asks first (accent line, no band), then `DIRECTLY · 3`, then `THROUGH YOUR PODS · 20`, each band mono 9.5px uppercase on `--surface-sunken`; name order inside each. A friend shared both ways sits under Directly with both in their line. |
| W3 | **Eight rows, then `Show all 23`**: the box's foot is a 44px press that opens every row in place and becomes `Show fewer`. Nine rows or fewer: no foot. |
| W4 | **Pointers, never switches** (the shipped Settings rule): a row opens that friend's page, where the box is; the line under the box keeps `You choose on each pod, and on each friend’s page.` + `Friends ›`. Nobody: `Nobody sees your spares yet.` / `Share them with a pod in Friends, or with one friend from their page.` + `Friends ›`. |

### The ask (A, N boards)

| # | Call |
|---|---|
| A1 | **A new stored feed kind with its push kind**, `Friends asking to see your spares` in Settings › Notifications, on by default as spare requests are (G4). |
| A2 | **The Home row**: a card back for its picture with the asker's face badge (the spare request's composition, no card yet); kicker `SPARES ASK` in the accent while open; `Ash asks to see your spares` / `One share lets Ash see them, ask for one and offer a trade.` Press: `PRIMARY` `Share my spares` (spoken `Share my spares with Ash`), under the words: Home's right column draws the compact row at every width. ✕ hides it; the asker is never told. |
| A3 | **One press shares**, and the row becomes its receipt: `You share your spares with Ash` / `Ash can see them now. Change it on Ash’s page ›`. Ticking the box on the page does the same to the row. |
| A4 | **The push**: title as the row, body `Share them from Ash’s page.` A tap opens Ash's page with the share row washed (Settings' hash wash). A tap never shares. |
| A5 | **The limit**: one open ask per pair; a new one 14 days after the last, whether it was answered, hidden or ignored. The server holds the date; the held press and its line read it. |
| A6 | **The asker is told** when the share turns on: a row on their Home, `Colin shared their spares with you` / `Colin has 212 spares. 3 are on your wishlist.` + `See Colin’s spares ›`, and its push. Same kind. |

## Decisions log

- **R1 (2026-11-28)**: drawn as above with the box labelled `Share my spares with {name}`, Settings for five friends, and placements not taken as a board.
- **R2 (Hugh, 2026-11-28)**: Settings drawn at 23 friends (groups, eight rows, Show all). Every board redrawn on the shipped shell: the 62px icon rail (crowned 99, search and its rule, 38px slots, `?`, the 30px account circle), the phone's 79px header and 74px tab bar. The not-taken board removed (Hugh prefers the pick alone).
- **R2b (Hugh, 2026-11-28)**: the label drops the name, on the page and on the Home press. Approved.

Open questions R1 asked, all taken as recommended with the approval: Q1 the box on the friend's page; Q2 14 days; Q3 tell
the asker (A6); Q4 eight rows before Show all; Q5 no "sees your spares" mark on the /friends rows.
