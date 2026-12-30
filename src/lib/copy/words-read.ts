// The read-back of the player's words (decision 9). Shared copy: the guided build draws it first; Suggested Changes and Upgrade this
// precon take the same block later.
export const wordsReadCopy = {
  head: "We read it as",
  must: "Must",
  leans: "Leans toward",
  line: "Remove any we got wrong. The build follows every must and leans toward the rest.",
  reading: "Reading your words…",
  none: "We didn’t find any musts, but your words still guide the build.",
  failed: "We couldn’t read your words back.",
  retry: "Try again",
  failedLine: "You can still build. Your words will guide it, but nothing will count as a must.",
  skipped: "We’ve read back all the words we can for today.",
  removed: (labels: readonly string[]) => `Removed: ${labels.join(", ")}`,
  putBack: "Put back",
  removeAria: (label: string) => `Remove ${label}`,
  /** Under the confirm press while the read is out: it waits for the chips, so nothing is paid for unseen. */
  footReading: "Reading your words first.",
};
