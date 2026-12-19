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
    decks > 0 ? `${cards} new cards, and some in the colours of ${smallNumber(decks)} of your decks.` : `${cards} new cards.`,
  heroDate: (date: string) => `Released ${date}`,
  /** The page's blocks (R3–R8). A block with nothing for this reader is left out, never drawn empty. */
  sections: {
    forDecks: "For your decks",
    commanders: "New commanders",
    precons: "The Commander decks",
    story: "The story",
    yourSet: "Your set",
    friends: "Friends",
  },
  decks: {
    /** Release day: the deck's colours only, until EDHREC has the set (R3). */
    colours: "In this deck’s colours",
    coloursWait: (date: string) => `EDHREC picks from about ${date}`,
    /** From day 14: EDHREC's new-cards list for the commander, in its order (R4). */
    edhrec: (commander: string) => `EDHREC picks for ${commander}`,
    consider: "Open in Consider",
    more: (n: number) => `${n} more in the set ›`,
    count: (decks: number) => (decks === 1 ? "1 deck" : `${decks} decks`),
  },
  commanders: {
    wait: (date: string) => `Build around them from about ${date}, once their EDHREC pages are in.`,
    build: "Build around ›",
    cost: "1–2 credits",
  },
  precons: {
    /** `premium`: how many of the decks also come as a Premium edition. */
    line: (decks: number, premium: number) => {
      const lead = `${cap(smallNumber(decks))} ${decks === 1 ? "deck" : "decks"}`;
      if (premium === 0) return `${lead}.`;
      if (premium === decks) return decks === 1 ? `${lead}, with a Premium edition.` : `${lead}, each with a Premium edition.`;
      return `${lead}, ${smallNumber(premium)} with a Premium edition.`;
    },
  },
  story: {
    wizards: "Read the story on Wizards ›",
    wizardsLine: "Wizards’ Magic Story, free on their site.",
    // Lore boost (B2–B5). Drafts for `/copy-review`.
    soonKicker: (date: string) => `Card of the week · from ${date}`,
    soonTitle: (plane: string) => `The story of ${plane}, every Monday`,
    soonLine: (arc: string, weeks: number) => `${arc} ${cap(smallNumber(weeks))} Mondays, each a card, its artist and its part of the story, retold short with links to the rest on Wizards.`,
    pieceKicker: (thisWeek: boolean, arc: string, week: number, weeks: number) => (thisWeek ? `This week · ${arc}, week ${week} of ${weeks}` : `Latest · ${arc}, week ${week} of ${weeks}`),
    readPiece: "Read the story",
    wizardsShort: "The full story on Wizards ↗",
    wizardsPress: "Read the story so far on Wizards ↗",
    pushOn: (next: string | null) => (next ? `Push is on, so the next piece comes to your phone on ${next}.` : "Push is on for Card of the week."),
    pushOffLead: (next: string | null) => (next ? `Next piece ${next}` : "A new piece every Monday"),
    pushOffDoor: "Get it as a push",
  },
  /** Home's release card: the story's teaser under the line (Lore boost H4–H6). Drafts for `/copy-review`. */
  teaser: {
    kicker: (date: string) => `The story · from ${date}`,
    line: (arc: string, weeks: number) => `${arc}: ${smallNumber(weeks)} Mondays of Card of the week.`,
  },
  yourSet: {
    own: (n: number, of: number) => `You own ${n} of ${of}`,
    checklist: "Open the checklist ›",
  },
  friends: {
    spares: (n: number) => (n === 1 ? "1 spare from this set" : `${n} spares from this set`),
    trade: "Trade ›",
  },
  /** The set page's door to the release (C19), under the set head. */
  setDoor: "See the release ›",
  /** The release-day takeover (R13): once per release, over whatever page the reader opened. */
  takeover: {
    kicker: "Release · Out today",
    see: "See the release ›",
    close: "Close",
  },
  /** The admin preview bar (R17): never shown to readers. */
  preview: {
    kicker: "Preview · admins only",
    asOf: (date: string) => `As of ${date} · readers don’t see this page yet`,
    stageAria: "Preview stage",
    stages: { announced: "Announced", day0: "Release day", day14: "Day 14" },
    /** The Announced stage (addendum R2, A4): what a reader meets that day, under these captions, then the line. */
    announced: {
      feed: "Home · What’s new",
      precons: "Precons · Announced",
      /** No item: none stored yet, or hidden from this admin's own What's new (kind off, dismissed, lists not resolved to the set). */
      noPost: "No decklists item for this set in your What’s new on this day.",
      noRow: "This set isn’t in Precons’ Announced group on this day.",
      failed: "Couldn’t read this. Reload to try again.",
      line: (date: string) => `No release page yet. It opens on ${date}.`,
    },
    takeover: "Play the takeover",
  },
  /** Home's release card and the push (R9, R11). */
  home: {
    title: (set: string) => `${set} is out`,
    /** `teased`: the story's teaser row follows (Lore boost H5), so the line stops naming the story. */
    line: (fitDecks: number | undefined, decks: number, teased = false) => {
      const precons = decks > 0 ? decksWord(decks) : null;
      if (teased) {
        if (fitDecks && fitDecks > 0) return `New cards in the colours of ${smallNumber(fitDecks)} of your decks${precons ? `, and ${precons}` : ""}.`;
        return precons ? `${cap(precons)}, and new cards.` : "New cards.";
      }
      if (fitDecks && fitDecks > 0) {
        const who = `${smallNumber(fitDecks)} of your decks`;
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
        const who = `${smallNumber(fitDecks)} of your decks`;
        return precons ? `New cards in the colours of ${who}, and ${precons}.` : `New cards in the colours of ${who}.`;
      }
      return precons ? `${cap(smallNumber(decks))} new Commander ${decks === 1 ? "deck" : "decks"}, and the story.` : "New cards, and the story.";
    },
  },
};
