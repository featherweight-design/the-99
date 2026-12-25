/**
 * Where a deck's plan is read from, said to every prompt that judges a card against it: Suggested changes v2, Proposed cuts
 * and the second look (`second-look.ts`). Without it, reruns of a sample deck read the plan off the commander alone and named
 * cards that carry the player's own plan as "against the plan". A description can be read two ways, so the line also says what
 * settles that: the cards the player already runs. And the field is a free tagline, so one that names no plan is set aside.
 */
export const PLAN_LINE =
  "When the player's description says how the deck plays or wins, that is its plan, every part of it, even a part the commander's text or an overview does not mention or seems to work against. Ask how the commander rewards each part before calling a card off plan. A payoff that punishes others for NOT doing something is fed by every card that stops them from doing it, not only by cards that make them choose; a payoff on what opponents have is fed by giving them more of it. When the player's words can be read two ways, the cards decide: take the reading that several cards in the deck already serve, and never call that group of cards off plan. Whatever else ranks higher, a card that does what the player describes is never off plan. A description that says nothing about how the deck plays (a joke, a boast, a story) is not a plan: take the plan from the commander and the cards instead.";
