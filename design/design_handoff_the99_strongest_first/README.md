# Most impactful first, in Suggested changes and Proposed cuts

Canvas: https://claude.ai/artifact/4uEK4UDPhiYeqT2egveieh (round 2, approved by Hugh on 2026-12-26 Denver: "This LGTM. Nice work!").
Board: `Main.dc.html`. Every figure is drawn from the app's own code; card counts and reasons are samples.

**Suggested changes**
1. "Most impactful first", with a sort glyph and in the accent color, sits beside each list's name and stays in view with it while the list scrolls.
2. The opening line reads "Pick the same number of adds and cuts. One of each is enough, and you can take up to 5."
3. "0 of 5" becomes "0 picked" on the phone tabs and over the lists, so the most a set takes no longer reads as a quota.
4. "Nothing moves until you apply" is gone, from the opening line and from the bar. With nothing picked the bar says "Adds and cuts have to match, so the deck stays at 99." (phone: "Same number of each").
5. The By type and By role switch and its headings are gone.

**Proposed cuts**
6. The same "Most impactful first" sits over the list.
7. "We couldn't check the reasoning for this one" is gone: a cut with no reason that holds is not shown (PR 4263).
8. A list left short says how many are still over in one line under it, the line a deck far over 100 already shows. It replaces the dashed "A third wasn't named" row.
9. In older runs, a cut with no reason shows only its figures.

Round 1 had the order as a small line. Hugh asked for it to be more obvious, for the equal count to be clearer than 5 and 5, and for "nothing moves until you apply" to go.
