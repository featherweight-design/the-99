// The public card and commander pages (launch epic F3), transcribed from the handoff's `public-pages · copy strings.ts`
// (design/design_handoff_the99_public_pages, R1, audited GREEN). The shell's, the signed-out block's, the card page's,
// the commander page's and both link previews' strings live here, so no key ships without a caller. The unknown address (C3) draws the shipped not-found's own
// strings (`shellCopy.notFound`), minus `View decks`. Strings the handoff marks `shipped` are reused verbatim. Nothing here varies by
// visitor. US English, no em dashes.

export const publicPagesCopy = {
  shell: {
    /** Shipped (the landing's kicker). The phone draws the short form. */
    wordmark: "The Ninety-Nine",
    wordmarkPhone: "The 99",
    homeLabel: "The 99, home",
    scryfallSearch: "Find another card on Scryfall",
    scryfallSearchPhone: "Search Scryfall",
    /** Jumps to the signed-out block, which below `lg` sits under the whole list. */
    join: "Join",
  },
  signedOut: {
    regionLabel: "About The 99",
    title: "This is The 99",
    body:
      "Analyze the commanders in your collection, build decks around them, trade with friends, and more.",
    /** While the launch list is open: under the body, over the field (the field, the press and the answer are `landingCopy.launch`). */
    untilLaunch: "It’s invite-only until launch. Leave your email and we’ll tell you the day it opens to everyone.",
    /** While there is no launch list (`PUBLIC_LANDING_ENABLED` off): the way in is a friend. */
    inviteOnly: "It’s invite-only for now. Ask a friend who’s on it for an invite.",
    /** To the landing page, which has the walk-through on a made-up collection. */
    tour: "See how it works",
    /** Shipped. While sign-up is invite-only the block never says "Sign up"; once it is open, `openSignUpCopy.panel` draws that press above this. */
    signIn: "Sign in",
    /** The sign-up page's line (`joinCopy.fine`), said plainly: where the link is. */
    fine: "Saw our flyer? Scan its QR code to join.\nHave an invitation? Open the link in the email we sent you.",
  },
  card: {
    /** Alignment R1 S2: the head's kicker, as the commander page's and the deck link's. */
    kicker: "Card",
    /** The facts box head. */
    factsHead: "In Commander",
    facts: { rarity: "Rarity", commander: "Commander" },
    legal: "Legal",
    /** Shipped (the notices tag). A yes or no: the catalog does not say why. */
    notLegal: "Not legal",
    /** The Commander fact for a card not out yet: `Out Apr 9, 2027`. */
    out: (date: string) => `Out ${date}`,
    colorless: "Colorless",
    rarity: { common: "Common", uncommon: "Uncommon", rare: "Rare", mythic: "Mythic", special: "Special", bonus: "Bonus" } as Readonly<Record<string, string>>,
    /** Shipped (card details' heading). */
    bracketFacts: "Bracket facts",
    printings: "Printings",
    /** Card of the week C1: the pictured printing's artist credit; each name opens that artist's work on Scryfall (the shared ExternalLink). */
    artBy: "Art by",
    /** Between two faces' artists of a two-faced printing. */
    artByAnd: " & ",
    /** Card of the week C1: the story box under the art credit. */
    storyHead: "The story",
    storyLore: (when: string) => `Card of the week · ${when}`,
    storyRead: "Read on Wizards",
    printingsCapped: "first 40",
    printingsNote: "Each opens that printing on Scryfall. ◇ is the one pictured.",
    printingsNoteNoImage: "Each opens that printing on Scryfall. ◇ is the catalog’s main printing.",
    printingShownLabel: (code: string) => `${code}, the printing shown, on Scryfall`,
    morePrintings: "More on Scryfall",
    /** Read aloud after the link's label; the leading space keeps the two apart. */
    opensInNewTab: " (opens in a new tab)",
    showAll: (itemCount: number) => `Show all ${itemCount}`,
    showAllCapped: "Show all 40 here",
    asCommander: (short: string) => `${short} as a commander`,
    scryfall: "Rulings, prices, and every printing on Scryfall",
    /** The card box's name when the catalog has no image (A4): the box is the identity gradient, drawn with no caption. */
    noImage: "No image for this card",
    front: "Front",
    back: "Back",
  },
  commander: {
    kicker: "Commander",
    cardLink: "The card, its text, and printings",
    /** Shipped (the signed-in commander page's heading). */
    why: "Why this commander",
    onEdhrec: "On EDHREC",
    figuresFrom: "figures from EDHREC",
    rank: "Rank",
    decks: "Decks",
    themes: "Themes",
    themesSub: "Decks tagged with each theme",
    brackets: "Brackets",
    bracketsSub: (deckCountText: string) => `${deckCountText} of these decks say which bracket they’re built for`,
    mostPlayed: (short: string) => `Most played with ${short}`,
    mostPlayedSub: (short: string) => `Share of ${short} decks running each card`,
    similar: "Similar commanders",
    similarSub: "From EDHREC, closest first",
    /** The identity line's name for a commander with no colors (`guildLabel` names every other identity). */
    colorless: "Colorless",
    /** The handoff drew the title and body joined by an em dash; copy review made it a sentence break (READINESS audit finding 9). */
    absentTitle: (short: string) => `No deck data for ${short}.`,
    absentBody: " EDHREC doesn’t track this commander, so there’s no rank, no themes, and no cards to list here. The card is still all here.",
    degradedTitle: "Deck figures aren’t available right now.",
    degradedBody: " They come from EDHREC, which didn’t answer the last time this page was built. They return with the next refresh.",
  },
  /** Both pages' link previews (C2, README call 8). */
  linkPreview: {
    /** A personal invite's link (`/join/<token>`), pasted in a chat. It never names the sender. */
    inviteTitle: "You’re invited to The 99",
    /** What the two fixed pictures show, for a reader who cannot see them (`lib/og/link-preview.ts`). */
    homeAlt: "I got 99 problems, but a commander ain’t one. Build decks from your cards, and trade and play with friends. Coming soon: weekly lore and set releases.",
    recruitAlt: "I got 99 problems, but a commander ain’t one. Commander players wanted for early testing. Build decks from your cards, and trade and play with friends. Coming soon: weekly lore and set releases.",
    cardTitle: (name: string) => `${name} · The 99`,
    commanderTitle: (name: string) => `${name} · Commander · The 99`,
    /** The commander's description with no prose sentence. The handoff's form, its themes part left off when there are none. */
    commanderFallback: (rank: string, deckCountText: string, themes: string | null) =>
      `#${rank} on EDHREC across ${deckCountText} decks.${themes ? ` ${themes}.` : ""}`,
    /** The commander image's figures line, as C2 draws it (`#203 on EDHREC · 11,687 decks`); a blank figure is left off. */
    ogCommanderFigures: (rank: string | null, deckCount: string | null) =>
      [rank !== null ? `#${rank} on EDHREC` : null, deckCount !== null ? `${deckCount} decks` : null].filter(Boolean).join(" · "),
    ogCardKicker: "Card",
    ogCommanderKicker: "Commander",
  },
} as const;
