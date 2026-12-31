// Suggested changes v2 (plan 2026-10-27, UI PRs 5a and 5b): the tile and the intake. ONE exported object so it can go to
// /copy-review as a block. PLACEHOLDERS owed to /copy-review, carried verbatim from the handoff's copy file
// (design/design_handoff_the99_suggested_changes_v2, `suggested-changes-v2 · copy strings.ts`, the `tile` and `intake`
// blocks; approved 2026-10-28). PR 6 adds the `wait`, `results`, `bar`, `confirm`, `undone` and `applyFailed`
// blocks verbatim; PR 7b adds the history block; the about block arrives with PR 7.
// US English, no em dashes, and never the words AI, model or LLM.
//
// Reuses, never restates: creditsCopy (the credit line), deckDescriptionCopy.limits (the Kept for this deck box),
// tuningHubCopy (the tile's name and cost), BRACKET_NAMES (the bracket names), strategyName (the focus).
// Strings the boards draw that the handoff's copy file lacks are marked `PLACEHOLDER for /copy-review`.

export const suggestedChangesV2Copy = {
  tile: {
    purpose: "Say what you want changed. You get more cards to add and to cut than you need, and pick.",
    under: (total: number) => `Swaps cards in and out of a deck at 99. This one is at ${total}: top it off first.`,
    over: (cardCount: number) => `Swaps cards in and out of a deck at 99. This one is ${cardCount} over: cut it to 99 first.`,
    topOff: "Top off on Your deck →",
    proposedCuts: "Proposed cuts →",
  },
  /** For a player whose credits cannot start a run: the tile, and the panel in the form's place (`suggested-hold.tsx`). */
  hold: {
    line: {
      more: "A run uses at least 1 credit, and you don’t have one.",
      split: "A run uses at least 1 credit, and you don’t have one to spend right now.",
      wait: "A run uses at least 1 credit, and you don’t have one to spend right now.",
    },
    /** The same three for a run that takes 2: one aimed at a strategy with 5 cards or more to bring in. */
    lineTwo: {
      more: "This run uses 2 credits, and you don’t have enough for it.",
      split: "This run uses 2 credits of one kind, and you don’t have 2 of any kind.",
      wait: "This run uses 2 credits, and you don’t have 2 to spend right now.",
    },
    /** The free tool beside it. The panel only: the tile sits under Consider's own. */
    free: "Consider also finds cards that fit this deck, and it’s free.",
    get: "Get more credits →",
    /** While reward credits are on, the same page lists what earns them. */
    getOrEarn: "Buy or earn more →",
    earn: "Earn free credits →",
    consider: "Use Consider for free →",
  },
  intake: {
    lead: "Say how many cards to change and what you’re after. You get more of each than you asked for, and you pick.",
    count: {
      title: "How many cards?",
      sub: "cards in · the same number come out",
      line: (swapCount: number, pool: number) => `${swapCount} in, ${swapCount} out. You’ll pick from about ${pool} of each.`,
      price: "1 to 4 uses 1 credit, 5 to 15 uses 2",
      /** The credits held pay for a small run only, so the count stops there. */
      capped: "Your credits cover up to 4 cards.",
      atMax: "15 at most",
      // PLACEHOLDER for /copy-review: the stepper's accessible names (the board draws only − and +).
      fewer: "Fewer cards",
      more: "More cards",
      countLabel: "Cards to change",
    },
    request: {
      title: "What are you looking to change?",
      placeholder: "In your own words, or leave it empty.",
    },
    noticed: {
      head: "What we noticed",
      help: "Tap one to add its words to your request. Change them as you like.",
      kinds: { role: "role", focus: "focus", game: "game", new: "new" },
      // The sentence a tap appends.
      roleShort: (role: string, have: number, target: number) => `More ${role}: the deck runs ${have} of a target ${target}.`,
      focus: (focus: string) => `Lean into ${focus}, the deck’s focus.`,
      // PLACEHOLDER for /copy-review: the chips' own faces, as the Intake board draws them. The worst role gap, then the
      // second one; the focus; the newest dated game note, quoted, with its date as the chip's figure.
      roleShortChip: (role: string) => `Short on ${role}`,
      roleOf: (have: number, target: number) => `${have} of ${target}`,
      roleIsChip: (role: string, have: number, target: number) => `${role} is ${have} of ${target}`,
      focusChip: (focus: string) => `Lean into ${focus}`,
      focusMeta: "the focus",
      /** On each chip of a focus of two strategies. */
      focusMetaEach: "a focus",
      gameChip: (note: string) => `“${note}”`,
      // PLACEHOLDER for /copy-review: the sentence a game note's chip appends (the board draws the chip, not its words).
      gameSentence: (note: string, date: string) => `In my ${date} game: “${note}”.`,
      // New cards for your decks (handoff design_handoff_the99_new_cards_decks, G1), DRAFT for /copy-review: the chip,
      // its count, and the sentence a tap appends, naming the first three cards as the box's own tags (`formatTag`).
      newChip: (setName: string) => `New in ${setName}`,
      newMeta: (cardCount: number) => (cardCount === 1 ? "1 card" : `${cardCount} cards`),
      newSentence: (setName: string, tags: readonly string[], cardCount: number) => {
        const more = cardCount - tags.length;
        const list = more > 0
          ? `${tags.join(", ")}${tags.length > 1 ? "," : ""} and ${more} more`
          : tags.length > 1 ? `${tags.slice(0, -1).join(", ")}${tags.length > 2 ? "," : ""} and ${tags.at(-1)}` : (tags[0] ?? "");
        return `Consider the new ${setName} cards: ${list}.`;
      },
      // G2: a deck EDHREC lists no new cards for still gets the chip while the set is new; the run reads the set itself.
      newMetaOpen: "the set",
      newSentenceOpen: (setName: string) => `Look through the new ${setName} cards for any that suit this deck.`,
    },
    bracket: {
      head: "Bracket",
      now: (bracketNumber: number, name: string) => `now ${bracketNumber} · ${name}`,
      keep: (bracketNumber: number, name: string) => `Keep at ${bracketNumber} · ${name}`,
      down: (bracketNumber: number, name: string) => `Down to ${bracketNumber} · ${name}`,
      up: (bracketNumber: number, name: string) => `Up to ${bracketNumber} · ${name}`,
      noteKeep: (bracketNumber: number, name: string) => `Nothing it suggests moves the deck out of bracket ${bracketNumber} · ${name}. A card that would is left out.`,
      noteDown: (bracketNumber: number, name: string) => `Cuts lead with what holds the deck above bracket ${bracketNumber} · ${name}. Additions stay inside it.`,
      noteUp: (bracketNumber: number, name: string) => `Additions lean toward what takes the deck to bracket ${bracketNumber} · ${name}, and each one that does says so.`,
      // PLACEHOLDER for /copy-review: a deck read as a range ("Exhibition or Core"). The board draws a single bracket only.
      nowRange: (lowBracketNumber: number, highBracketNumber: number, face: string) => `now ${lowBracketNumber} or ${highBracketNumber} · ${face}`,
      keepRange: (lowBracketNumber: number, highBracketNumber: number, face: string) => `Keep at ${lowBracketNumber} or ${highBracketNumber} · ${face}`,
      noteKeepRange: (lowBracketNumber: number, highBracketNumber: number, face: string) => `Nothing it suggests moves the deck out of bracket ${lowBracketNumber} or ${highBracketNumber} · ${face}. A card that would is left out.`,
    },
    restrictions: { title: "Any restrictions?", sub: "kept for this deck, so the next run starts with them" },
    send: "Suggest changes",
    /** Send's and Run it again's word from the press until the run is drawn (pending pattern K2). */
    sending: "Starting…",
    /** On the form once the next run that finds nothing keeps a credit (`v2/misses.ts`). */
    misses: (missCount: number, units: number) =>
      `${missCount} of your runs in the last day found nothing you could apply. If this one finds nothing either, it ${units === 2 ? "uses 1 credit and returns 1" : "still uses its credit"}.`,
    reads: "Your words lead. The run also reads",
    reads2: ", in that order.",
    // PLACEHOLDER for /copy-review: the footer's first part (the deck's overview, when it has one; the other parts reuse
    // deckTuningCopy.manifest and deckDescriptionCopy.manifest) and its link to History (Intake board A).
    readsOverview: "the overview",
    readsMaybe: (cardCount: number) => `your Maybeboard (${cardCount === 1 ? "1\u00a0card" : `${cardCount}\u00a0cards`})`,
    lastRun: (date: string) => `Last run ${date} · History ›`,
    same: {
      body: (date: string, units: number) =>
        `Same request as your ${date} run, on the same list. A new run uses ${units === 2 ? "2 credits" : "1 credit"} and will likely name many of the same cards.`,
      again: "Run it again",
      open: (date: string) => `Open ${date}’s run`,
      /** That run left nothing to apply, so the same request on the same deck is not run again. */
      nothing: (date: string) =>
        `Your ${date} run asked for this, and it found nothing you could apply. Change the request, your limits, or the deck, then try again.`,
    },
    drift: (total: number) => `The deck is at ${total} now. Suggested changes keeps a deck at 99, so it waits until you’re back there.`,
  },
  wait: {
    soFar: (addCount: number, cutCount: number) => `${addCount} to add and ${cutCount} to cut so far`,
    done: (addCount: number, cutCount: number) => `${addCount} to add and ${cutCount} to cut · done`,
    leave: "Pick while it works. Leave whenever you like: the run keeps going, its tile shows it, and it lands in History.",
    stillFinding: "Still finding more",
    soFarAsked: (foundCount: number, askedCount: number) => `${foundCount} so far · asked for ${askedCount}`,
    // An all-in side's end line (Wait D, E: "asked for 15").
    askedFor: (askedCount: number) => `asked for ${askedCount}`,
    cutsNext: "Cuts start once the first additions are in.",
    allIn: (swapCount: number) => `All ${swapCount} in`,
    groupedNow: " · grouped by type now",
    newMark: "new",
    applyWaits: "Apply opens when both lists are in. Your picks are kept.",
    stillFindingTally: "still finding more",
    // About 45 seconds.
    slow: "This is taking a while. Some cards didn’t pass the checks, so it’s looking further. Keep picking, or leave: it keeps going and lands in History.",
    // About 2 minutes.
    slower: "Still going. It won’t stop early, and your picks are kept.",
    finishedShort: (addCount: number, cutCount: number, side: string, shortCount: number, askedCount: number, reason: string) =>
      `Found ${addCount} to add and ${cutCount} to cut. ${side} came up ${shortCount} short of ${askedCount}: ${reason}.`,
  },
  results: {
    lead: (pickLimit: number) => pickLimit === 1 ? "Pick one to add and one to cut." : `Pick the same number of adds and cuts. One of each is enough, and you can take up to ${pickLimit}.`,
    /** Over each list, and over Proposed cuts': the order the run put them in. */
    order: "Most impactful first",
    aimed: (bracketNumber: number, name: string) => `aimed at ${bracketNumber} · ${name}`,
    youAsked: "You asked",
    noRequest: "No request. The run worked from the deck’s own gaps.",
    additions: "Additions",
    cuts: "Cuts",
    chosen: (chosenCount: number) => `${chosenCount} picked`,
    applied: (appliedCount: number) => `${appliedCount} applied`,
    pick: "Pick",
    picked: "✓ Picked",
    added: "Added",
    cut: "Cut",
    notPicked: "Not picked",
    group: "Group",
    typeHead: (inDeck: number) => `${inDeck} in the deck`,
    roleHead: (have: number, target: number) => `you have ${have} of ${target}`,
    withPicks: (cardCount: number) => `${cardCount} with your picks`,
    flagAsked: "the bracket you asked for",
    shortCap: (found: number, cap: string) => `Found ${found} ${found === 1 ? "addition" : "additions"} under your ${cap} cap`,
  },
  /** The Maybeboard in a run (handoff `design_handoff_the99_two_strategies_maybeboard`): the words on an addition that came
   *  from it, or one line when none did. */
  maybe: {
    from: "From your Maybeboard",
    checked: (cardCount: number) => `Your Maybeboard was checked too. ${cardCount === 1 ? "Its 1 card wasn’t" : `None of its ${cardCount} cards was`} a better fit this time.`,
    /** The request named the Maybeboard and it held nothing. */
    empty: "Your Maybeboard is empty, so there was nothing to pick from.",
  },
  /** Over the picks a failed or empty run leaves on screen: they are an earlier run's. */
  fromRun: (day: string) => `From your run on ${day}`,
  bar: {
    none: (pickLimit: number) => `Pick up to ${pickLimit} of each. The two counts must match, so the deck stays at 99.`,
    unequal: (addCount: number, cutCount: number, moreCount: number, side: string) => `${addCount} in, ${cutCount} out. Pick ${moreCount} more ${side} to apply, so the deck stays at 99.`,
    wouldGo: (total: number) => `the deck would go to ${total}`,
    stays: "stays at 99",
    bracketStays: (bracketNumber: number, name: string) => `bracket stays ${bracketNumber} · ${name}`,
    bracketReached: (fromBracket: number, toBracket: number, name: string) => `bracket ${fromBracket} → ${toBracket} · ${name}, as asked`,
    bracketMissed: (askedBracket: number, name: string, fromBracket: number) =>
      `You asked for bracket ${askedBracket} · ${name}. None of your picks moves it: pick a flagged addition to get there, or apply these and stay at bracket ${fromBracket}.`,
    apply: (changes: number) => `Apply ${changes} changes`,
    /** Nothing picked yet. */
    empty: "Adds and cuts have to match, so the deck stays at 99.",
    phoneEmpty: "Same number of each",
    // The bar on a phone: one short line where desktop has the sentence.
    phoneNone: (pickLimit: number) => `Pick up to ${pickLimit} of each`,
    phoneUnequal: (moreCount: number, side: string) => `Pick ${moreCount} more ${side}`,
    applied: "back at 99",
    appliedHead: "Back at 99",
    appliedLine: "Applied as one change. The rest stay here: pick another equal set to take more.",
    undo: (changes: number) => `Undo all ${changes}`,
  },
  confirm: {
    eyebrow: "Suggested changes",
    title: (swapCount: number) => `Apply ${swapCount} in, ${swapCount} out`,
    lead: (bracket: string) => `The deck stays at 99. ${bracket}`,
    comingIn: (cardCount: number) => `Coming in · ${cardCount}`,
    goingOut: (cardCount: number) => `Going out · ${cardCount}`,
    apply: (changes: number) => `Apply ${changes} changes`,
    // The set misses the bracket asked for: the press says where the deck lands, and the second button goes back.
    applyMove: (toBracket: number) => `Apply, move to bracket ${toBracket}`,
    applyStay: (stayBracket: number) => `Apply, stay at bracket ${stayBracket}`,
    changePicks: "Change picks",
    // Small items 4, item 2 (Other-Decks board, the confirmation): a held addition's staged pull, the Undo that takes the
    // choice back, and the foot line drawn only while a held card is coming in. `in {deck}`, `in N decks`, `Pull it` and
    // the picker are Review changes' shipped copy (deckVersioningCopy.review).
    pullsFrom: (deck: string) => `pulls from ${deck}`,
    unstage: "Undo",
    unstageA11y: (card: string, deck: string) => `Undo pulling ${card} from ${deck}`,
    heldFoot: "A card you don’t pull stays in its deck too.",
  },
  // Undo all refused because a deck a copy was pulled out of has moved on since (committed, or the card's row edited).
  // Shown where the undo’s refusal already shows. No board draws it. Passed /copy-review 2026-10-30.
  undoPullRefused: (deck: string) => `Couldn’t undo: ${deck} has changed since the pull. Nothing changed.`,
  undone: (changes: number) => `Undone. All ${changes} are back as they were, and your picks are still here: apply them again or change them.`,
  applyFailed: { title: "Couldn’t apply. Nothing changed, and your picks are kept.", detail: "Try Apply again in a moment." },
  // PR 6: strings the Wait, Results, Short-Run and Apply boards draw (or a state needs) that the handoff's copy file
  // lacks. Each names the board it is read off. Passed /copy-review 2026-10-28.
  run: {
    /** The live tally's two figures; the minus is U+2212. */
    tallyIn: (cardCount: number) => `+${cardCount} in`,
    tallyOut: (cardCount: number) => `−${cardCount} out`,
    // The results head's `New run` (Results boards): a fresh intake, the request box empty as always.
    newRun: "New run",
    // You asked's quieter line (Results boards: "3 in, 3 out · keep 2 · Core · no cap · any set · any card").
    askedCount: (swapCount: number) => `${swapCount} in, ${swapCount} out`,
    askedKeep: (bracketNumber: number, name: string) => `keep ${bracketNumber} · ${name}`,
    // Keep on a deck read as a range, as the intake offered it ("Keep at 1 or 2 · Exhibition or Core").
    askedKeepRange: (lowBracketNumber: number, highBracketNumber: number, face: string) => `keep ${lowBracketNumber} or ${highBracketNumber} · ${face}`,
    askedCap: (dollars: string) => `most ${dollars} a card`,
    askedNoCap: "no cap",
    askedSets: (setNames: string) => `from ${setNames}`,
    askedAnySet: "any set",
    askedOwned: "cards you own",
    // Bold after `askedOwned` when the run also offered copies held in other decks (Small items 4, item 2).
    askedOtherDecks: "including your other decks",
    askedAnyCard: "any card",
    // The phone halves' accessible name (the board draws only the two segments).
    halves: "Additions or cuts",
    // The wait's phone segment for a side not started yet (Wait A: "Cuts next").
    next: "next",
    // A side's head while it is arriving (Wait A: "Additions 4 so far").
    soFar: (foundCount: number) => `${foundCount} so far`,
    // Apply while it is off (Results-3 A, B and the wait: the board draws the bare word).
    applyOff: "Apply",
    // The bar with nothing picked (Results-3 A: the quiet count alone).
    nonePicked: "0 in · 0 out",
    // The lead once a set is applied (Results-3 D).
    appliedLead: (swapCount: number, rest: number) => `Applied ${swapCount} in, ${swapCount} out. The deck is back at 99.${
      rest === 0 ? "" : rest === 1 ? " The other one stays here." : ` The other ${rest} stay here.`}`,
    // A pick refused (the line was taken, or the run retired): the row rolls back and says so.
    pickRefused: "Couldn’t save that pick. Try again.",
  },
  // The short-run head (Short-Run A/B, Wait E). `found` is the shorter list's count. Passed /copy-review 2026-10-28.
  // Every line naming the run's credits takes `units`, what the run's own unit charged (`V2Ask.units`): 2, or 1 for a
  // run from before every run cost 2 and for one that left fewer than 5 swaps (`FEW_UNITS`).
  short: {
    // Short-Run A, the cap (charged): `results.shortCap` is the head.
    capBody: (askedCount: number, dropped: number, cap: string, pickLimit: number) =>
      `You asked for ${askedCount}. The run named ${dropped} more that cost over ${cap} a card, so you can apply up to ${pickLimit} of each.`,
    capCredit: (units: number) => `${units === 2 ? "2 credits" : "1 credit"} used: your cap set the count`,
    capLink: "Raise the cap in a new run ›",
    // The other restrictions that can bind a list (spec §5.5), charged as the cap is.
    setHead: (found: number, side: string) => `Found ${found} ${side} in the sets you chose.`,
    ownedHead: (found: number, side: string) => `Found ${found} ${side} you own.`,
    aimHead: (found: number, side: string) => `Found ${found} ${side} that ${found === 1 ? "fits" : "fit"} the bracket you chose.`,
    bodyBound: (askedCount: number, pickLimit: number) => `You asked for ${askedCount}. Your limits held the run short, so you can apply up to ${pickLimit} of each.`,
    // Owned only, and every owned card that fits was used: the pool ran out, not the run.
    ownedExhaustedBody: (askedCount: number, pickLimit: number) => `You asked for ${askedCount}. That’s every card you own that fits, so you can apply up to ${pickLimit} of each.`,
    boundCredit: (units: number) => `${units === 2 ? "2 credits" : "1 credit"} used: your limits set the count`,
    /** Fewer than 5 swaps, whatever held it short (`FEW_UNITS`), so 1 of the run's 2 credits came back. */
    fewCredit: "1 credit used, 1 returned: fewer than 5 swaps",
    // Short on its own, no limit to blame, and charged by what it found: `refundHead` is the head.
    shortBody: (askedCount: number, pickLimit: number) => `You asked for ${askedCount}. The rest didn’t pass our checks, so you can apply up to ${pickLimit} of each.`,
    /** The same two, on a run aimed at a strategy, whose cards set the count. */
    towardBound: (cardCount: number, pickLimit: number, out: readonly string[]) =>
      `It had ${cardCount} cards to swap in. The bracket you chose ${out.length > 0 ? `leaves out ${new Intl.ListFormat("en-US").format(out)}` : "held it short"}, so you can apply up to ${pickLimit} of each.`,
    towardShort: (cardCount: number, pickLimit: number) => `It had ${cardCount} cards to swap in. The rest didn’t pass our checks, so you can apply up to ${pickLimit} of each.`,
    shortCredit: (units: number) => `${units === 2 ? "2 credits" : "1 credit"} used`,
    boundLink: "Change them in a new run ›",
    // Short-Run B, no restriction explains it (refunded).
    refundHead: (found: number, side: string) => `Found ${found} ${side}.`,
    refundBody: (askedCount: number, units: number) =>
      `You asked for ${askedCount}. Nothing you set explains the gap: the run fell short on its own, so ${units === 2 ? "both credits are" : "the credit is"} back.`,
    refundCredit: (units: number) => (units === 2 ? "2 credits returned" : "Credit returned"),
    // Short-Run B with the allowance's standing: "Credit returned · 5 of 5 left".
    refundCreditLeft: (units: number, left: number, total: number) =>
      `${units === 2 ? "2 credits returned" : "Credit returned"} · ${left} of ${total} left`,
    // A head's side, by the count it follows ("Found 1 addition you own.").
    additions: (additionCount: number) => (additionCount === 1 ? "addition" : "additions"),
    cuts: (cutCount: number) => (cutCount === 1 ? "cut" : "cuts"),
    // Wait E's reason, after "Cuts came up 3 short of 15: ".
    reasons: {
      overCap: "the rest cost over your cap",
      offSet: "the rest are outside the sets you chose",
      notOwned: "the rest are cards you don’t own",
      ownedExhausted: "that’s every card you own that fits",
      bracketAim: "the rest don’t fit the bracket you chose",
      none: "too few passed the checks",
    },
    sideAdditions: "Additions",
    sideCuts: "Cuts",
    // The bracket choice left no cut to make, so nothing can be applied: refunded whole.
    // `miss`: the player's runs had already found nothing `FREE_MISSES` times in a day, so this one kept a credit.
    noCutsBound: (units: number) =>
      `None of the cuts fit the bracket you chose, so nothing here can be applied and ${units === 2 ? "both credits are" : "the credit is"} back. Your additions stay here to read.`,
    // Plan P4: the cut call failed or kept nothing, so the run ended with its additions and no cuts, refunded.
    noCuts: (units: number) =>
      `The cuts didn’t come through this time, so nothing here can be applied and ${units === 2 ? "both credits are" : "the credit is"} back. Your additions stay here to read.`,
    noCutsBoundMiss: (units: number) => `None of the cuts fit the bracket you chose, so nothing here can be applied. This run used ${units === 2 ? "1 credit and returned 1" : "its credit"}, because your earlier runs in the last day found nothing either. Your additions stay here to read.`,
    noCutsMiss: (units: number) => `The cuts didn’t come through this time, so nothing here can be applied. This run used ${units === 2 ? "1 credit and returned 1" : "its credit"}, because your earlier runs in the last day found nothing either. Your additions stay here to read.`,
    /** A run that kept no addition. */
    none: (units: number) => `This run found nothing you could apply, so ${units === 2 ? "both credits are" : "the credit is"} back. Change the request, your limits, or the deck, then try again.`,
    noneMiss: (units: number) => `This run found nothing you could apply. It used ${units === 2 ? "1 credit and returned 1" : "its credit"}, because your earlier runs in the last day found nothing either. Change the request, your limits, or the deck, then try again.`,
  },
  // Down's missed aim (the handoff words only Up's: "pick a flagged addition").
  barMissedDown: (askedBracket: number, name: string, fromBracket: number) =>
    `You asked for bracket ${askedBracket} · ${name}. None of your picks moves it: pick a cut that lowers it to get there, or apply these and stay at bracket ${fromBracket}.`,
  // Keep's warning: the picked set leaves the bracket the player asked to keep. `kept` is "3 · Clash", or "1 or 2" for a range.
  barMoved: {
    meta: (keptBracket: string, toBracket: number, name: string) => `bracket ${keptBracket} → ${toBracket} · ${name}`,
    lead: (kept: string) => `You asked to keep bracket ${kept}.`,
    cutHold: (cardName: string, toBracket: number, holdName: string, keptBracket: string) =>
      `Cutting ${cardName} takes the deck to bracket ${toBracket}. Take ${holdName} as one of your additions to stay at bracket ${keptBracket}, or apply these and move to bracket ${toBracket}.`,
    cutLeave: (cardName: string, toBracket: number, keptBracket: string) =>
      `Cutting ${cardName} takes the deck to bracket ${toBracket}. Leave ${cardName} in to stay at bracket ${keptBracket}, or apply these and move to bracket ${toBracket}.`,
    addHold: (cardName: string, toBracket: number, holdName: string, keptBracket: string) =>
      `Adding ${cardName} takes the deck to bracket ${toBracket}. Take ${holdName} as one of your cuts to stay at bracket ${keptBracket}, or apply these and move to bracket ${toBracket}.`,
    addLeave: (cardName: string, toBracket: number, keptBracket: string) =>
      `Adding ${cardName} takes the deck to bracket ${toBracket}. Leave ${cardName} out to stay at bracket ${keptBracket}, or apply these and move to bracket ${toBracket}.`,
    // No one card does it.
    several: (toBracket: number, keptBracket: string) =>
      `Together, these picks take the deck to bracket ${toBracket}. Change your picks to stay at bracket ${keptBracket}, or apply these and move to bracket ${toBracket}.`,
    keptRange: (lowBracket: number, highBracket: number) => `${lowBracket} or ${highBracket}`,
  },
  // The confirmation's two short lines when the set misses the bracket asked for: what the picks do, then how to stay.
  confirmWarn: {
    cut: (cardName: string, toBracket: number) => `Cutting ${cardName} moves the deck to bracket ${toBracket}.`,
    add: (cardName: string, toBracket: number) => `Adding ${cardName} moves the deck to bracket ${toBracket}.`,
    several: (toBracket: number) => `These picks move the deck to bracket ${toBracket}.`,
    addFix: (holdName: string, keptBracket: string) => `Swap in ${holdName} to stay at bracket ${keptBracket}.`,
    cutFix: (holdName: string, keptBracket: string) => `Cut ${holdName} to stay at bracket ${keptBracket}.`,
    keepFix: (cardName: string, keptBracket: string) => `Keep ${cardName} to stay at bracket ${keptBracket}.`,
    leaveFix: (cardName: string, keptBracket: string) => `Leave ${cardName} out to stay at bracket ${keptBracket}.`,
    changeFix: (keptBracket: string) => `Change your picks to stay at bracket ${keptBracket}.`,
    missed: (askedBracket: number) => `These picks don’t reach bracket ${askedBracket}.`,
    missedUp: "Pick a flagged addition to get there.",
    missedDown: "Pick a cut that lowers it to get there.",
  },
  // A Keep line's own bracket flag: the bar speaks for the whole set, so the line says it speaks for itself.
  onItsOwn: {
    raises: "On its own, it raises the deck’s bracket to",
    lowers: "On its own, it lowers the deck’s bracket to",
    changes: "On its own, it changes the deck’s bracket to",
  },
  // The bar's sides, as `bar.unequal` names them ("Pick 1 more cut").
  barSide: { add: (additionCount: number) => (additionCount === 1 ? "addition" : "additions"), cut: (cutCount: number) => (cutCount === 1 ? "cut" : "cuts") },
  // The confirmation's close and its press while it applies.
  confirmClose: "Close",
  applying: "Applying…",
  undoing: "Undoing…",
  // A v10 run once the switch is on (spec §10, the cutover): read-only.
  pastRun: "From before Suggested changes asked how many, so it’s here to read. Start a new run to pick changes.",
  // PR 7b: History (History A, B and C). `summary` and `oldRunLead` verbatim from the handoff's copy file; the rest are
  // read off the boards and are PLACEHOLDERS for /copy-review. The past-run note and the dates are tuningHubCopy's.
  history: {
    summary: (askedCount: number, found: string, applied: string) => `${askedCount} asked · ${found} found · ${applied} applied`,
    oldRunLead: (swapCount: number, date: string) => `Applied ${swapCount} in, ${swapCount} out on ${date}.`,
    // History A: the two lists' counts, as `found` and `applied` quote them ("14 + 21", "3 + 3").
    pair: (addCount: number, cutCount: number) => `${addCount} + ${cutCount}`,
    // History A: an ok run leads with its count as You asked writes it ("3 in, 3 out · 5 + 5 found · 3 + 3 applied").
    summaryOk: (count: string, found: string, applied: string) => `${count} · ${found} found · ${applied} applied`,
    // History A: `summary` for a short run that read a price cap ("20 asked · 14 + 21 found under $2 · 14 + 14 applied").
    summaryCapped: (askedCount: number, found: string, cap: string, applied: string) =>
      `${askedCount} asked · ${found} found under ${cap} · ${applied} applied`,
    // History A: a run nothing was applied from ("nothing applied").
    appliedNone: "nothing",
    // History A: a run asked with the box left empty.
    noRequest: "No request",
    // History A: a run being made ("10 in, 10 out · choosing cuts"), with the tile's words.
    running: (swapCount: number, statusText: string) => `${swapCount} in, ${swapCount} out · ${statusText}`,
    // Wait A's tile and History A: the run is choosing its cuts. Before that it is `tuningHubCopy.runningWords.suggested`.
    choosingCuts: "choosing cuts",
    // History B: after `oldRunLead`, the unpicked rows ("The other 4 are still pickable.").
    // With none left the clause is left out (empty); one left is singular. PLACEHOLDERS for /copy-review.
    oldRunRest: (rest: number) => (rest === 0 ? "" : rest === 1 ? "The other one is still pickable." : `The other ${rest} are still pickable.`),
    // History B on desktop, verbatim from the board: "The other 4 are still pickable while the deck is on version 4."
    oldRunRestVersion: (rest: number, version: number) => (rest === 0 ? ""
      : rest === 1 ? `The other one is still pickable while the deck is on version ${version}.`
        : `The other ${rest} are still pickable while the deck is on version ${version}.`),
    // History C: the lists and what was applied from them ("5 to add and 5 to cut · 2 + 2 applied on Oct 19.").
    staleLists: (addCount: number, cutCount: number) => `${addCount} to add and ${cutCount} to cut`,
    staleApplied: (applied: string, date: string) => ` · ${applied} applied on ${date}.`,
    // History C with nothing applied from the run (the board draws only a run with some applied).
    staleListsOnly: (addCount: number, cutCount: number) => `${addCount} to add and ${cutCount} to cut.`,
  },
  // Why these cards (handoff design_handoff_the99_overview_stages §2, PR 2a): the words the APP writes into a side's line
  // around the model's group phrases ("Five are answers at one or two mana, like Swords to Plowshares; three keep cards
  // coming."). The model writes no counts; the app counts each group's cards still kept and writes the word.
  why: {
    // A group's count as a word, by its value (`counts[5]` is "five"), through 30: a side keeps up to `askFor(20)` rows.
    // The first group's word is capitalized.
    counts: [
      "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
      "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
      "twenty-one", "twenty-two", "twenty-three", "twenty-four", "twenty-five", "twenty-six", "twenty-seven", "twenty-eight",
      "twenty-nine", "thirty",
    ],
    // Before a group's card link.
    like: ", like ",
    // Between two groups, and at the end of the line.
    between: "; ",
    end: ".",
  },
  // The Why these cards box and each list's own line (handoff overview_stages §2, Why-These boards A to C). The held
  // lines stand in from the first row while the run streams, so nothing lands above a list being picked from.
  whyBox: {
    title: "Why these cards",
    heldBox: "Written once both lists are in. Pick while you wait.",
    heldSide: "Said once both lists are in.",
  },
} as const;
