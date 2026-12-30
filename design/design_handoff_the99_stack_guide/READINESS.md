# Readiness Review: Stack guide

**Verdict:** 🟢 Green
**Audited:** 2026-12-30

Every screen is drawn on phone and tablet. Built behind `STACK_GUIDE_ENABLED`, off for everyone.

## Engineering notes

1. **The game moves on while it is closed.** The stack is kept with the play surface. A new turn starts it over, a player who goes out takes what they had with them, and one who comes back gets it back (`syncStack`).
2. **No signal.** Card search is the only network. A typed name always works.
3. **What a counterspell stopped** is asked when the card's own text counters something, or when nobody knows (a typed name). It leans towards asking.
4. **What's what.** The Menu's line lists what is in the Menu, the same on every device, and never explains going back (Hugh, 2026-12-30). A longer one pushed the card over its own pins at 1024 × 768.
5. **The tracker's post** cannot change with a switch, so its extra sentence waits for the day this is on for everyone (`docs/agents/stack-guide.md`).

## Design round-trip needed

None.
