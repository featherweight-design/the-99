# Cohesion pass: deck, play and friends (approved R2, 2026-12-19)

Part E1 of the pre-launch plan: one cohesion round over the deck-building, play and friends areas that were due a look. It fixes drift from the app's shipped patterns only. Nothing is redesigned.

Areas: Add a card (deck search quick-add), Search and Ask, Help me choose, Commanders browse, the card details sheet, the Games tab, invites and /join, and the signature card picker. A sibling round covered news, buying and first run (#3976–#3984).

The patterns it lines up with:
- pending pattern K1–K8 (`docs/agents/pending-pattern.md`), with **K2 rewritten in this round** (W1–W4 below);
- error placement W1–W4 (`docs/agents/error-placement.md`), with `MutationError` in `--warning`;
- the focus rule;
- `ZeroState` for empty states;
- `FLOW_TITLE` for flow titles;
- 16px phone gutters.

## Boards

- `Main.dc.html`: every call and the questions. Read it first.
- `Waiting.dc.html`: R2, waiting words on slow presses (Hugh's ruling, 2026-12-19).
- `Building.dc.html`: Add a card, Search and Ask.
- `Choose.dc.html` and `ChooseResults.dc.html`: Help me choose.
- `Commanders.dc.html`: Commanders browse and the card details sheet.
- `Play.dc.html`: the Games tab.
- `Friends.dc.html`, `Join.dc.html`, `Signature.dc.html`: invites, /join and the signature picker.

Every pair is **Today | After**, phone (390) and desktop (1300), rendered from the real components. R1 frames came from main 86d3a404 and R2 frames from main 56cd8f8b. Art is in `art/`: `a-`, `b-` and `c-` are R1, `a2-`, `b2-` and `c2-` are R2, which wins where they differ. Canvas: https://claude.ai/artifact/XQM9MNXbrp7uHfkPGcqD7i

`proposal.diff` is the R2 render sketch against main 56cd8f8b (57 files). It applies cleanly there, but it is a sketch, not code to merge. Its tests are only partly updated, nothing has been run, and it has not been typechecked.

## Calls (R2, approved)

### Waiting words (R2)
- **W1** **Slow presses say what they are doing** (Hugh, 2026-12-19). A press that writes, sends or creates (Send, Save, Confirm, Continue, Make a link, Change commanders, Find commanders, signature save) keeps the busy edge *and* swaps to its waiting word. Its width, fill and ink stay the same.
- **W2** **Quick presses stay edge only**: navigations (Ask tools, Open deck), list reads (filters, Show more, Try again) and quick adds.
- **W3** **Words come back on the presses the sweep took them from**: Invite by email, check-in and report Send, the admin email cards, the launch panel, and the four Add a friend doors (Making a link…). Two fills that went accent-strong while waiting now keep their colour. Deck and game Delete and the friend link landings come back in the build.
- **W4** **K2 in the pending rule is rewritten to say this**, and so is the AGENTS.md line.

### Add a card
- **A1** **Add keeps its look while it adds.** The pressed Add draws the busy edge instead of dropping to half ink. (Code only: the row turns to In deck at once, so no frame.)
- **A3** **No owned match uses the one empty shape** (diamonds, 19px head); Search all cards instead becomes its button.
- **A4** **Owned only takes the standard keyboard ring**, 2px off the switch. Pointer presses draw none, as today.
- **A5** **Partner add**, next door: a refusal is the amber error line, not red mono. The confirm keeps *Changing…* while it writes (slow press).

### Search and Ask
- **S1** **Ask tools opening**: already shipped by the pattern sweep (icon kept, busy edge, Opening spoken). Edge only: it is a navigation.
- **S3** **A new search keeps the old rows at full ink** while it runs (was 50%). The progress bar and Searching… line already say it is working.
- **S4** **The rest of the Ask list stays pressable** while one tool opens; only the pressed row ignores a second press.
- **S5** **Suggested changes reads 1–2 credits**, on Ask, the Tuning tile and Where credits work (was 1 credit · 2 above 10).

### Help me choose
- **H1** **Find commanders keeps its bone look while it reads** and says *Reading…*, with the busy edge (was a grey hairline). Same on the read panel's press.
- **H2** **Results stay at full ink while a new read runs** (were 50%).
- **H3** **Failure marks and the failed tag are amber**, the error colour, not red.
- **H4** **A failed Show more puts the amber line under the button.**
- **H5** **The title takes the flow title size** (22 phone, 28 desktop), and phone gutters go from 18 to 16 in the header, intro, form and History.
- **H6** **No commander fits uses the one empty shape**; Search failed keeps its box (it holds Try again) with the same 19px head.

### Commanders browse
- **C1** **A refused hide or unhide is an amber line under the row that came back**, with Try again, on For you, Discover and Hidden. No toast.
- **C2** **A refused Undo uses the amber line**, not red.
- **C3** **Retry presses in the degraded banner keep full ink while they wait.**
- **C4** **Phone gutters go from 14 to 16** on the commander lists and Hidden; the Discover empty head goes from 18 to 19px.

### Card details sheet
- **D1** **A refused wishlist printing pick now shows**: an amber line under the printings panel (today only screen readers hear it).
- **D2** **A refused deck printing save uses the same amber line.**
- **D3** **One label style in the sheet**: mono 10px, caps, .14em (it had five). See Q2.
- **D4** **Prev and Next at the ends show a plain cursor**, not a pointer.

### Games tab
- **G1** **A filter re-read keeps the list at full ink** (was 50%); the pressed segment draws the busy edge.
- **G2** **Failures stay where they happened**: a failed Show more puts the amber line under the button; a failed filter read puts the line and Try again at the top of the list. No toasts.
- **G3** **No games match uses the one empty shape**, with Clear filters centred. New line: *None of your logged games fit these filters.*
- **G4** **Save this game keeps Saving…** with its look and the edge: unchanged from today (slow press).
- **G5** **The form's fields stay at full ink while it saves**; they are held, not dimmed.

### Invites and join
- **I1** **A refusal in the Add a friend sheet is a line in the sheet**, under the press, with Try again. No toast over the sheet. See Q4.
- **I2** **Not an email uses the amber line**, and the field loses its red border.
- **I3** **Send keeps its fill while sending** and says *Sending…*; the email keeps full ink.
- **I4** **An unavailable card dims to half** (the dashed edge is retired); its reason line stays at full ink.
- **I5** **They're on The 99 says Making a link… in its normal ink and border**, with the busy edge (was accent ink and an accent border).
- **I6** **On /join, Send code, Confirm and Continue keep their fill** and say *Sending code…*, *Confirming…*, *Continuing…* with the busy edge (the fill went accent-strong).
- **I7** **A network failure on /join is the amber line and Try again under the button**, not a toast.
- **I8** **Make a new QR keeps its fill while it waits**, with the busy edge.

### Signature card picker
- **P1** **Saving keeps its words** (row *Saving*, preview *Saving…*) with the busy edge; the dark scrim over a printing tile goes.
- **P2** **A failed save is an amber line in the picker**, under what you pressed. Home's and the friends page's toasts for it go.
- **P3** **A failed search or printings load is the amber line with Try again.**
- **P4** **Hovering a printing draws a solid outline**, not the dashed add-here edge.

### Questions (answered)
- **Q1** **Answered: held rows in deck search stay nameless** (*none free*), as your Dec 12 ruling says; the held-copy rule gets a deck-search exception. A2 is withdrawn.
- **Q2** **One section label style** in the card sheet. Drawn at mono 10px .14em, the app's most common label. **Answered: yes**; the rest of the app is not swept in this round.
- **Q3** **Lines that replace toasts drop their own Try again. tail** where a Try again press sits beside them. **Answered: yes.**
- **Q4** **In the Add a friend sheet the line sits under whichever press failed** (QR or Send), not one banner at the foot. **Answered: under the press**, as error placement W1 says.

## Not drawn, built to the same rule
- Deck and game Delete (`ui/delete-confirm`) get *Deleting…* back. The friend link landings get *Sending…* / *Updating…* back (W3).
- `press-registry.md` rows 65, 73 and 74 are reworded from edge-only to edge plus waiting word.
- `held-copies.md` gets a deck-search exception: the "none free" row stays nameless (Q1; Hugh's 2026-12-12 row-width ruling).
- The K8/O-rule surfaces left to this round by #3984 (`pending-pattern.md`, "Not yet following it"):
  - choose-results re-read: O4, the busy edge at full strength;
  - deck search "already in this deck" rows and applied suggestions: O1;
  - the table-seat zero `FindingMark`: O3.
  Strike each from that line as it ships.
- The sign-up waiting words stay as #3978 left them (SteadyLabel).
