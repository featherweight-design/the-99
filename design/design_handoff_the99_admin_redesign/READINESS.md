# READINESS: Admin redesign

**Verdict: Green** (R1–R4 approved by Hugh 2026-12-20; R4 7:41 PM CT)

## Scope for the build
- Routes: `/admin` = Today; `/admin/money` (`?view=revenue|breakdown`), `/admin/people` (`?view=groups|invites`) or
  the existing pages under the switch; old `/admin/payments`, `/admin/models`, `/admin/accounts`, `/admin/groups`,
  `/admin/invites` keep working (redirect or render under the right tab). `?month=` carries across Money.
- Today loader: counts for Needs you (new problem reports, open disputes, paused buyers, killed flags, Monday's Lore
  draft, caps past 80%, Anthropic/Clerk read failures), this month's tiles, newest feedback, recent flag changes.
- Elsewhere links: one file (`src/lib/admin/elsewhere.ts`), no env vars.
- fwd-costs tile: read the current month's `data/<month>.json` from the private fwd-costs repo with the admin's existing
  GitHub token; a failed read draws *not read* and never breaks Today.
- Feedback done: new nullable `done_at` column (migration), Mark done / Reopen actions (Instant + Undo toast), Open /
  Done pills, `?account=` filter for the account page link, Copy as issue (no name, no email).
- Admin push `admin_attention`: owner only, ≤1 an hour, counts + masked name, opens `/admin`, respects quiet hours.
- Cuts: System ceiling (row, dialog, setting writes), label runs, eval ledgers, Payments Model spend tile, Credits
  granted table, Tuning hub tile, Overridden filter.
- Fix `MODEL_ROWS` drift (Guided build, Suggested changes v2, Upgrade this precon).

## Privacy
Feedback text and names under `ph-no-capture` as today; the account page shows counts only; the push and Copy as issue
carry no player words beyond the report itself and no name or email.

## Tests to update/add
costs-view, costs-detail, models-view, payments-view, feedback-list, flags-list, account-page(-rule), accounts,
pages.test (routes), feedback actions (done/reopen), the push rule (owner only, hourly cap, copy), Today loader rule.
