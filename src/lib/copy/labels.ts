// Short words drawn in many places, one key per word: roles, colors, rarities, card types, and how long ago a
// thing happened. A label that belongs to one feature lives in that feature's own file. Nothing here is a value the
// app stores or compares: the codes beside each word are.

/** What a card does for a deck: the deck mix, the Shopping groups. */
export const roleLabels = {
  ramp: "Ramp",
  draw: "Draw",
  removal: "Removal",
  wipes: "Wipes",
  land: "Land",
  other: "Other",
} as const;

export const colorLabels = {
  W: "White",
  U: "Blue",
  B: "Black",
  R: "Red",
  G: "Green",
  C: "Colorless",
  /** Every color. */
  five: "5-color",
  /** A combination with no name of its own. */
  multi: "Multi",
  /** Four colors, named by the one they lack: "Non-green". */
  without: (color: string) => `Non-${color.toLowerCase()}`,
} as const;

export const rarityLabels = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  mythic: "Mythic",
} as const;

/** One card's type, where a row prints a single word. `spell` is an instant or a sorcery. */
export const typeLabels = {
  creature: "Creature",
  spell: "Spell",
  instant: "Instant",
  sorcery: "Sorcery",
  artifact: "Artifact",
  enchantment: "Enchantment",
  land: "Land",
  other: "Other",
} as const;

export const whenLabels = {
  never: "never",
  today: "today",
  yesterday: "yesterday",
  days: (n: number) => `${n} days ago`,
  lastWeek: "last week",
  weeks: (n: number) => (n === 1 ? "1 week ago" : `${n} weeks ago`),
  months: (n: number) => (n === 1 ? "1 month ago" : `${n} months ago`),
  lastYear: "last year",
  years: (n: number) => (n === 1 ? "1 year ago" : `${n} years ago`),
} as const;

/** Why a card could not join, leave or move between decks. */
export const deckRefusalCopy = {
  addFailed: "We couldn’t add that card just now. Give it another try in a moment.",
  removeFailed: "We couldn’t remove that. It’s still in the deck.",
  notLegal: "This card isn’t legal in Commander, so it can’t join the deck.",
  offColor: "This card’s colors sit outside your commander’s color identity.",
  isCommander: "This card is already leading the deck as its commander.",
  pullLocked: "That card is locked in that deck.",
  pullProxied: "That deck is running a proxy for this card.",
  proxyCheckFailed: "Could not check that deck just now. Try again.",
} as const;

/** Said to a screen reader when a list is put in another order. */
export const sortedByLabels = {
  one: (order: string) => `Sorted by ${order}.`,
  withDirection: (order: string, direction: string) => `Sorted by ${order}, ${direction}.`,
} as const;
