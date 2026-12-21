// DRAFT copy for addendum-guided-wait (until /copy-review). The added and changed lines of the proposal's copy files, as diffs against main 94d2490f.

// ===== src/lib/copy/guided-build.ts
// +  /** Guided v2 How it works (addendum-guided-wait H1 to H5): at the top of the sheet's first step, open until the first build. Its steps are the wait's rows. */
// +  /** Guided v2 (addendum-guided-wait M1, proposal): the deck header's ⋯ menu row that opens its Ready overview again. */
// +  menu: {
// +    row: "How it was built",
// +  },
// +  intro: {
// +    kicker: "How it works",
// +    title: "We draft the whole 99 toward your picks",
// +    steps: (commander: string) => [
// +      { title: `We read ${commander}`, line: "What its text rewards and how it wins, so every theme it plays is in the deck." },
// +      { title: "We draft the 99", line: "Each card picked for a role and for the plan, from your cards first, within your bracket and budget." },
// +      { title: "We check it", line: "A second look against your picks and words, then a mana base set from the deck's curve." },
// +    ],
// +    get: { head: "What you get:", line: "the deck, how it plays, and a reason for every card. Undo puts the free build back." },
// +    cost: "3 credits · all 3 come back if it doesn't come through",
// +    hide: "Hide",
// +    folded: "How Guided build works",
// +    foldedTail: "3 credits · a reason for every card",
// +    foldedAria: "Show how Guided build works",
// +  },
// -      cost: "2 credits",
// -      line: "You pick a strategy, a bracket and which cards it can use. We fill the 99 and sharpen 12 to 18 cards toward the strategy.",
// -      back: "Both credits come back if it doesn’t come through or finds fewer than 12.",
// +      cost: "3 credits",
// +      line: "You pick the themes, a bracket and which cards it can use. We draft the whole 99 toward them and check it against your picks.",
// +      back: "All 3 credits come back if it doesn’t come through.",
// +      /** Guided v2 (addendum-guided-wait N1): while the welcome lot can pay for a build. Not a pre-pick: the row only says so. */
// +      welcome: "Welcome credits cover it",
// +      /** Kept whole on one line (never "15" / "left" apart). */
// +      welcomeLeft: (left: number) => `· ${left} left`,
// -      shortMore: (have: number) => `A guided build uses 2 credits, and you have ${have}.`,
// -      shortOff: (have: number) => `A guided build uses 2 credits, and you have ${have}. Free credits alone can’t run one.`,
// +      shortMore: (have: number) => `A guided build uses 3 credits, and you have ${have}.`,
// +      shortOff: (have: number) => `A guided build uses 3 credits, and you have ${have}. Free credits alone can’t run one.`,
// -    confirm: { press: (strategyName: string) => `Build toward ${strategyName}`, pressing: "Building…", line: "Uses 2 credits, held until the run is done." },
// +    confirm: { press: (strategyName: string) => `Build toward ${strategyName}`, pressing: "Building…", line: "Uses 3 credits, held until the run is done." },
// -    bracket: (bracket: number) => `bracket ${bracket}`,
// +    /** Guided v2's wait (addendum-guided-wait W1 to W6): the run's steps as it reaches them, each saying what it found. */
// +    staged: {
// +      usual: "usually about a minute",
// +      slow: "slower than usual, still going",
// +      held: "3 credits held until it’s done. All 3 come back if it doesn’t come through.",
// +      leave: (deckName: string) => `Leave whenever you like. The build runs on our side, not on this page: come back to ${deckName} from Decks and it picks up at the same step, or shows what was built.`,
// +      lost: "We can’t reach the build right now. It’s still running on our side, and we’ll keep checking.",
// +      steps: {
// +        pool: { now: "Gathering the cards that fit", why: "Every card your picks allow in its colours, your spare copies first." },
// +        reading: { now: (commanderName: string) => `Reading ${commanderName}`, why: "Working out what its text rewards, so the deck builds toward it." },
// +        drafting: { now: "Drafting the 99", why: "The long step, about 40 seconds: each card is picked for a role and for the plan." },
// +        checking: { now: "A second look", why: "Checking the draft against your bracket, your budget and your words, and swapping what’s off." },
// +        lands: { now: "Setting the mana base", why: "Lands from the deck’s curve and colours, then the deck is saved." },
// +      },
// +      /** What a finished step found, said back on its row. */
// +      found: {
// +        pool: (cardCount: number) => `${cardCount} cards fit`,
// +        poolSpare: (spareCount: number) => `${spareCount} are spare copies`,
// +        reading: (themes: readonly string[]) => `Reads as ${themes.join(" · ")}`,
// +        drafting: (cardCount: number) => `${cardCount} cards picked`,
// +        checkingNone: "Nothing to swap",
// +        checkingOne: "1 card swapped",
// +        checking: (cardCount: number) => `${cardCount} cards swapped`,
// +        combosOne: "1 combo broken up for your bracket",
// +        combos: (comboCount: number) => `${comboCount} combos broken up for your bracket`,
// +        lands: (landCount: number) => `${landCount} lands`,
// +      },
// +      /** The commander's name when the run did not store it. */
// +      commander: "the commander",
// +    },
// -      held: "Running · 2 credits held",
// +      held: "Running · 3 credits held",
// -      line: "The guided build didn’t come through. Both credits are back.",
// +      line: "The guided build didn’t come through. All 3 credits are back.",
// -      retryLine: "2 credits · same picks",
// +      retryLine: "3 credits · same picks",
// -      retryLineWords: "2 credits · same picks and words",
// +      retryLineWords: "3 credits · same picks and words",
// -      ? `No cards could be sharpened at bracket ${bracket}, so both credits are back.`
// -      : `Only ${cardCount} ${cardCount === 1 ? "card" : "cards"} could be sharpened at bracket ${bracket}, so both credits are back. ${cardCount === 1 ? "It is" : `The ${cardCount} are`} in the deck.`),
// +      ? `No cards could be sharpened at bracket ${bracket}, so all 3 credits are back.`
// +      : `Only ${cardCount} ${cardCount === 1 ? "card" : "cards"} could be sharpened at bracket ${bracket}, so all 3 credits are back. ${cardCount === 1 ? "It is" : `The ${cardCount} are`} in the deck.`),
// +      /** Guided v2 (addendum-guided-wait M1 to M3, proposal): the same overview opened again from the deck's Guided build mark. */
// +      revisit: {
// +        title: (deck: string) => `How ${deck} was built`,
// +        since: (date: string) => `Built ${date}. Changes you've made since aren't shown here.`,
// +        back: "Back to the deck",
// +      },
// -    running: (strategyName: string, clock: string) => `Sharpening toward ${strategyName} · ${clock}`,
// +    running: (strategyName: string, clock: string) => `Building toward ${strategyName} · ${clock}`,
// -    failed: (strategyName: string) => `The guided build toward ${strategyName} didn’t come through. Both credits are back.`,
// +    failed: (strategyName: string) => `The guided build toward ${strategyName} didn’t come through. All 3 credits are back.`,
// -    runningStamp: (clock: string) => `Sharpening · ${clock}`,
// +    runningStamp: (clock: string) => `Building · ${clock}`,
// -    runningSpoken: (strategyName: string) => `Sharpening toward ${strategyName}`,
// +    runningSpoken: (strategyName: string) => `Building toward ${strategyName}`,

// ===== src/lib/copy/welcome-credits.ts
// +    /** Guided v2 (addendum-guided-wait N2 R2): `Build a deck, Upgrade a precon, and more`. Each spend shows while the lot can pay for one. */
// +    tryGuided: "Build a deck",
// +    /** To the precons list, where Upgrade this precon starts. */
// +    tryUpgrade: "Upgrade a precon",
// +    /** Plain words before the link that opens Where they work. */
// +    andThen: "and ",
// +    /** Opens Where they work, after the spends. */
// +    more2: "more",

// ===== src/lib/copy/precon-upgrade.ts
// +    /** Addendum-guided-wait N3: under `2 credits a run.` while the welcome lot can pay for a run. */
// +    welcome: "Welcome credits cover it",
// +    /** Kept whole on one line (never "15" / "left" apart). */
// +    welcomeLeft: (left: number) => `· ${left} left`,

// ===== src/lib/copy/landing.ts
// +      /** While the Guided build is listed (it rides Upgrade's switch): its run is the dearest, at 3 (`GUIDED_UNITS`). */
// +      chipGuided: "1–3 per run",
// -    tip: "Fills the 99 and sharpens 12 to 18 cards toward a strategy you pick.",
// +    tip: "Drafts the whole 99 toward the themes you pick, then checks it against your bracket and budget.",

// ===== src/lib/copy/discovery.ts
// -    // About refresh R2, G7 (Hugh 2026-12-20): the Guided build on New deck's build choice, flat 2 credits (`GUIDED_UNITS`). It rides
// +    // About refresh R2, G7 (Hugh 2026-12-20): the Guided build on New deck's build choice, flat 3 credits since guided v2 (`GUIDED_UNITS`). It rides
// -    { id: 'guided', name: 'Guided build', where: 'New deck, or a commander’s page', what: 'Fills the 99 and sharpens 12 to 18 cards toward a strategy you pick.', cost: '2 credits per build', short: '2 per build', tour: '2 per build', tourCost: '2 credits per build' },
// +    { id: 'guided', name: 'Guided build', where: 'New deck, or a commander’s page', what: 'Drafts the whole 99 toward the themes you pick, then checks it against your bracket and budget.', cost: '3 credits per build', short: '3 per build', tour: '3 per build', tourCost: '3 credits per build' },
