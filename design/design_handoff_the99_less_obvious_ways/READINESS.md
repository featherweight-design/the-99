# Readiness Review: Less obvious ways to play

**Verdict:** 🟢 Green
**Audited:** 2026-12-26
**Inherits:** the commander page, `design_handoff_the99_guided_build/`, `design_handoff_the99_guided_example/`, and the shipped wait and Ready screens

- **Scope:** the commander page, Guided build's Strategy and Cards steps, its wait and its Ready screen. One new switch.
- **States drawn:** an idea closed and open; none picked, a plan, an addition, both; a plan removed; Only cards I own leaving cards out; the wait and Ready with a plan and with an addition. Phone and desktop, except where only the phone's layout differs.

## Engineering clarifications
1. No ideas for the commander, or the switch off: no section and no group, with no gap left behind.
2. Picking and removing an idea are Instant presses and need rows in `docs/agents/press-registry.md`. Nothing is sent until the build starts.
3. The idea's cards travel as cards the build keeps. Words alone did not bring them in.
4. The Ready box counts what is really in the deck. Its line under Only cards I own gives the reason; a card missing for any other reason must not claim that one.
5. "Kept its cards" in the wait is said only when it is true: count them after the second look.
6. The run stores the idea it was given, so a retry sends it again and How it was built still draws it if the ideas are rewritten later.
7. The Ready box's cards open their details and page as one set, as the role sheets do.
8. The owned counts, prices, percentages, stage counts and game plan on the boards are sample figures.
9. The boards draw the Strategy step taller than its window, to show all of it.
