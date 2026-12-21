// DRAFT until /copy-review. Lives in src/lib/copy/guided-build.ts, run.result.
export const readyCards = {
  keyLabel: "Key cards",
  keyHint: "Cards this build added that carry the plan.",
  one: { payoff: "Payoff", engine: "Engine", wincon: "Win condition", reveal: "Reveal" },
  sheetTitle: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  sheetLead: "Why each card is in the deck.",
  sheetClose: (role: string) => `Close ${role}`,
  winConsMore: (n: number) => `${n} more`,
};
