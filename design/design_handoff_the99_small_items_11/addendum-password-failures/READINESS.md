# Readiness Review: Why a password fails (small items 11 addendum, R1)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-04, against `origin/main` at `781da6f`
**Related:** Hugh's prompt C5 / 1.5; parent handoff `design/design_handoff_the99_small_items_11/` (Q1, K2, K5, P3) and `addendum-password-strength/`

## Summary

Buildable on today's code with eng-side clarifications. Every surface exists as named: `passwordLine` and `isPasswordRefusal` (`src/components/sign-in/auth-parts.tsx:79-89`), `StrengthPanel` (`strength-panel.tsx`), K2's `withPassword` (`sign-in-flow.tsx:215-236`, `WRONG` at :43), Q1's `make` with its under-8 pre-check (`sign-up-flow.tsx:193-194`). No server, schema or token change. Open items are wording review and three Clerk facts to confirm.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Q1, K5 refusals; K2 sign-in failures; guide row states with focus and keyboard. The third guide's logic fix is out (engineering, per the prompt).
- ✅ P3 stays one line (Hugh 2026-11-11, Ruling 2: nothing says whether an email has an account).

### 🎭 State coverage
- ✅ Q2, Q3, Q4, Q9 at 390 and 1280; K5 parity; P3, T1 (two waits), T2, failed at 390, P3 and T1 at 1280; marks open, checking, pass, fail; keyboard open three ways; desktop focus.
- 🟡 `tooLong` is copy only (rare). Same slot as Q4: no guide fails.
- 🟡 N1 (`cantUse`) and the code screens are unchanged and not redrawn.

### 🔌 Data contract
- 🟡 **Clerk's wait.** T1 reads `meta.lockout_expires_in_seconds` on `user_locked` and the `Retry-After` header on a 429. Confirm both reach the client through `@clerk/nextjs` 7.10; if either is missing, that case shows T2. Note `codesOf` returns `[]` for a 429 today (auth-parts.tsx:83), so the 429 branch reads the status, not a code.
- 🟡 **72 characters.** Confirm the instance's maximum before shipping `tooLong`'s number; read it from one constant beside `MIN_PASSWORD`.
- 🟡 **Has your email** is client-only (C3). Clerk would accept such a password; our check refuses it before `signUp.create`/`update`. K5 has only the address, which is enough.
- ✅ `form_password_pwned`, `form_password_not_strong_enough`, `form_password_length_too_short` already map.

### 🧱 Codebase fit
- ✅ Tokens `--danger`, `--fg-muted`, `--fg-faint`, `--accent`, `--bg`, `--fg-body` exist in all six themes. The fail mark reuses the met mark's shape.
- ✅ `waitPhrase` (`src/lib/copy/wait-phrase.ts`) already serves `joinCopy.limited`.
- 🟡 `isPasswordRefusal` must include `hasEmail` and `tooLong` so the meter empties and Q1's line takes the panel slot (proposal.diff does this).
- 🟡 Tests asserting today's three lines move: `sign-up-flow.test.tsx`, `sign-in-flow.test.tsx`, `strength-panel.test.tsx`, `auth-parts.test.ts`.

### ♿ Cross-cutting
- ✅ Lines keep `role="alert"`; the polite strength line stays quiet while one shows (shipped).
- ✅ sr-only row states: *checking*, *not met* (new, DRAFT).
- ✅ Checking's turn is `motion-safe` only.
- 🟡 **Privacy residue (C6).** `user_locked` only ever answers a real account, so T1 after many tries on one email hints that it exists. The words never say *account* and match a 429's, which any email can get. Accepting this follows Clerk's lockout; the alternative (keeping P3 on a lock) leaves the player retrying for an hour with no reason.

### ⏰ Drift from reality
- ✅ Audited on today's main; every file and constant above exists as named.

### 📝 Decision log
- ✅ Calls C1 to C8 in the README and on Main. Approved by Hugh, R1, 2026-12-04.

## Gaps requiring a Design round-trip
None.

## Eng-side clarifications
1. **Fail mark source.** `StrengthPanel` takes `failed`: `length` for `tooShort`, `common` for `tooWeak` and `hasEmail`, none otherwise. Derive it from the line in the flow, not from the reading.
2. **Checking.** `usePasswordStrength` exposes whether the estimator has loaded; the panel shows checking on the third guide while it hasn't and the field holds text. A failed load stays checking until the retry, then falls back to open (today's unscored rule).
3. **Has your email check.** Case-insensitive; local part only when 4+ characters (so *al@…* doesn't refuse every password with *al*). Runs before Clerk, beside the under-8 pre-check.
4. **Too many tries.** 429 or `user_locked` → `paused(waitPhrase(ms))`, else `pausedNoWait`. Remove `user_locked` from `WRONG`. No danger edge on the field.
5. **Keyboard.** On the new-password field's focus at phone widths, scroll the label to 12px under the visual viewport's top (`scroll-margin-top` + `scrollIntoView({ block: "start" })` after `visualViewport` resize). Do nothing on desktop.
6. **Copy** goes through /copy-review before build (table in `password-failures · copy strings.md`).
