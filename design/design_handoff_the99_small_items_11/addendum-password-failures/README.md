# Small items 11 · addendum: why a password fails (R1)

**2026-12-04. Status: R1 approved by Hugh (2026-12-04, "This LGTM please open a PR").** Brief: Hugh's prompt "Sign-up and sign-in, why a password fails (C5 / 1.5)". Extends Q1 (sign-up), K5 (choose a new password) and K2/P3 (enter your password) in `../Sign-In.dc.html`, and the live strength panel in `../addendum-password-strength/`. The third guide's logic fix ("Not a common word, name or date" never passing for some good passwords) is engineering's and is not drawn.

## Boards

| Board | What it shows |
|---|---|
| `Main.dc.html` | Calls C1 to C8 and the copy table |
| `SignUp-Phone.dc.html` | Q1 at 390: Q2 too short, Q3 too common, Q4 breach, Q9 has your email; K5 with the same line |
| `SignUp-Desktop.dc.html` | Q2, Q3, Q4, Q9 at 1280×800 |
| `SignIn.dc.html` | K2 at 390: P3 (shipped), T1 too many tries (14 minutes, 1 hour), T2 no wait, today's failed line; P3 and T1 at 1280 |
| `Rows.dc.html` | Guide marks open, checking, pass, fail; phone with the keyboard open; desktop focus |

Every frame is the shipped components (FriendCard, NewcomerColumn, Field, SignLine, StrengthPanel, press, LINKS) rendered with the shipped CSS in Low Sun. The proposal is in `scratch-gen/proposal.diff` (panel marks and copy), for reference only.

## Calls

1. **C1 One reason, then what to do.** Every refusal names why in a few words, then the next step, in the shipped slot under the meter with the danger edge. The meter empties, as today.
2. **C2 The guide it names fails.** Too short fails *8 or more characters*. Too common and has your email fail *Not a common word, name or date*. A breach and too long name no guide; the ticks stay true and the line carries it.
3. **C3 Has your email is our check.** Clerk has no code for it. On the press, next to today's under-8 pre-check (`sign-up-flow.tsx` make), a password holding the email's local part (4+ characters) or the whole address, case-insensitive, gets `hasEmail` and is not sent. The press still never locks.
4. **C4 Too long is copy only.** `form_password_length_too_long` and `form_password_size_in_bytes_exceeded` get `tooLong` in `passwordLine`.
5. **C5 Wrong and no account stay one line.** P3 as shipped (Hugh, 2026-11-11). Forgot password and Email me a code are the next steps under it.
6. **C6 Too many tries.** A 429 and `user_locked` read the same words, with Clerk's wait through `waitPhrase` (*a few minutes* when none comes). `user_locked` leaves `WRONG`. No danger edge; presses unchanged. A press during the pause shows the line again with the time left.
7. **C7 Four guide marks.** Open and pass ship. Checking: a dashed `--fg-muted` ring on the third guide only, while the estimator loads and the field holds text; turns slowly under `motion-safe`. Fail: `--danger` fill with `✕` in `--bg`, after a press only, on the guide named; clears with the line on the next keystroke.
8. **C8 Keyboard open.** On focus, phones bring the Password label 12px under the top of the visible area, so field, meter, slot and guides clear the keyboard. A refusal lands inside that block, so nothing jumps. Desktop doesn't move.

## Copy

`password-failures · copy strings.md` (DRAFT for /copy-review).
