# READINESS: token scan pick addendum (R1)

**Verdict: Yellow.** Approved R1 by Hugh 2026-12-11. The UI is fully specified and drawn at 390 and 1300 from current main, and `proposal.diff` carries the
client changes (panel, hook, sheet, copy). Build is blocked on server data: **E1** (`kind` in the match answer) is required
before any pick can show; **E2** (`owned`) is required for P7 and the line's *you own* note. Q1 and Q2 need Hugh's answer
(drawn defaults are build-safe). Typecheck/lint not run on the diff here (pnpm install blocked by a private dependency);
esbuild compiled it. Registry row *Scan token pick* (Instant) to add with the build.
