// Commander precons (handoff `design/design_handoff_the99_precons/`, R2). Ownership is a count
// ("you own 74 of 85"), never a verdict. Every total is the count the ingest kept, never a literal
// (audit finding 4).

const n = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

/** `2026-10-02` as `Oct 2026`. UTC, so the server and the browser draw the same month. */
export const preconMonth = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** `2026-10-02` as `Oct 2, 2026`. */
export const preconDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** `2026-11-13` as `Nov 13`: the next release on the Announced group's closed head. */
export const preconDay = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** A moment (an ISO timestamp) as the reader's own day, `Oct 13, 2026`: when they added a precon to their collection. */
export const preconAddedDate = (isoTimestamp: string) =>
  new Date(isoTimestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * An add's moment as `Jun 30`: the pick's added mark and its note (no-collection entry S17). In UTC, so the server's
 * render and the browser's hydration name the same day.
 */
export const preconAddedDay = (isoTimestamp: string) =>
  new Date(isoTimestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** `A`, `A and B`, `A, B, and C`, then `A, B, and 4 others`. */
function names(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  if (xs.length <= 3) return `${xs.slice(0, -1).join(", ")}${xs.length > 2 ? "," : ""} and ${xs[xs.length - 1]}`;
  return `${xs.slice(0, 2).join(", ")}, and ${n(xs.length - 2)} others`;
}

/** The catalog gap the arrival band still owes: a leading space and a sentence, or nothing when every card mapped. */
function catalogGap(unmapped: number): string {
  return unmapped === 0 ? "" : ` ${unmapped === 1 ? "1 card isn’t" : `${n(unmapped)} cards aren’t`} in our catalog yet.`;
}

export const preconsCopy = {
  door: {
    head: "Start from a precon",
    body: "Any Commander precon, with how many of its cards you already own.",
    cta: "Browse precons →",
    line: "Commander precons",
    lineMeta: (count: number, newest: string) => `${plural(count, "decklist", "decklists")} · newest ${newest}`,
    linePhone: "Precons",
    lineMetaPhone: (count: number) => plural(count, "decklist", "decklists"),
  },
  list: {
    title: "Commander precons",
    back: "‹ Decks",
    backNew: "‹ New deck",
    sub: (count: number, first: string, last: string) =>
      `${plural(count, "decklist", "decklists")}, ${first} to ${last} · the count is the cards you own, basic lands not counted`,
    subPhone: (count: number, first: string, last: string) =>
      `${plural(count, "decklist", "decklists")} · ${first} to ${last} · basic lands not counted`,
    search: "Search by name, commander, or set",
    sortHeading: "Sort",
    sort: { newest: "Newest", owned: "Most owned" },
    sortTrigger: (label: string) => `Sort · ${label.toLowerCase()}`,
    result: (shown: number, total: number, order: "newest" | "owned") =>
      shown === total
        ? `${plural(total, "decklist", "decklists")} · ${order === "newest" ? "newest first" : "most owned first"}`
        : `${n(shown)} of ${plural(total, "decklist", "decklists")}`,
    year: (count: number) => plural(count, "decklist", "decklists"),
  },
  row: {
    ownLead: "you own",
    colorless: "Colorless",
    own: (owned: number, of: number) => `${n(owned)} of ${n(of)}`,
    built: "your deck",
    builtTwo: "your decks",
    builtAnd: " and ",
    builtShared: (shared: number) => ` · ${n(shared)} shared`,
    twin: "also sold as a Collector’s Edition · same list",
    unmapped: (count: number) => `${plural(count, "card", "cards")} not in our catalog yet`,
    aria: (name: string, owned: number, of: number) => `${name}. You own ${n(owned)} of ${n(of)} of its cards.`,
  },
  // R4: the list in tiles (`precons-tiles · copy strings.ts`). The caption's lead, figure and
  // unmapped line are the row's own (`row.ownLead`, `row.own`, `row.unmapped`).
  tile: {
    meta: (setCode: string, month: string) => `${setCode} · ${month}`,
    footShared: (shared: number) => `${n(shared)} shared`,
    footBuilt: (shared: number) => `built from this · ${n(shared)} shared`,
    footTwin: "also sold as a Collector’s Edition",
    noArt: "no art on file",
    // The link's accessible name: the caption is clipped, and the commander is on the art only.
    aria: (name: string, commanders: string[], owned: number, of: number) =>
      `${name}, with ${commanders.join(" and ")}. You own ${n(owned)} of ${n(of)} of its cards.`,
  },
  open: {
    // The edition switch, shown only for a precon whose set also printed a Collector's Edition.
    edition: {
      aria: "Edition",
      regular: "Regular",
      collector: "Collector’s Edition",
      collectorNote: "Every card in the Collector’s Edition is foil.",
      /** Beside a read-only row's `SET number` when its printing is foil. */
      foil: "foil",
    },
    back: "‹ Commander precons",
    backNew: "‹ New deck",
    eyebrow: "Precon decklist · read-only",
    meta: (ident: string, set: string, setName: string | null, date: string) =>
      [ident, set, setName, date].filter(Boolean).join(" · "),
    ownLead: "You own",
    own: (owned: number, of: number) => `${n(owned)} of ${n(of)}`,
    ownTail: "of its cards",
    /**
     * The precon's pre-written Overview, under "You own" (small items 5, `Precon-Overview`): the label
     * is the Overview's own (`synopsisCopy.label`), the entry is the tab's (`synopsisCopy.entry`).
     */
    overview: {
      aside: "written for this precon’s list",
      /** The shipped modal's aside, opened from this page: the precon's name, then this. */
      modalAside: (precon: string) => `${precon} · written for the precon list`,
    },
    builtSame: (deck: string, shared: number, pair: boolean) =>
      `Your deck ${deck} has the same ${pair ? "commanders" : "commander"} and ${n(shared)} of its cards.`,
    builtAny: (deck: string, shared: number) => `Your deck ${deck} shares ${n(shared)} of its cards.`,
    twin: (twin: string) => `Also sold as ${twin}, with the same list.`,
    pair: (body: number, total: number) => `2 commanders and ${n(body)} cards · ${n(total)} in all`,
    unmapped: (count: number, listed: number) =>
      `${count === 1 ? "1 card in this precon isn’t" : `${n(count)} cards in this precon aren’t`} in our catalog yet, so ${n(listed)} are listed.`,
    listNote: "By type, A–Z within each group · press a card for its details, hover for its art · each row shows the precon’s printing",
    listNotePhone: "By type · press a card for its details",
    // R4 §6, Card view. The phone note is the list's own (`listNotePhone`).
    listNoteCard: "By type, A–Z within each group · press a card for its details · each card shows the precon’s printing",
    // The read-only tile has no buy tag to carry it, and a lone dot is too quiet at tile density.
    tileNotOwned: "not owned",
    /** A basic's sub-line when the precon holds it in more than one art (at one, the printing). */
    basicArts: (setCode: string, arts: number) => `${setCode} · first of ${n(arts)} arts`,
    basicCount: (copies: number) => `×${n(copies)}`,
    /** Spoken with a card tile's name when the precon lists more than one copy. */
    copiesAria: (copies: number) => `${n(copies)} copies in this precon`,
  },
  /**
   * An early decklist (`/decks/precons/early/[id]/[position]`, announcements handoff STATES 3.3 to 3.6): the open
   * precon's page, view-only, from Wizards' post until the release list replaces it. The band's lead is bold.
   */
  early: {
    eyebrow: "Early decklist · view-only",
    /** The post's day, `Oct 29`. */
    lead: (posted: string) => `Early list, from Wizards’ post on ${posted}.`,
    tail: "The release list replaces it when it arrives; then you can start a deck from this precon.",
    /** STATES 3.5: the street date passed and MTGJSON has not listed the box. `Nov 13`. */
    releasedLead: (out: string) => `Out ${out}, but this is still Wizards’ early list:`,
    releasedTail: "you can start a deck from this precon once the release list is in.",
    readPost: "Read the post",
    /** The own band's catalog line without "so K are listed": an early list lists those cards, in its last group. */
    unmapped: (count: number) =>
      `${count === 1 ? "1 card in this precon isn’t" : `${n(count)} cards in this precon aren’t`} in our catalog yet.`,
    // The open precon's notes without "each row shows the precon’s printing": the post names cards, not printings.
    listNote: "By type, A–Z within each group · press a card for its details, hover for its art",
    listNoteCard: "By type, A–Z within each group · press a card for its details",
    /** G3: the post's lines the catalog cannot match, last, by the post's words. */
    unmatched: {
      label: "Not in our catalog yet",
      /** The group's note, where a type group says what you own. */
      count: (copies: number) => plural(copies, "card", "cards"),
      note: "Named in Wizards’ post, not yet a card we can match. They fill in when the card reaches the catalog.",
    },
  },
  group: {
    commander: "Commander",
    commanders: "Commanders",
    own: (owned: number, of: number) => `you own ${n(owned)} of ${n(of)}`,
    own1: "you own it",
    own0of1: "you own 0 of 1",
    ownBoth: "you own both",
    ownNeither: "you own neither",
    basics: (count: number) => `${plural(count, "basic", "basics")} not counted`,
    basicTag: "basic · not counted",
  },
  start: {
    button: "Start with this precon",
    dock: (name: string, cards: number, owned: number, of: number) =>
      `${name} · ${n(cards)} cards · you own ${n(owned)} of ${n(of)}`,
    title: (name: string) => `Start a deck from ${name}`,
    beside: (ident: string, body: number, pair: boolean) => `${ident} · ${n(body)} cards beside ${pair ? "them" : "it"}`,
    nameLabel: "Deck name",
    facts: {
      cards: "Cards",
      cardsValue: (cards: number, unmapped: number) =>
        unmapped === 0
          ? `all ${n(cards)}`
          : `${n(cards)}; ${unmapped === 1 ? "1 isn’t" : `${n(unmapped)} aren’t`} in our catalog yet`,
      own: "You own",
      ownValue: (owned: number, of: number) => `${n(owned)} of ${n(of)} · basic lands not counted`,
      printings: "Printings",
      printingsValue: "this precon’s copies",
    },
    /** "I own this precon" (copy-reviewed 2026-10-13): the opt-in to add the precon's cards and tokens first. */
    owned: {
      label: "I own this precon. Add its cards and tokens to my collection.",
      addedOn: (date: string) => `You added this precon on ${date}`,
      addFailed: "We couldn’t add those. Your collection is unchanged.",
      /** The add threw, so it may have committed with its response lost: no claim of a rollback. */
      addUnsure: "Couldn’t confirm the cards were added. Try again and they won’t be added twice.",
    },
    illegal: (names: string[]) =>
      `${names.length === 1 ? "1 card isn’t" : `${n(names.length)} cards aren’t`} legal in Commander: ${names.join(", ")}. ${names.length === 1 ? "It stays" : "They stay"} in, so the deck matches the box.`,
    already: (deck: string) => `You already have ${deck} with this commander. This makes a second deck.`,
    cancel: "Cancel",
    submit: "Start the deck",
    pending: "Starting…",
    failed: "We couldn’t confirm that deck was started. Check your decks before you try again.",
    nameInvalid: (max: number) => `Name must be 1–${max} characters, with no control characters.`,
  },
  arrival: {
    head: (name: string) => `Started from the ${name} precon`,
    /** The start also added the precon to the collection (copy-reviewed 2026-10-14). */
    added: (cards: number, unmapped: number) =>
      unmapped === 0
        ? `All ${n(cards)} cards added to your collection.`
        : `${n(cards)} cards added to your collection.${catalogGap(unmapped)}`,
    history: "History",
    // Deck messages A10: the shorter receipt. `of` is the precon's own count, never a literal 99.
    bodyShort: (unmapped: number, owned: number, of: number) => `You own ${n(owned)} of its ${n(of)}.${catalogGap(unmapped)}`,
    bodyAll: (unmapped: number) => `You own every card.${catalogGap(unmapped)}`,
  },
  // R3 addendum: the built-from link (`precons-link · copy strings.ts`, placeholders until
  // /copy-review). No verdict word on any share; selection says select / unselect. Every card count
  // is the precon's own, never a literal 100 (audit finding 6).
  link: {
    suggestion: {
      lead: (precon: string) => `Looks like this started as ${precon}.`,
      leadOtherCommander: (precon: string) => `Looks like this started as ${precon}, with a different commander.`,
      metaSame: (shared: number, of: number, pair: boolean) =>
        `${n(shared)} of its ${n(of)} cards are in this deck · same ${pair ? "commanders" : "commander"}`,
      metaOther: (shared: number, of: number, commander: string) =>
        `${n(shared)} of its ${n(of)} cards are in this deck · led by ${commander}`,
      leadTwo: "Looks like this started as one of two precons",
      metaTwo: "link the one it came from",
      rowMeta: (set: string, released: string, commanderClause: string, shared: number, of: number) =>
        `${set} · ${released} · ${commanderClause} · ${n(shared)} of its ${n(of)} cards are in this deck`,
      sameClause: (pair: boolean) => (pair ? "same commanders" : "same commander"),
      ledBy: (commander: string) => `led by ${commander}`,
      link: "Link it",
      linkOne: "Link",
      // Two rows each carry a `Link`: the spoken name says which precon it links.
      linkOneAria: (precon: string) => `Link ${precon}`,
      dismissAria: (precon: string) => `Dismiss the suggestion that this started as ${precon}`,
      dismissAriaTwo: (firstPreconName: string, secondPreconName: string) => `Dismiss the suggestion that this started as ${firstPreconName} or ${secondPreconName}`,
    },
    versionsRow: {
      head: "Built from a precon?",
      body: "Link it, and this history starts from the box as v0. Your cards don’t change.",
      cta: "Link a precon",
    },
    confirm: {
      title: (deck: string, precon: string) => `Link ${deck} to ${precon}`,
      lead: "Its history gains a v0, the precon’s list, before v1. Nothing in the deck changes.",
      factLabels: { v0: "v0", shared: "Shared", v1: "v1" },
      facts: {
        v0: (precon: string, cards: number) => `${precon} · ${n(cards)} cards · before v1`,
        shared: (shared: number, of: number) => `${n(shared)} of its ${n(of)}`,
        v1: "now compared with v0",
      },
      cancel: "Cancel",
      submit: "Link",
      pending: "Linking…",
      failed: "We couldn’t confirm that linked. Reload to see where the deck stands.",
    },
    pickPrecon: {
      title: (deck: string) => `Which precon was ${deck} built from?`,
      lead: "Link the precon you started from, and its list becomes v0, before v1.",
      search: "Search by name, commander, or set",
      label: "Shares the most with this deck",
      fig: (shared: number, of: number) => `${n(shared)} of ${n(of)}`,
      figSub: "in this deck",
      sameClause: (pair: boolean) => (pair ? "same commanders" : "same commander"),
      foot: "Linking adds v0 before v1. Your cards don’t change.",
      footNone: "Select a precon to link.",
      none: "No precon shares a card with this deck.",
      submit: (precon: string) => `Link ${precon}`,
      selectAria: (name: string) => `Select ${name}`,
      unselectAria: (name: string) => `Unselect ${name}`,
    },
    pickDeck: {
      entry: "Link a deck",
      title: (precon: string) => `Link a deck to ${precon}`,
      lead: "Pick the deck you built from this precon. Its list becomes that deck’s v0.",
      search: "Search your decks",
      label: "Your decks, most shared first",
      fig: (shared: number, of: number) => `${n(shared)} of ${n(of)}`,
      figSub: "shared",
      sameClause: (pair: boolean) => (pair ? "same commanders" : "same commander"),
      linkedElsewhere: (precon: string) => `built from ${precon} · linking moves it here`,
      foot: "Linking adds v0 before v1. Its cards don’t change.",
      footNone: "Select a deck to link.",
      none: "You have no other deck to link.",
      noMatch: (query: string) => `No deck matches “${query}”`,
      submit: (deck: string) => `Link ${deck}`,
    },
    linked: {
      preconSentence: (deck: string, kept: number, of: number) =>
        `Your deck ${deck} was built from this. ${n(kept)} of its ${n(of)} cards are still in it.`,
      rowClause: " · built from this",
      dock: (precon: string, deck: string) => `${precon} · your deck ${deck} was built from this`,
    },
    // K13: the confirm, opened from v0's panel here and from the open precon (PR 6a-2). `Unlink` is
    // the bone fill, never `--danger`: nothing the player made is lost (lock 5).
    unlink: {
      entry: "Unlink",
      entryLong: "Unlink from this precon",
      title: (deck: string, precon: string) => `Unlink ${deck} from ${precon}?`,
      lead: "This removes the precon’s list (v0) from the deck’s history.",
      factLabels: { history: "History" },
      facts: { history: "v0 leaves · v1 is first again" },
      cancel: "Cancel",
      submit: "Unlink",
      pending: "Unlinking…",
      failed: "We couldn’t confirm that unlinked. Reload to see where the deck stands.",
    },
  },
  empty: {
    body: "Every count reads 0 until your collection is in.",
    action: "Upload your collection",
  },
  none: {
    head: (query: string) => `No precon matches “${query}”`,
    headColours: "No precon matches those colors",
    body: "The search looks at each precon’s name, its commanders, and its set.",
    clear: "Clear the search",
    clearColours: "Clear the colors",
  },
  // Upcoming precons (handoff `design_handoff_the99_upcoming_precons/`, R2): the Announced group above the
  // newest year. Every word is fixed copy over a set name, code, date, card name or count from the catalog.
  upcoming: {
    heading: "Announced",
    count: (sets: number) => plural(sets, "set", "sets"),
    /** The closed head's count, with the next release as `Nov 13` (`preconDay`). */
    countNext: (sets: number, next: string) => `${plural(sets, "set", "sets")} · next ${next}`,
    /** The structured countdown (`countdown` in `lib/precons/arrivals`) in words. `out` never reaches here. */
    until: (c: { kind: "tomorrow" } | { kind: "days"; n: number } | { kind: "months"; n: number }) =>
      c.kind === "tomorrow" ? "tomorrow" : c.kind === "days" ? `in ${n(c.n)} days` : `in ${plural(c.n, "month", "months")}`,
    /** The date and its countdown: `Nov 13, 2026 · in 30 days`. */
    when: (date: string, until: string) => `${date} · ${until}`,
    /** A set block's meta at 900, one line; at 390 the `when` half is its own line and this keeps the code. */
    meta: (code: string, when: string, countText: string) => `${code} · ${when} · ${countText}`,
    metaCode: (code: string, countText: string) => `${code} · ${countText}`,
    /** A set row's line 3, after the dots. */
    rowMeta: (code: string, date: string) => `${code} · ${date}`,
    revealed: (count: number) => count === 0 ? "no commanders revealed yet" : `${plural(count, "commander", "commanders")} revealed`,
    /** A filter narrowed the set's commanders. */
    matches: (shown: number, revealed: number) => `${n(shown)} of ${n(revealed)} revealed ${shown === 1 ? "matches" : "match"}`,
    nonePlate: "none revealed yet",
    /** The phone strip's name while it scrolls sideways (a keyboard stop): how many cards it holds. */
    stripLabel: (count: number) => plural(count, "revealed commander", "revealed commanders"),
    noneRow: "No commanders revealed yet",
    /** Rows view, line 2: the first commander and how many more. */
    more: (first: string, more: number) => `${first} and ${n(more)} more`,
    /** Rows view, line 2 with one or two commanders: every name. */
    names: (names: string[]) => names.join(" and "),
    /** Decklists listed while the set is still on the way: a jump to its year. */
    listed: (count: number) => `${plural(count, "decklist", "decklists")} listed ↓`,
    /** The `new` mark (R1b-2): no box, `--accent-text`, leading the set's meta line, the row's third line and the head's count. */
    newTag: "new",
    /** Between the mark, the meta's halves and the head's count: ` · `. */
    sep: " · ",
    // Drafts for /copy-review (announcements UI 5, board `Announced.dc.html`, call 5, STATES 3.1 and 3.2): the early mark,
    // the lists count, the waiting commander and the note for lists still to come.
    /** Call 5: on an early list's tile sub-line and row line 2, in `--fact`, no box. */
    earlyList: "early list",
    /** The set's count half once Wizards posts its lists: `3 of 5 lists so far`, `All 5 lists` (`1 list` when one was promised; every posted list once more than promised), `3 lists so far` (no number promised). */
    listsSoFar: (posted: number, promised: number | null) =>
      promised === null ? `${plural(posted, "list", "lists")} so far` : posted >= promised ? (posted === 1 ? plural(1, "list", "lists") : `All ${n(posted)} lists`) : `${n(posted)} of ${plural(promised, "list", "lists")} so far`,
    /** The none plate's note for promised lists not yet posted (STATES 3.2). */
    toCome: (count: number) => `${plural(count, "more list", "more lists")} to come`,
    // Drafts for /copy-review (addendum A2, #2981): a deck Wizards has named whose list is not posted yet.
    /** In the dashed art box of a named deck's tile, under the brand's diamonds. */
    namedArt: "commander not revealed yet",
    /** The named deck tile's meta line, and its row's line 2: where `you own N of M` goes once the list posts. */
    listToCome: "list to come",
    /** Spoken for a named deck's tile or row: the tile's words in one phrase. */
    namedAria: (name: string) => `${name}, list to come`,
    /** The strip's heading under the decks: revealed commanders no posted list names yet, never matched to a deck by guess. */
    unmatchedHeading: "Revealed so far · not matched to a deck yet",
    /** The set's count half while its decks are named and no list is posted. */
    decks: (count: number) => plural(count, "deck", "decks"),
    /** Rows view, line 2 of a named set: the revealed commanders after the deck count (`4 decks · Jace and Sai revealed`). */
    namesRevealed: (commanderNames: string) => `${commanderNames} revealed`,
    /** A revealed commander not matched to a deck, in the rows view of a set whose decks are named. */
    waitingUnmatched: "revealed · deck not known yet",
    /** A revealed commander whose list is still to come, in the rows view. */
    waiting: "revealed · list to come",
    /** Rows view, line 2 once lists are posted: the lists count, then the names. */
    listsAndNames: (lists: string, revealedText: string) => `${lists} · ${revealedText}`,
    /** An early list's link, spoken: the tile clips its caption, and the commander is on the art only. */
    earlyAria: (name: string, commanders: string[], owned: number, of: number) =>
      `${name}, early list${commanders.length > 0 ? `, with ${commanders.join(" and ")}` : ""}. You own ${n(owned)} of ${n(of)} of its cards.`,
    /** On a precon tile's meta line, before `you own`, for 14 days from the precon's arrival. */
    tileNew: "new · ",
    /** Added to the list's result line when a filter is on and announced sets survive it. */
    resultSets: (sets: number) => ` · ${plural(sets, "announced set", "announced sets")}`,
    /** A revealed card, spoken: its full name (the printed one is clamped to two lines) and its colors. */
    cardAria: (name: string, colorNames: string) => `${name}, ${colorNames}. Revealed commander.`,
    /** The same card as the control that opens its details: the press's whole name, so nothing beside it is spoken. */
    pressAria: (name: string, colorNames: string) => `View details for ${name}, ${colorNames}. Revealed commander.`,
    /** A large reveal folds to its first row (addendum A1). The visible labels are the shared toggle's own; the spoken names carry the set, since two large sets would each draw one. */
    showAll: (commanderCount: number) => `Show all ${commanderCount}`,
    showAllAria: (commanderCount: number, set: string) => `Show all ${commanderCount} commanders revealed for ${set}`,
    showFewer: "Show fewer",
    showFewerAria: (set: string) => `Show fewer commanders revealed for ${set}`,
    /** The same toggle once early lists share the grid: it unfolds lists and waiting commanders together. */
    showAllEarlyAria: (itemCount: number, set: string) => `Show all ${itemCount} lists and commanders for ${set}`,
    showFewerEarlyAria: (set: string) => `Show fewer lists and commanders for ${set}`,
  },
  /**
   * Precons I own (`/decks/precons?pick=own`, no-collection entry S2 to S7): a pick of the boxes a player owns, added
   * to the collection one History entry per box, each starting its deck (Hugh: "If someone owns the precons, we should
   * create the decks."). Cards are copies, the precon arrival's unit.
   */
  pick: {
    title: "Precons I own",
    sub: "Select every deck you own. Its cards and tokens go into your collection at the box’s own printings, foils as foils, and its deck is started.",
    subPhone: "Select every deck you own. Its cards and tokens go into your collection, and its deck is started.",
    backHome: "‹ Home",
    backCollection: "‹ Collection",
    /** The row's figure: `100 cards` on desktop, `100` at 390. */
    cards: (cardCount: number) => plural(cardCount, "card", "cards"),
    cardsShort: (cardCount: number) => n(cardCount),
    edition: "Edition",
    regular: "Regular",
    collector: "Collector’s Edition",
    collectorNote: "every card foil",
    landed: "✓ added just now",
    /** S17: a box with a standing precon add, after the row's meta (`preconAddedDay`). Still pickable. */
    added: (date: string) => `✓ added ${date}`,
    /** S17: the plain note under such a box once ticked. */
    addedAgain: (date: string) => `You added this box on ${date}. Adding it again gives you a second copy of each card and a second deck.`,
    leadNone: "Select the decks you own.",
    lead: (boxCount: number, cardCount: number, tokenCount: number) =>
      `${plural(boxCount, "box", "boxes")} · ${plural(cardCount, "card", "cards")}${tokenCount > 0 ? ` and ${plural(tokenCount, "token", "tokens")}` : ""}`,
    addHeld: "Add boxes",
    add: (boxCount: number, cardCount: number) => `Add ${plural(boxCount, "box", "boxes")} · ${plural(cardCount, "card", "cards")}`,
    adding: "Adding…",
    addingLead: (boxCount: number) => `Adding ${plural(boxCount, "box", "boxes")} to your collection…`,
    cancel: "Cancel",
    /** Replaces Cancel once any box has landed (S7). */
    done: "Done",
    /**
     * Part-failure (S7): the boxes that landed and the ones that didn't. Every refusal otherwise reads `start.owned`'s.
     * `decks` is whether every landed box started its deck: a retry spanning the deploy can recover a box added before
     * the pick started decks, and that one has none, so the line then names the boxes alone, as the receipt does.
     */
    partFailed: (landed: string[], failed: string[], decks: boolean) =>
      `Added ${names(landed)}${decks ? ` and started ${landed.length === 1 ? "its deck" : "their decks"}` : ""}. We couldn’t add ${names(failed)}.`,
    tryAgain: "Try again",
    /**
     * The receipt strip on the destination (S5). `deckCount` counts the boxes whose deck still stands. Decks are named only
     * when every box has one: fewer means a deck the player has since deleted, or a box added before the pick started
     * decks (a retry spanning that deploy), and the two cannot be told apart, so the line names the precons alone,
     * which is true either way.
     */
    receipt: {
      head: (boxCount: number, deckCount = 0) =>
        deckCount > 0 && deckCount === boxCount
          ? `Added ${plural(boxCount, "deck", "decks")} and ${boxCount === 1 ? "its" : "their"} cards to your collection:`
          : `${plural(boxCount, "precon", "precons")} added to your collection:`,
      body: (boxNames: string[], cardCount: number, tokenCount: number) =>
        `${names(boxNames)}. ${plural(cardCount, "card", "cards")}${tokenCount > 0 ? ` and ${plural(tokenCount, "token", "tokens")}` : ""}.`,
      phone: (boxCount: number, cardCount: number, deckCount = 0) =>
        deckCount > 0 && deckCount === boxCount
          ? `${plural(boxCount, "deck", "decks")} added · ${plural(cardCount, "card", "cards")}`
          : `${plural(boxCount, "precon", "precons")} added · ${plural(cardCount, "card", "cards")}`,
      history: "History",
    },
  },
  down: {
    head: "The precons couldn’t be read just now",
    body: "Your decks and your collection aren’t affected. The list is read again when you come back.",
    back: "Back to Decks",
  },
} as const;
