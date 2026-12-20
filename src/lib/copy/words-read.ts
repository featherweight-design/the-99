// The read-back of the player's words (decision 9). Shared copy: the guided build draws it first; Suggested Changes and Upgrade this
// precon take the same block later.
export const wordsReadCopy = {
  head: "We read it as",
  must: "Must",
  leans: "Leans toward",
  line: "Remove any we got wrong. The build holds to every must; leanings steer its picks.",
  reading: "Reading your words…",
  none: "Nothing here to hold the build to. Your words still steer its picks.",
  failed: "We couldn’t read your words back.",
  retry: "Try again",
  failedLine: "You can still build: your words steer its picks, with no musts held.",
  skipped: "We’ve read back all the words we can for today.",
  removed: (labels: readonly string[]) => `Removed: ${labels.join(", ")}`,
  putBack: "Put back",
  removeAria: (label: string) => `Remove ${label}`,
  /** Under the confirm press while the read is out: it waits for the chips, so nothing is paid for unseen. */
  footReading: "Reading your words first.",
};
