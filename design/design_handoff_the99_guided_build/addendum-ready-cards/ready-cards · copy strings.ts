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
  winHint: "How this deck ends a game.",
  winRest: (names: readonly string[]) => `Also: ${names.join(" · ")}`,
  sheetClose: (role: string) => `Close ${role}`,
  winConsMore: (n: number) => `${n} more`,
};
