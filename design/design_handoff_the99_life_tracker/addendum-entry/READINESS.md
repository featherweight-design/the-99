# READINESS · life tracker entry · 🟡 Yellow (R3, approved by Hugh 2026-12-01)

Approved; Q1 B, Q2 A, Q3 A settled. Yellow for one schema change and a copy pass, not for open design.

- **Schema (Q1 B):** `rule_zero_tables.pod_id` becomes nullable so a table can be seated from friends with no pod. Audit every reader that joins `pods` through a table (table page, Home's table cards, "seated you" notice, `saveTableResultAction`, `gameLoggedAction`, the cleanup jobs) for an inner join that would drop a pod-less table. Cross-user reads stay in `src/lib/social/` and join the friend grant on the viewer (`check:social-reads`); seating is limited to accepted friends.
- **Guests** are local seats, never rows: a guest's name is a string the player typed, never a `ThirdPartyName`, never sent to a model, never stored server-side. A guest-only game creates no table.
- **Home order:** the idle card renders after `LeadSlot`; the live card first in the tables group. Hidden while a Rule 0 table is open. Shown on first run under the checklist.
- **Track a game** is not a playtest; keep the name if a goldfish mode ever ships separately.
- **Storage:** the held game uses the shipped tracker storage and its 6 am end under its own key (inside the prefix `sweepGames` clears, so it ends like a table game).
- **Copy pass** owed on `copy strings.ts` plus the shipped setup lead's "phone".
- **PostHog:** `tracker_start` {from, friends, guests}, `tracker_finish` {logged}. Busy-day fallback (pin under search) is decided on this data, not now.
- **Manifest shortcut** (C8) needs an icon at 96 px; iPhone ignores shortcuts.
- `scratch-gen/proposal.diff` renders the boards; it carries `globalThis.__*` fixture flags and scratch-only exports (HelpContext, CardSearchContext, use-min-width, where-credits-work). Not shipped code.
- Mobile and desktop parity ship in one PR.
