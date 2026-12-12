// The line under a list whose draw fields would not load (error-placement.md W3: a failed read stays in its
// surface with Try again). One line in the MutationError look; the list keeps the rows already drawn.
export const withheldFieldsCopy = {
  collection: { failed: "We couldn’t load those cards." },
  discover: { failed: "We couldn’t load those commanders." },
  retry: "Try again",
} as const;
