// The Rules feature's copy (rules R1): the keyword and ruling boxes in card details, and the Rules page.
export const rulesCopy = {
  page: {
    kicker: "Reference",
    title: "Rules",
    line: "What a keyword means, how the stack works, and what changed in brackets and bans.",
    tabs: { keywords: "Keywords", stack: "The stack", changes: "Brackets and bans" },
    tabsAria: "Rules",
    /** The promise, drawn on the page's first box (Hugh, 2026-12-28). */
    promise: {
      lead: "No AI where Magic already has the answers",
      text: "Keywords and rulings are Magic’s own words. Brackets come from Wizards’ rules, checked against the cards in your deck.",
      press: "AI policy",
    },
    /** The way to the stack guide (stack guide R1), which needs a game to know who is playing. */
    stack: { example: "See an example", line: "One turn at a table of four. Press Next to see who can act and what happens first.", how: "How the stack works" },
    guide: { lead: "In the middle of a game?", text: "Open Rules in the life tracker’s Menu. It keeps the stack and says who can act.", press: "Life tracker ›" },
    search: "Search keywords",
    clear: "Clear search",
    count: (n: number) => (n === 1 ? "1 keyword" : `${n} keywords`),
    source: "Definitions are the reminder text printed on Magic cards. A cost or number is the one from the card named beside it.",
    rulings: "Looking for a card’s rulings? They’re in its details.",
    none: { title: "No keyword by that name", body: (q: string) => `Nothing here matches “${q}”. Check the spelling or look at the card itself.` },
    printed: (card: string) => `As printed on ${card}`,
  },
  /** The ways in (rules R2): the user menu, the bar the ? lands under. */
  ways: {
    menu: "Rules",
    bar: "Rules ›",
  },
  /** The card on Home (rules R3), beside the life tracker's "Play a game". */
  home: { kicker: "Rules", title: "Look it up", press: "Open" },
  card: {
    keywords: "Keywords on this card",
    rule: (n: string) => `Rule ${n}`,
    ruleAria: (name: string, n: string) => `${name}, rule ${n} in the official rules`,
    all: "All keywords",
    rulings: "Rulings",
    rulingsLine: (n: number, d: string, more: boolean) => `${n} from Wizards, ${more ? "newest " : ""}${d}`,
    rulingsNone: "Wizards hasn’t published any for this card.",
    from: "From Wizards of the Coast, through Scryfall.",
    reddit: "Search Reddit",
    redditLine: "What players say, not an official ruling.",
  },
} as const;
