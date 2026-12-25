/**
 * Where a deck's plan is read from, said to every prompt that judges a card against it: Suggested changes v2, Proposed cuts
 * and the second look (`second-look.ts`). In ten reruns on a deck whose description says it stops attacks, Proposed cuts read
 * the plan off the commander alone ("punishes creatures that didn't attack"), took it to be making them attack, and named the
 * cards that stop attacks as cuts "against the plan". The wording could be read either way there, so the line also
 * says what settles that: the cards the player already runs.
 */
export const PLAN_LINE =
  "When the player says what the deck is for, that is its plan, every part of it, even a part the commander's text or an overview does not mention or seems to work against. Ask how the commander rewards each part before calling a card off plan. A payoff that punishes others for NOT doing something is fed by every card that stops them from doing it, not only by cards that make them choose; a payoff on what opponents have is fed by giving them more of it. When the player's words can be read two ways, the cards decide: take the reading that several cards in the deck already serve, and never call that group of cards off plan. A card that does what the player describes serves the plan.";
