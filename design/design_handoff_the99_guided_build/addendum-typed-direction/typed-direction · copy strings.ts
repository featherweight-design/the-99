// DRAFT (D8 typed direction): additions to src/lib/copy/guided-build.ts. /copy-review resolves wording.
export const guidedDirectionCopy = {
  sheet: {
    direction: {
      label: "In your own words",
      optional: "optional",
      placeholder: "e.g. sharks and pirates, or steal what the table plays",
      tagHelp: [
        "Type [[ and the start of a card’s name to tag it, or press [[ ]] to start one.",
        "A tagged card is wanted, not kept: the build adds it if it fits the strategy and the bracket.",
      ],
      caption: (strategyName: string | null) => strategyName === null
        ? "Steers which cards the build picks inside the strategy you choose. Where the two disagree, the strategy wins."
        : `Steers which cards the build picks inside ${strategyName}. Where the two disagree, ${strategyName} wins.`,
    },
    cards: { wrote: "You wrote", wroteEdit: "Edit", wroteEditLabel: "Edit your words on the Strategy step" },
  },
  run: {
    wrote: "You wrote",
    failed: { retryLineWords: "2 credits · same picks and words" },
  },
} as const;
