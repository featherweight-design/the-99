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
