# By owned: group the deck list by what you can pull (approved R2, 2026-12-26)

Hugh asked for a way to group a deck's cards by owned and unowned, for pulling the cards he already owns while building. This adds a fourth grouping, **By owned**, beside By type, By role and By tag.

Boards: `Main.dc.html` (rules and the desktop list), `Phone.dc.html` (phone and tablet), `Views.dc.html` (Card view and Shopping). Art is in `art/`. Canvas: https://claude.ai/artifact/SQpakU2QVxviMgXiyjD7mj

Every frame is the real deck page, rendered from main 638626b6 with a Thranduil fixture. `proposal.diff` is a render sketch against that commit, not code to apply. It has no tests.

## Calls (R2, approved)

- **B1 Groups, in order.** *Owned* (a copy this deck can use), *Spoken for* (one group per deck holding the copies, most cards first, *across N decks* last: Shopping's own groups and clauses), *Not owned*, *Proxies*. An empty group is not drawn.
- **B2 Basic lands** are always in Owned.
- **B3 A stack owned in part splits by copies.** The deck wants 9 Nazgûl and the player owns 5: *Nazgûl ×5* in Owned and *Nazgûl ×4* in Not owned, neither marked short. Each group's count is the copies it draws.
- **B4 Shopping.** *Not owned*, then *Spoken for* as it ships. No Owned group, and a stack is not split there.
- **B5 The control.** From 1024px, a fourth segment on the grouping switch. Below 1024px four segments and the sort do not fit one line (402px at 390, 385px at 360, and a wrap at 768), so the grouping is a menu in the Sort menu's shape, headed *Group by*.
- **B6 Sort** orders the cards inside each group. The choice is remembered on the key the other groupings use. Suggested changes and Review changes do not offer By owned, as they do not offer By tag.
- **B7 The auto tag on basic lands lines up** with every other row's, in every grouping. The stepper takes the width of the pip track and the ✕ column. On touch its three cells are 36px wide instead of 44px.

## Copy

| Key | String |
| --- | --- |
| `DECK_GROUPING_LABELS.owned` | By owned |
| `deckGroupingCopy.sheetTitle` | Group by |
| `recommendationsCopy.shopping.ownedGroups` | Owned, Not owned, Proxies |

*Spoken for* and its clauses are the shipped strings.

## Related

A separate round draws the deck list without auto tags. If it is approved, B7's 36px cells go back to 44px, since the width was only there for the tag.
