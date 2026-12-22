// DRAFT until /copy-review. Lives in src/lib/copy/guided-build.ts, run.result.
export const readyCards = {
  keyLabel: "Key cards",
  keyHint: "Cards this build added that carry the plan.",
  one: { payoff: "Payoff", engine: "Engine", wincon: "Win condition", reveal: "Reveal" },
  sheetTitle: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  sheetLead: "Open a card for its details.",
  /** A plan role's sheet (K8). */
  sheetLeadTold: "What each card does in this deck.",
  hint: "Open a role to see its cards.",
  again: (row: string) => `Come back to this any time: “${row}” in the deck’s ⋯ menu.`,
  winHint: "How this deck ends a game.",
  winAlso: "Also:",
  /** With win conditions drawn above. */
  labelOther: (n: number) => `What’s in the other ${n}`,
  sheetClose: (role: string) => `Close ${role}`,
  winConsMore: (n: number) => `${n} more`,
};

/** R3 (K12, K13): run.result.weighed. Replaces `bracket`. */
const reachCards = (bracket: number) => (bracket === 4 ? "Game Changers, extra turns or combos" : "Game Changers");
export const readyBracket = {
  named: (bracket: number, name: string) => `${bracket} · ${name}`,
  /** `named`, then the routes joined with "and". No route: the bracket alone. */
  through: (named: string, routes: string) => `${named}, through ${routes}`,
  routes: { gameChangers: "Game Changers", extraTurns: "extra turns", comboOne: "a two-card combo", combos: "two-card combos", fastMana: "fast mana" },
  extraTurnsLine: (n: number, names: string) => `${n} extra-turn cards: ${names}.`,
  comboLine: (combo: string) => `Two-card combo: ${combo}.`,
  combosLine: (n: number, combos: string) => `${n} two-card combos: ${combos}.`,
  fastManaLine: (n: number, names: string) => `${n === 1 ? "1 fast mana card" : `${n} fast mana cards`}: ${names}.`,
  missed: (picked: string) => `Short of Bracket ${picked}`,
  missedLine: (plays: string, why: string) => `It plays as ${plays}. ${why}`,
  missedWhy: {
    owned: (bracket: number) => `You don’t own enough ${reachCards(bracket)} that fit this deck to make it a ${bracket}.`,
    cap: (bracket: number, cap: string) => `Making it a ${bracket} takes cards over ${cap}, the most Buy some spends on one card.`,
    budget: (bracket: number, budget: string) => `The ${reachCards(bracket)} that would make it a ${bracket} don’t fit in your ${budget} budget.`,
    words: (bracket: number) => `What you wrote rules out the cards that would make it a ${bracket}.`,
  },
};
