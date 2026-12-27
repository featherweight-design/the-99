# Strategies for this commander

Canvas: https://claude.ai/artifact/QUa9TXyoDoioXs9b7t41hC (approved by Hugh on 2026-12-26: "This LGTM"). It replaces the first round, "Less obvious ways to play" (2026-12-25).
Boards: `Main.dc.html` (commander page and New deck, 1 to 4), `Guided.dc.html` (Guided build's steps, 5 to 7), `Build.dc.html` (from the pick to the finished deck, 8 to 10), `Decks.dc.html` (a deck the reader already has, 11 to 14), `Bracket.dc.html` (the bracket a strategy needs, 15 to 18; 15 to 17 approved by Hugh on 2026-12-26, 7:31 PM Denver: "This LGTM.").
Build plan: `docs/superpowers/plans/2026-12-26-commander-strategies.md`. After launch, behind a switch.

Every commander shows its **Typical strategy** first. Some also have up to three **Less obvious strategies**, each a **whole deck** to build around or an **addition** beside the main strategy.

## Commander page and New deck

1. **Typical strategy** leads the section: EDHREC's deck count and themes, the commander's signature cards, and our stored sentence, which moves here from Why this commander. No new model call.
2. **Less obvious strategies** follow, one card per idea: its kind, a sentence, its cards, and how many the reader owns. How it works opens why it works, what each card does, how to stay safe early, and what stops it. Reading is free. The AI icon sits beside this group's heading.
3. A commander with no ideas shows the typical strategy alone.
4. **Build with this opens New deck** with the strategy carried in. Guided build costs 3 credits; Free build and Just the commander are free and also keep the strategy's cards. Too few credits turns Guided build off, with the reason. The typical strategy carries no fixed cards.
5. **The card row on New deck** shows one full row, then "Show all 13 cards". It no longer scrolls sideways. This applies to ordinary picks too, as does the line "Every option keeps these cards."

## Guided build

6. **Strategy step.** What we read is labeled Typical strategy. The less obvious ones sit under it, can be skipped, and cost nothing extra.
7. **A whole deck replaces the themes.** Mixing the two pulled test decks back to the usual strategy. **An addition sits beside the themes, or beside a whole deck.** At most one of each.
8. **Removing a plan restores the themes exactly as they were**, including any the reader had removed. A picked addition stays picked.
9. **Cards step.** Only cards I own says how many of the strategy's cards the reader owns, before and after it is selected; the line is absent when they own them all. "Kept cards" (was "It keeps") counts what the choice really keeps. No warning and no extra step.
10. **The wait** keeps its steps. Three lines name the strategy.
11. **The Ready screen.** Plan takes the place of Themes. "Your plan" shows which of its cards made it in, why any didn't, and how to play it. An addition keeps Themes and gets "Your addition".

## A deck the reader already has

12. **On the commander page**, each strategy says how many of its cards the deck runs, and Use it there opens Refine strategy for that deck. With several decks for one commander, it names the one that runs the most of them.
13. **Refine strategy** is a free tool in Tuning: how the deck wins now, then every strategy measured against the list. An addition can send its missing cards to the Maybeboard, free.
14. **Tool tiles** take half a line each. Only the first takes a full line, and only when the count is odd.
15. **See the swaps** opens Suggested changes aimed at the strategy, at its normal price. There is no count: each missing card gets one suggested swap, nothing extra, and the reader accepts or skips each. A line under the limits names the cards they rule out. The request box asks "Anything else we should know?"
16. **Bracket in Suggested changes** has one line per choice, with or without a strategy.

## The bracket a strategy needs (addendum, canvas sections 15 to 18)

17. **On the strategy**, one line with the bracket's mark says which bracket it needs and why. It shows on the commander page, in Guided build and in Refine strategy, only when lower brackets leave out about a third or more of its cards, or the one card it leans on.
18. **Guided build stays on for every strategy.** One that needs a bracket selects it and turns the others off, with the reason above them and Change strategy back to the Strategy step. Removing the strategy brings back the bracket the reader had. Unlimited appears only when a strategy needs it: built like High-Power, plus the cards that take it further.
19. **Suggested changes** aimed at a strategy follows the same rule on its Bracket card. A deck already at that bracket or higher stays where it is.
20. **The finished deck** (canvas section 18, approved by Hugh on 2026-12-26, 8:13 PM Denver: "This LGTM."). Ready's bracket row names mass land denial and lists those cards, as it names combos and extra turns. When none of the cards that take the deck past High-Power are in, the shipped "Short of" call-out says so.
