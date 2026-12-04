# Why a password fails · copy for /copy-review (DRAFT, R1, 2026-12-04)

US English, no em dashes, cut-first. `signInCopy` and `strengthCopy` keys. Lines take the shipped slot (`SignLine`, `role="alert"`).

| Key | Where | Trigger | Today | Draft |
|---|---|---|---|---|
| `tooShort` | Q1, K5 | under 8 (our pre-check), `form_password_length_too_short` | Use at least 8 characters. | That password is too short. Use 8 or more characters. |
| `tooWeak` | Q1, K5 | `form_password_not_strong_enough` | That password is too easy to guess. Try a longer one, or a few words together. | That password is too common, so it’s easy to guess. Try three or four words together. |
| `breached` | Q1, K5 | `form_password_pwned` | That password has appeared in a data breach, so it can’t be used. Choose a different one. | That password was in a data breach, so it isn’t safe. Choose one you don’t use anywhere else. |
| `hasEmail` (new) | Q1, K5 | our pre-check: holds the email's name (4+ chars) or the whole address | (none: Clerk takes it) | That password has your email in it. Choose one without it. |
| `tooLong` (new) | Q1, K5 | `form_password_length_too_long`, `form_password_size_in_bytes_exceeded` | We couldn’t do that. Try again. | That password is too long. Use 72 characters or fewer. |
| `paused(wait)` (new) | K2 | 429, `user_locked` (wait from Clerk, `waitPhrase`) | lock: That email or password isn’t right. 429: We couldn’t do that. Try again. | Too many tries. Try again in {14 minutes}. |
| `pausedNoWait` (new) | K2 | the same with no wait | as above | Too many tries. Try again in a few minutes. |
| `wrong` | K2 | wrong password, unknown email, code-only | That email or password isn’t right. | Unchanged. |
| `strengthCopy.guideChecking` (new, sr-only) | guides | third guide while the estimator loads | (none) | , checking |
| `strengthCopy.guideFailed` (new, sr-only) | guides | the guide a refusal names | (none) | , not met |
