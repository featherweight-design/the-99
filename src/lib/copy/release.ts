// Set release (handoff `design/design_handoff_the99_set_release/`, copy table). DRAFT, for `/copy-review`. A release is a
// main set and its Commander set as one (R1); release day fits by colour (R3), EDHREC's picks take over about two weeks
// on (R4). Counts arrive as numbers; the small ones are spelled out here, never in a caller.

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** `4` -> `four`, past ten as digits. */
export const smallNumber = (n: number): string => WORDS[n] ?? String(n);
const decksWord = (n: number) => `${smallNumber(n)} Commander ${n === 1 ? "deck" : "decks"}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const releaseCopy = {
  /** The page's mono kicker, Home's kicker and the What's new / Settings name. */
  kicker: "Release",
  stage: {
    out: "Out now",
    outToday: "Out today",
    outSince: (days: number) => (days <= 1 ? "Out since yesterday" : `Out ${days} days`),
  },
  /** The hero's one line under the set name. */
  heroLine: (cards: number, decks: number) =>
    decks > 0 ? `${cards} new cards, and some in the colours of ${decks} of your decks.` : `${cards} new cards.`,
  heroDate: (date: string) => `Released ${date}`,
  /** Home's release card and the push (R9, R11). */
  home: {
    title: (set: string) => `${set} is out`,
    line: (fitDecks: number | undefined, decks: number) => {
      const precons = decks > 0 ? decksWord(decks) : null;
      if (fitDecks && fitDecks > 0) {
        const who = fitDecks === 1 ? "one of your decks" : `${fitDecks} of your decks`;
        return precons ? `New cards in the colours of ${who}, ${precons} and the story.` : `New cards in the colours of ${who}, and the story.`;
      }
      return precons ? `${cap(precons)}, and the story.` : "New cards, and the story.";
    },
    press: "See the release",
  },
  push: {
    title: (set: string) => `${set} is out`,
    body: (fitDecks: number | undefined, decks: number) => {
      const precons = decks > 0 ? decksWord(decks) : null;
      if (fitDecks && fitDecks > 0) {
        const who = fitDecks === 1 ? "one of your decks" : `${fitDecks} of your decks`;
        return precons ? `New cards in the colours of ${who}, and ${precons}.` : `New cards in the colours of ${who}.`;
      }
      return precons ? `${cap(smallNumber(decks))} new Commander ${decks === 1 ? "deck" : "decks"}, and the story.` : "New cards, and the story.";
    },
  },
};
