// DRAFT until /copy-review. src/lib/copy/words-read.ts in the build.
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
  footReading: "Reading your words first.",
};
// guided-build.ts sheet.direction.caption (decision 5):
// "Steers which cards the build picks. Your bracket and budget still hold, and you’ll see what we read before you build."
