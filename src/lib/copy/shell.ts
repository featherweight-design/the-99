// Shell copy — wording transcribed from
// design/design_handoff_the99_richness/The 99 - App Shell v2.dc.html.
// Voice: Kitchen Table. Do not paraphrase; the wink is load-bearing. Punctuation
// diverges from the handoff as of 2026-09-13 — rule 4 applies here and the handoff
// has not been reissued. The collection status reads "matching your cards…" where the
// handoff says "matching to Oracle…" (copy sweep, 2026-10-14): Oracle is a data term.

export type LoadingCopy = { heading: string; status: string };

export const shellCopy = {
  /** The primary navigation landmark's name, on the rail and the phone bar. */
  navAria: "Primary",
  /** The phone header's small word over the mark. */
  headerThe: "THE",
  /** The wordmark's name: the crash page's title, the mark's accessible name, the flyer's. */
  brandName: "The 99",
  /** The page description every tab and link preview carries. */
  appDescription: "Analyze the commanders in your collection, build decks around them, trade with friends, and more",
  /** The Commanders mark's glyph and its accessible name. */
  sealNumeral: "XCIX",
  /** The library motif's accessible name. */
  cardFanAria: "Card fan",
  // One entry per route segment. "Reading your collection" is only true of the
  // collection routes; it used to be the single shared heading and so greeted
  // you on /commanders and /decks too.
  //
  // The collection mock renders "1,418 cards · matching to Oracle…", but these
  // are Suspense fallbacks rendered before any data resolves — there is no count
  // to interpolate. Only the countless form is exported; do not add the
  // templated one until a surface actually has the number.
  //
  // Heading and status only. The mock's third line restated the status and
  // added filler ("Won't be a moment"); a screen that is up for under a second
  // does not get a paragraph.
  loading: {
    home: {
      heading: "Setting the table",
      status: "counting what you’ve got…",
    },
    collection: {
      heading: "Reading your collection",
      status: "matching your cards…",
    },
    // The /about read is one primary-key lookup, so this boundary is almost
    // never seen — it exists because every segment that owns a page owns one,
    // and a route that skipped it would flash the shell instead.
    about: {
      heading: "Opening the rulebook",
      status: "reading what the app does…",
    },
    proxies: {
      heading: "Gathering your proxies",
      status: "reading what each deck prints…",
    },
    commanders: {
      heading: "Consulting the council",
      status: "ranking by what you own…",
    },
    // Written to the same shape as the rest: a table phrase, then a lowercase
    // status naming what the wait is actually spent on.
    sets: {
      heading: "Laying out the sets",
      status: "counting what you’re missing…",
    },
    setGrid: {
      heading: "Dealing the set",
      status: "matching your copies to the checklist…",
    },
    // The release page (/release/{code}): the wait is the read of the new cards against your decks.
    release: {
      heading: "Opening the release",
      status: "matching the new cards to your decks…",
    },
    // Not in the App Shell handoff: /discover did not exist when it was drawn.
    // Written to the same shape as `commanders` above — a table phrase, then a
    // participle — because the two lanes ask the same question of opposite
    // shelves. The status is not word-for-word parallel and should not be:
    // `commanders` ranks *by* what you own, ownership being the key it sorts on,
    // while this lane ranks the unowned cards themselves. Without the entry the
    // route falls through to the root boundary and greets a lane of unowned
    // commanders with "counting what you've got".
    discover: {
      heading: "Casting a wider net",
      status: "ranking what you don’t own…",
    },
    decks: {
      heading: "Shuffling up",
      status: "counting the 99…",
    },
    deckNew: {
      heading: "Clearing a space",
      status: "gathering candidates…",
    },
    // The update route reads the deck before it can offer to diff anything
    // against it, and it is reached from a deck the player is already looking
    // at — so the status names the list being fetched, not the paste to come.
    deckUpdate: {
      heading: "Fetching the list",
      status: "reading what’s in the deck…",
    },
  },
  notFound: {
    numeral: "404",
    heading: "There’s no page here.",
    caption: "I checked. Twice. Probably a typo in the URL.",
    primaryCta: "Back home",
    secondaryCta: "View decks",
  },
  // A render that threw (`error.tsx`), or the root layout itself (`global-error.tsx`).
  errorBoundary: {
    heading: "That didn’t load",
    body: "Something broke on our end. Try again.",
    retry: "Try again",
    home: "Back home",
  },
  accountMenu: {
    signOut: "Sign out",
    // The trigger names the person, not the glyphs — the initials are aria-hidden.
    triggerLabel: (name: string) => `Account: ${name}`,
    // Stands in for the name when Clerk has neither a name nor an email.
    fallbackName: "your account",
    // Takes the Friends row's place once Friends is in the bar (menu and Home handoff, R1 Menu).
    settings: "Settings",
  },
  // The bar's slots that are not drawn from another module's copy (menu and Home handoff, R1 Menu).
  nav: {
    home: "Home",
    collection: "Collection",
    commanders: "Commanders",
    decks: "Decks",
    friends: "Friends",
    // The badge's count for a screen reader: the pill itself is drawn, not read.
    badge: {
      home: (newCount: number) => `${newCount} new`,
      friends: (waitingCount: number) => `${waitingCount} waiting on you`,
    },
  },
} as const;

/** `/credits`'s loading skeleton says nothing visible beyond the real title: one line for a screen reader. */
export const creditsLoadingCopy = {
  status: "Loading credits",
} as const;

/** The precon list's loading skeleton says nothing visible: one line for a screen reader, a placeholder for
 *  `/copy-review` (small-polish handoff §4). */
export const preconsLoadingCopy = {
  status: "Loading precons",
} as const;
