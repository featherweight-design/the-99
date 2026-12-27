// Guided build (design_handoff_the99_guided_build, R1): the copy of the pieces that have shipped. The handoff's strings file
// is DRAFT until /copy-review; each PR carries the strings it draws and the review of them.

export const guidedBuildCopy = {
  /** Guided v2 How it works (addendum-guided-wait H1 to H5): at the top of the sheet's first step, open until the first build. Its steps are the wait's rows. */
  /** Guided v2 (addendum-guided-wait M1, proposal): the deck header's ⋯ menu row that opens its Ready overview again. */
  menu: {
    row: "How it was built",
  },
  intro: {
    kicker: "How it works",
    title: "We draft the whole 99 toward your picks",
    steps: (commander: string) => [
      { title: `We read ${commander}`, line: "What its text rewards and how it wins, so every theme it plays is in the deck." },
      { title: "We draft the 99", line: "Each card picked for a role and for the plan, from your cards first, within your bracket and budget." },
      { title: "We check it", line: "A second look against your picks and words, then a mana base set from the deck's curve." },
    ],
    get: { head: "What you get:", line: "the deck, how it plays, and what its key cards do. Undo puts the free build back." },
    cost: "3 credits · all 3 come back if it doesn't come through",
    hide: "Hide",
    folded: "How Guided build works",
    foldedTail: "3 credits · what its key cards do",
    foldedAria: "Show how Guided build works",
  },
  /** The commander page's one action: it starts a deck and promises nothing about how it is built. */
  commander: {
    press: "Start a deck →",
    /** Under the button when picks are made: it says where the picks go, not how the rest is built. */
    picks: (pickCount: number) => (pickCount === 1 ? "Your pick goes into the new deck." : `Your ${pickCount} go into the new deck.`),
  },
  /** The new-deck screen's choice of how the deck is built. */
  choice: {
    label: "How we build it",
    free: { name: "Free build", cost: "free", line: "We fill the 99 from your cards first, then add cards to buy where you run short." },
    guided: {
      name: "Guided build",
      cost: "2 credits",
      line: "You pick a strategy, a bracket and which cards it can use. We fill the 99 and sharpen 12 to 18 cards toward the strategy.",
      back: "Both credits come back if it doesn’t come through or finds fewer than 12.",
      /** Guided v2 (addendum-guided-wait N4): the drafted build, at `GUIDED_V2_UNITS`, while the reader's v2 switch is on. */
      v2: {
        cost: "3 credits",
        line: "You pick the themes, a bracket and which cards it can use. We draft the whole 99 toward them and check it against your picks.",
        back: "All 3 credits come back if it doesn’t come through.",
        shortMore: (have: number) => `You have ${have} of 3 credits left.`,
        shortOff: (have: number) => `You have ${have} of 3 credits. Free credits alone can’t run one.`,
        shortSplit: (most: number) => `A build uses 3 credits and you have ${most}.`,
      },
      /** Guided v2 (addendum-guided-wait N1): while the welcome lot can pay for a build. Not a pre-pick: the row only says so. */
      welcome: "Welcome credits cover it",
      /** Kept whole on one line (never "15" / "left" apart). */
      welcomeLeft: (left: number) => `· ${left} left`,
      /** The row's own link: a finished build to look at before spending. Drawn whether or not the row can be picked. */
      example: "See an example",
      /** No strategy has enough cards behind it for this commander: the row is drawn, off, with its reason. */
      none: "Your cards don’t back a strategy for this commander yet.",
      /** Under the row when only more credits can fund it, in --warning. */
      shortMore: (have: number) => `You have ${have} of 2 credits left.`,
      shortOff: (have: number) => `You have ${have} of 2 credits. Free credits alone can’t run one.`,
      /** Enough credits are held, but of different kinds, and one kind pays for a whole build: `most` is the most held of one kind, so the line never reads as enough. One line on a phone. */
      shortSplit: (most: number) => `A build uses 2 credits and you have ${most}.`,
      /** After `shortMore`, with weekly free credits: the day all of them are back. */
      shortRefill: (day: string) => ` Your free credits refill on ${day}.`,
    },
    empty: {
      name: "Just the commander",
      cost: "free",
      line: (commanderName: string) => `${commanderName} and 99 empty slots. Build it your way.`,
      /** A pair of partners fills two slots, so 98 stay empty. */
      pair: (commanderName: string, partnerName: string) => `${commanderName} and ${partnerName} with 98 empty slots. Build it your way.`,
    },
    /** With picks carried from the commander page (?select=): each row says what it does with them. */
    withPicks: {
      free: (pickCount: number) => `We fill the rest of the 99 around your ${pickCount === 1 ? "pick" : `${pickCount} picks`}, from your cards first, then add cards to buy where you run short.`,
      empty: (commanderName: string, pickCount: number) => `${commanderName}, your ${pickCount === 1 ? "pick" : `${pickCount} picks`} and ${99 - pickCount} empty slots. Build it your way.`,
      /** The same with a partner. */
      emptyPairOne: (commanderName: string, partnerName: string, slotCount: number) => `${commanderName} and ${partnerName}, your pick and ${slotCount} empty slots. Build it your way.`,
      emptyPairMany: (commanderName: string, partnerName: string, pickCount: number, slotCount: number) => `${commanderName} and ${partnerName}, your ${pickCount} picks and ${slotCount} empty slots. Build it your way.`,
    },
    /** With a strategy carried from the commander page (?strategy=). "Its" is the strategy, named above the rows. */
    withStrategy: {
      label: "Your strategy",
      free: (cardCount: number) => `Its ${cardCount} cards, then we fill the rest of the 99 from your collection.`,
      guided: (cardCount: number) => `Its ${cardCount} cards, then we draft the rest of the 99 toward the strategy and check it.`,
      empty: (commanderName: string, cardCount: number, slotCount: number) => `${commanderName}, its ${cardCount} cards and ${slotCount} empty slots. Build it your way.`,
      emptyPair: (commanderName: string, partnerName: string, cardCount: number, slotCount: number) => `${commanderName} and ${partnerName}, the strategy’s ${cardCount} cards and ${slotCount} empty slots. Build it your way.`,
    },
    picks: {
      label: (pickCount: number) => `Your picks · ${pickCount}`,
      /** The link's words; its accessible name says whose page it leads to. */
      change: "Change",
      changeLabel: (commanderName: string) => `Change on ${commanderName}’s page`,
      kept: "Every option keeps these cards.",
      buy: "not owned",
    },
  },
  press: { free: "Create deck →", guided: "Next · Strategy", empty: "Create deck →" },
  /** The picks sheet (G1 to G5): Upgrade’s chrome, then Strategy, Bracket and Cards. */
  sheet: {
    title: (deck: string) => `Build ${deck}`,
    close: "Close",
    steps: { label: "Your picks", strategy: "Strategy", bracket: "Bracket", cards: "Cards" },
    choosing: " (choosing)",
    source: "from your answers",
    /** Guided v2 (addendum-ready-trust S1–S5): the commander read first, as up to three themes the player keeps or removes, then its notes. */
    read: {
      sub: (commanderName: string) => `We read ${commanderName}’s text and your cards. Keep up to three themes.`,
      head: (commanderName: string) => `We read ${commanderName} as`,
      /** The commander read could not be made: the answers' themes stand alone, or with none the player reads again. */
      headUnread: "Your themes",
      unread: (commanderName: string) => `We couldn’t read ${commanderName}’s text.`,
      readAgain: "Try again",
      themes: "Themes",
      notes: "Built around",
      line: "The first theme leads. Remove any we got wrong.",
      /** Help me choose's themes lead the list. */
      lineAnswers: (labels: string) => `${labels} came from your answers. The first theme leads. Remove any you don’t want.`,
      add: "Add a theme",
      addPress: "Add",
      addAria: (label: string) => `Add ${label}`,
      full: "Three themes at most. Remove one to add another.",
      none: "Keep at least one theme to build toward.",
      reading: (commanderName: string) => `Reading ${commanderName}’s text…`,
      removed: (labels: readonly string[]) => `Removed: ${labels.join(", ")}`,
      putBack: "Put back",
      removeAria: (label: string) => `Remove ${label}`,
      tracker: (lead: string, more: number) => (more > 0 ? `${lead} +${more}` : lead),
    },
    strategy: {
      q: "Where should it go?",
      sub: (commanderName: string) => `Worked out for ${commanderName} from the cards you own.`,
      count: (cardCount: number) => `${cardCount} ${cardCount === 1 ? "card" : "cards"} back it`,
      more: (moreCount: number) => `and ${moreCount} more`,
    },
    /** D8: the direction in the player's own words, under the strategies. Optional; it steers inside the strategy, never instead of it. */
    direction: {
      label: "In your own words",
      optional: "optional",
      placeholder: "e.g. sharks and pirates, or steal what the table plays",
      /** Guided v2, where the Cards step offers Take cards from your decks? (Hugh, 2026-12-22). */
      placeholderPull: "e.g. sharks and pirates, or take cards from my Elves deck",
      /** The card-tag tip: Help me choose's first line, then what a tag does here. */
      tagHelp: [
        "Type [[ and the start of a card’s name to tag it, or press [[ ]] to start one.",
        "A tagged card is wanted, not kept: the build adds it if it fits the strategy and the bracket.",
      ],
      /** Decision 5 (words win on card choice) and 9 (read back before you build). */
      caption: "Steers which cards the build picks. Your bracket and budget still hold, and you’ll see what we read before you build.",
    },
    bracket: {
      q: "How strong should it play?",
      sub: "Pick the table you’ll bring it to.",
      blurbs: {
        2: "Smooth and focused, with no Game Changers and no two-card combos.",
        3: "Stronger cards, and up to three Game Changers. No fast mana and no two-card combos.",
        4: "The strongest cards that fit, with up to six Game Changers and two-card combos allowed.",
      },
    },
    cards: {
      q: "Which cards can it use?",
      sub: "All three start from your cards. A card already in another deck counts as a buy.",
      /** Take cards from your decks? (Hugh, 2026-12-22): the player's decks holding cards the build could take; a selected one's are free. */
      pull: {
        q: "Take cards from your decks?",
        line: "These decks hold cards that could go in this one. Select a deck and its cards count as free, not toward your budget.",
        more: (n: number) => `+ ${n} more`,
      },
      own: { name: "Only cards I own", line: "Buys nothing. Basics fill what your cards can’t." },
      buy: { name: "Buy some cards", line: "Buys what’s missing, up to $12 a card. They land in Shopping." },
      budget: { name: "Buy within a budget", line: "Buys what’s missing, up to a total you set. They land in Shopping." },
      /** The tracker's cell on a phone, where the full names were cut to "Only cards…" and "Buy within…". */
      short: { owned: "My cards", cap: "Buy some", budget: "Budget" },
      budgetLabel: "Budget in dollars",
      budgetError: "Enter a whole-dollar budget from $1 to $5,000.",
      keeps: "Kept cards",
      around: (card: string) => `${card}, the card you built around`,
      picks: (pickCount: number) => `${pickCount} ${pickCount === 1 ? "pick" : "picks"} from the commander page`,
      keepsLine: "The sharpening never cuts these.",
      /** D8: the player's words, quoted on the confirm step (Help me choose's *You wrote*). */
      wrote: "You wrote",
      wroteEdit: "Edit",
      wroteEditLabel: "Edit your words on the Strategy step",
    },
    next: { bracket: "Next · Bracket", cards: "Next · Cards" },
    back: "Back",
    confirm: { press: (strategyName: string) => `Build toward ${strategyName}`, pressing: "Building…", line: "Uses 2 credits, held until the run is done.", lineV2: "Uses 3 credits, held until the run is done." },
  },
  /** The run's window (R1 to R5): the title, the picks line, the wait, the result and the failed run. */
  run: {
    /** Read aloud after a step's label, with the leading space. */
    stateSr: { done: " (done)", now: " (now)", next: " (next)" },
    title: (deck: string) => `Build ${deck}`,
    close: "Close",
    steps: { label: "Your picks", strategy: "Strategy", bracket: "Bracket", cards: "Cards" },
    /** The picks line's words for the card pool, after the strategy and the bracket. */
    pool: { owned: "only cards you own", cap: "buying some", budget: "buying within a budget" },
    /** D8: the player's words under the picks line and on the result, quoted whole. */
    wrote: "You wrote",
    /** Guided v2's wait (addendum-guided-wait W1 to W6): the run's steps as it reaches them, each saying what it found. */
    staged: {
      usual: "usually about a minute",
      slow: "slower than usual, still going",
      held: "3 credits held until it’s done. All 3 come back if it doesn’t come through.",
      leave: (deckName: string) => `Leave whenever you like. The build runs on our side, not on this page: come back to ${deckName} from Decks and it picks up at the same step, or shows what was built.`,
      lost: "We can’t reach the build right now. It’s still running on our side, and we’ll keep checking.",
      steps: {
        pool: { now: "Gathering the cards that fit", why: "Every card your picks allow in its colors, your spare copies first." },
        reading: { now: (commanderName: string) => `Reading ${commanderName}`, why: "Working out what its text rewards, so the deck builds toward it." },
        drafting: { now: "Drafting the 99", why: "The long step, about 40 seconds: each card is picked for a role and for the plan." },
        checking: { now: "A second look", why: "Checking the draft against your bracket, your budget and your words, and swapping what’s off." },
        lands: { now: "Setting the mana base", why: "Lands from the deck’s curve and colors, then the deck is saved." },
      },
      /** What a finished step found, said back on its row. */
      found: {
        pool: (cardCount: number) => `${cardCount} cards fit`,
        poolSpare: (spareCount: number) => `${spareCount} are spare copies`,
        reading: (themes: readonly string[]) => `Reads as ${themes.join(" · ")}`,
        drafting: (cardCount: number) => `${cardCount} cards picked`,
        checkingNone: "Nothing to swap",
        checkingOne: "1 card swapped",
        checking: (cardCount: number) => `${cardCount} cards swapped`,
        combosOne: "1 combo broken up for your bracket",
        combos: (comboCount: number) => `${comboCount} combos broken up for your bracket`,
        lands: (landCount: number) => `${landCount} lands`,
      },
      /** The commander's name when the run did not store it. */
      commander: "the commander",
    },
    wait: {
      building: (strategyName: string) => `Sharpening toward ${strategyName}`,
      usual: "usually about 8 seconds",
      leave: "Leave whenever you like: the deck is already in Decks with the free build, and the guided picks land in it when they’re done.",
      held: "Running · 2 credits held",
      sharpening: (strategyName: string) => `Sharpening 12 to 18 cards toward ${strategyName}`,
      filled: "Filled · the 99 from your cards",
      pressing: (strategyName: string) => `Build toward ${strategyName}`,
    },
    failed: {
      line: "The guided build didn’t come through. Both credits are back.",
      kept: (deck: string) => `${deck} keeps the free build, so nothing is lost.`,
      retry: "Try again",
      retryLine: "2 credits · same picks",
      /** D8: with words, the retry says it sends them again. */
      retryLineWords: "2 credits · same picks and words",
      /** Guided v2 (addendum-guided-wait N4): a drafted run's failure and retry, at `GUIDED_V2_UNITS`. */
      v2: {
        line: "The guided build didn’t come through. All 3 credits are back.",
        retryLine: "3 credits · same picks",
        retryLineWords: "3 credits · same picks and words",
      },
      open: "Open the deck",
      /** The retry itself was refused (credits gone, a run already going, the switch off): the window stays on the failed run. */
      retryRefused: "That didn’t start. Nothing was spent.",
    },
    result: {
      title: (deck: string) => `${deck} is ready`,
      facts: { strategy: "Strategy", bracket: "Bracket", sharpened: "Sharpened", toBuy: "To buy" },
      cards: "cards",
      none: "none",
      short: (cardCount: number, bracket: number) => (cardCount === 0
      ? `No cards could be sharpened at bracket ${bracket}, so both credits are back.`
      : `Only ${cardCount} ${cardCount === 1 ? "card" : "cards"} could be sharpened at bracket ${bracket}, so both credits are back. ${cardCount === 1 ? "It is" : `The ${cardCount} are`} in the deck.`),
      /** Guided v2: a drafted run refunded because nothing of the draft could land (`refunded`). */
      shortV2: "None of the draft could land in the deck, so all 3 credits are back. The deck keeps the free build.",
      open: (deck: string) => `Open ${deck}`,
      /** Beside Open on the first view: where the overview goes. `row` is the deck menu's own row. */
      again: (row: string) => `Come back to this any time: “${row}” in the deck’s ⋯ menu.`,
      /** Guided v2 (addendum-guided-wait M1 to M3, proposal): the same overview opened again from the deck's Guided build mark. */
      revisit: {
        title: (deck: string) => `How ${deck} was built`,
        since: (date: string) => `Built ${date}. Changes you've made since aren't shown here.`,
        back: "Back to the deck",
      },
      /** The example opened from New deck's Guided build row: someone else's finished build, so the line says whose cards set the price. */
      example: {
        title: (deck: string) => `Example: ${deck}`,
        line: (budget: string) => `Built from one player’s cards, with a ${budget} budget. Yours starts from the cards you own.`,
        wrote: "The player wrote",
        back: "Back to your deck",
      },
      /** R1b 2026-12-20: the overview before the deck. Where its 99 came from (the ledger's passes, same names), then the plan. */
      built: {
        label: "How it was built",
        total: (n: number) => `${n} cards`,
        foundation: (n: number) => `${n} for the roles and the mana base`,
        foundationLine: "Foundation · from your cards first",
        best: (n: number) => `${n} best fits for the commander`,
        bestLine: "Best fits · what EDHREC decks play most",
        guided: (n: number, strategy: string) => `${n} swapped in toward ${strategy}`,
        guidedLine: "Guided · picked by this build",
        open: (n: number) => `${n} slots still open`,
        openOne: "1 slot still open",
        openLine: "Choose them on the deck",
        buy: (n: number) => ` · ${n} to buy`,
      },
      /** Guided v2 (R4): the themes fact, the lead's icon then every theme. */
      themesFact: "Themes",
      /** Guided v2 (R2): what code held the draft to, each a head and one line. */
      weighed: {
        label: "What we weighed",
        read: (commanderName: string) => `Built around ${commanderName}’s text`,
        lands: (n: number) => `${n} lands for this curve`,
        landsLine: (avg: string) => `Average mana value ${avg}.`,
        /** After landsLine, with a space, when the draft holds reveal cards. */
        revealsOne: "1 card is a reveal you rarely pay for, so it doesn’t add lands.",
        reveals: (n: number) => `${n} cards are reveals you rarely pay for, so they don’t add lands.`,
        /** After the bracket mark: the bracket the deck plays as, and what put it there. */
        bracket: (name: string) => name,
        /** `first` is every route but the last, comma-joined. */
        bracketThroughOne: (name: string, route: string) => `${name}, through ${route}`,
        bracketThrough: (name: string, first: string, last: string) => `${name}, through ${first} and ${last}`,
        routes: { gameChangers: "Game Changers", extraTurns: "extra turns", comboOne: "a two-card combo", combos: "two-card combos", fastMana: "fast mana", landDenial: "mass land denial" },
        landDenialOneLine: (name: string) => `1 mass land denial card: ${name}.`,
        landDenialLine: (names: readonly string[]) => `${names.length} mass land denial cards: ${names.join(", ")}.`,
        extraTurnsLine: (names: readonly string[]) => `${names.length} extra-turn cards: ${names.join(", ")}.`,
        /** A combo is its cards joined with " + "; `shown` is up to two combos joined with "; ". */
        comboOneLine: (combo: string) => `Two-card combo: ${combo}.`,
        combosLine: (n: number, shown: string) => `${n} two-card combos: ${shown}.`,
        combosMoreLine: (n: number, shown: string, more: number) => `${n} two-card combos: ${shown}; ${more} more.`,
        fastManaOneLine: (name: string) => `1 fast mana card: ${name}.`,
        fastManaLine: (names: readonly string[]) => `${names.length} fast mana cards: ${names.join(", ")}.`,
        /** A bracket by number and name, as Help me choose writes it. */
        named: (bracket: number, name: string) => `${bracket} · ${name}`,
        /** Only when a limit the player set kept the deck short of its bracket (Hugh, 2026-12-22): a head, then why in one line. */
        missed: (picked: string) => `Short of Bracket ${picked}`,
        missedLine: (plays: string, why: string) => `It plays as ${plays}. ${why}`,
        missedWhy: {
          ownedClash: "You don’t own enough Game Changers that fit this deck to make it a 3.",
          ownedHigh: "You don’t own enough Game Changers, extra turns or combos that fit this deck to make it a 4.",
          cap: (bracket: number, cap: string) => `Making it a ${bracket} takes cards over ${cap}, the most Buy some spends on one card.`,
          budgetClash: (budget: string) => `The Game Changers that would make it a 3 don’t fit in your ${budget} budget.`,
          budgetHigh: (budget: string) => `The Game Changers, extra turns or combos that would make it a 4 don’t fit in your ${budget} budget.`,
          /** A strategy takes a deck past High-Power, and none of the cards that do it are in. */
          beyond: "The strategy’s cards that would take it further aren’t in the deck.",
          words: (bracket: number) => `What you wrote rules out the cards that would make it a ${bracket}.`,
        },
        bracketLine: (gc: readonly string[], max: number, bracket: number, combos: boolean) => {
          const g = gc.length === 0 ? "No Game Changers." : `${gc.length} of ${max} Game Changers: ${gc.join(", ")}.`;
          const c = bracket < 4 ? " No two-card combos." : combos ? " Two-card combos allowed." : "";
          return g + c;
        },
        money: (spent: string, cap: string) => `${spent} to buy, no card over ${cap}`,
        moneyBudget: (spent: string, budget: string) => `${spent} of your ${budget} budget`,
        /** On an example, another player's build. */
        moneyBudgetExample: (spent: string, budget: string) => `${spent} of a ${budget} budget`,
        moneyOwned: "Only cards you own",
        moneyLine: (spares: number) => (spares === 1 ? "1 card comes from your spare copies first, at no cost." : `${spares} cards come from your spare copies first, at no cost.`),
        moneyLineExample: (spares: number) => (spares === 1 ? "1 card comes from the player’s spare copies first, at no cost." : `${spares} cards come from the player’s spare copies first, at no cost.`),
        winCons: "Its win conditions stay in",
        winConsLine: (names: readonly string[]) => names.slice(0, 3).join(" · ") + (names.length > 3 ? ` · ${names.length - 3} more` : ""),
        words: "Your words held",
        wordsLine: (labels: readonly string[]) => labels.join(" · "),
        criticOne: "A second look swapped 1 card",
        critic: (n: number) => `A second look swapped ${n} cards`,
        criticLine: "For the curve and protection, after the first draft.",
      },
      /** Guided v2 (R3): the 99 by the role the build gave each card; a tile opens its cards and their reasons. */
      roles: {
        label: (n: number) => `What’s in the ${n}`,
        /** With win conditions drawn above, in their own section. */
        labelOther: (n: number) => `What’s in the other ${n}`,
        hint: "Open a role to see its cards.",
        key: "Key cards",
        keyHint: "Cards this build added that carry the plan.",
        sheetTitle: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
        sheetLead: "Open a card for its details.",
        /** A role whose cards each have a sentence. */
        sheetLeadTold: "What each card does in this deck.",
        sheetClose: (role: string) => `Close ${role}`,
        names: { lands: "Lands", ramp: "Ramp", draw: "Card draw", removal: "Removal", wipe: "Board wipes", protection: "Protection", engine: "Engines", payoff: "Payoffs", wincon: "Win conditions", theme: "Theme", reveal: "Reveals", utility: "Utility" },
        winHint: "How this deck ends a game.",
        winAlso: "Also:",
        /** One card's role, on Key cards. */
        one: { payoff: "Payoff", engine: "Engine", reveal: "Reveal" },
        kept: "stays in",
        /** A free spell code added to fill a short draft (`topUpFree`): it has no model's reason, so this is its line. */
        topUp: "A card you own that fills out the deck.",
        /** The Lands tile's line: `{basics} and {others}, set from the curve.` */
        lands: (basics: string, others: string) => `${basics} and ${others}, set from the curve.`,
        basicOne: "1 basic",
        basics: (n: number) => `${n} basics`,
        otherOne: "1 other land",
        others: (n: number) => `${n} other lands`,
      },
      plays: (deckName: string) => `How ${deckName} plays`,
      playsLine: "The game plan this build aimed at. Analyze the deck for the full Overview.",
      /** On the example, which has no deck page to analyze. */
      playsLineExample: "The game plan this build aimed at.",
      /** Held copies L3 (H6): the run's buys that another deck holds, named. */
      heldIn: (cardCount: number, deck: string) => (cardCount === 1
        ? `1 card this deck needs is in ${deck}. Pull it, or buy a new copy.`
        : `${cardCount} cards this deck needs are in ${deck}. Pull them, or buy new copies.`),
      heldAcross: (cardCount: number, deckCount: number) => (cardCount === 1
        ? `1 card this deck needs is in ${deckCount} of your decks. Pull it, or buy a new copy.`
        : `${cardCount} cards this deck needs are in ${deckCount} of your decks. Pull them, or buy new copies.`),
    },
  },
  /** On the deck's page while the run is going, and after it came up short or failed (G6). */
  line: {
    running: (strategyName: string, clock: string) => `Sharpening toward ${strategyName} · ${clock}`,
    short: (strategyName: string) => `The guided build toward ${strategyName} found fewer than 12 cards. Both credits are back.`,
    failed: (strategyName: string) => `The guided build toward ${strategyName} didn’t come through. Both credits are back.`,
    open: "See the build",
    /** The deck was created but its guided run did not start (the start refused after the sheet's own check passed): said on the deck's page, never silent. */
    refused: "The guided build didn’t start. The deck has the free build.",
    /** Home's resume row has room for the clock alone. */
    runningStamp: (clock: string) => `Sharpening · ${clock}`,
    /** A tile's accessible name: the running line without the clock, which would change its name every second. */
    runningSpoken: (strategyName: string) => `Sharpening toward ${strategyName}`,
    /** Guided v2 (addendum-guided-wait R3): a drafted run's tile and Home stamp. Its page never draws the line: the gate holds it. */
    v2: {
      running: (strategyName: string, clock: string) => `Building toward ${strategyName} · ${clock}`,
      runningStamp: (clock: string) => `Building · ${clock}`,
      runningSpoken: (strategyName: string) => `Building toward ${strategyName}`,
      short: (strategyName: string) => `The guided build toward ${strategyName} couldn’t land in the deck. All 3 credits are back.`,
      failed: (strategyName: string) => `The guided build toward ${strategyName} didn’t come through. All 3 credits are back.`,
    },
  },
} as const;
