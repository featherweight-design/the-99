import type { StoreInfo } from "../stores/info";
import type { JobKey } from "../swaps/stand-ins";

/**
 * The swap tools' words (sub-project 4): cheaper stand-ins in Shopping, and Fits your decks.
 * Transcribed from the handoff's `swap-tools · copy strings.ts` (Design R4), one surface at a time as
 * each ships; every string is owed to /copy-review. Figures arrive formatted: this module owns the
 * words only.
 */
export const swapToolsCopy = {
  // ── The limit line (under PriceStrip, Shopping only) ─────────────────
  limit: {
    lead: "Marking cards over",
    editAria: (figure: string) => `Change the limit, now ${figure}`,
    defaultChip: "default",
    /** The figure is always the $10 default. */
    reset: (figure: string) => `reset to ${figure}`,
    save: "Save",
    cancel: "cancel",
    fieldAria: "Limit per card, in dollars",
    invalid: "Use a whole dollar figure from 1 to 100,000.",
    overCount: (cardCount: number) => `${cardCount} over`,
    noneOver: (figure: string) => `none over ${figure}`,
  },

  // ── The row (DecklistRow, Shopping) ─────────────────────────────────
  row: {
    /** Meta line, --warning mono. */
    over: (figure: string) => `over ${figure}`,
    /** The ⇄ on an over row (R2: marked rows only). */
    swapOverAria: (name: string, figure: string) => `Cheaper stand-ins for ${name}, over your ${figure} limit`,
    // The receipt a take leaves in the cut row's slot (UndoRow's shell).
    receipt: (cut: string, add: string) => `${cut} → ${add}`,
    receiptFree: (cut: string, add: string) => `${cut} → ${add}, your free copy`,
    receiptAria: (cut: string, add: string) => `Swapped ${cut} for ${add}`,
    receiptOneCopy: (add: string) => `one copy → ${add}`,
    /** H2: reverses both halves, in the sheet and on the receipt alike. */
    undoSwap: "Undo swap",
    undoSwapAria: (cut: string, add: string) => `Undo the swap: put ${cut} back and take ${add} out`,
  },

  // ── A stand-in's card, stacked over the sheet (CardModal footer slot) ──
  modal: {
    /** The door on a card opened from a Shopping row (addendum §2). */
    seeStandIns: "See cheaper stand-ins →",
    underLimit: (figure: string) => `under your ${figure} limit`,
    overLimit: (figure: string) => `over your ${figure} limit`,
    /** The door after a take, in place of the link (addendum §3). Owed to /copy-review (F21). */
    swapped: (add: string) => `swapped out · ${add} is in`,
    inPlaceOf: (cut: string, deck: string) => `in place of ${cut}, in ${deck}`,
    /** Phone footer: desktop reads "Take". */
    take: (add: string) => `Take ${add}`,
  },

  // ── The stand-ins sheet (ModalChrome body, 640) ──────────────────────
  sheet: {
    title: "Cheaper stand-ins",
    closeAria: "Close cheaper stand-ins",
    /** Opened over a card: the close is the way back to it (addendum §3). Owed to /copy-review (F21). */
    backToCardAria: (card: string) => `Back to ${card}`,
    /** The stacked card's way back. */
    backLabel: "Cheaper stand-ins",
    replacing: (deck: string) => `replacing, in ${deck}`,
    /** F5: a sold-out original lists free copies only. */
    leadSoldOut: "This card is sold out everywhere we check, so only the copies you already own are listed here.",
    /** Over the picks for a Game Changer (Hugh, 2026-12-27). */
    leadGameChanger: (card: string) => `${card} is a Game Changer, so even the closest match is a step down.`,
    // Three picks (Hugh, 2026-12-27): the few cards that come close, then the rest behind one press.
    closestTo: (card: string) => `closest to ${card}`,
    halfPrice: "half the price or less",
    closestMatch: "closest match",
    saves: (figure: string) => `saves ${figure}`,
    /** Said when this commander's decks play the card often: no figure on a stand-in. */
    oftenPlayed: (commander: string) => `${commander} decks often play it`,
    alsoLook: "also worth a look",
    seeMore: (cardCount: number) => `See ${cardCount} more`,
    /** The same press where no card came close enough to lead. */
    seePart: (cardCount: number) => (cardCount === 1 ? "See 1 card that does part of its job" : `See ${cardCount} cards that do part of its job`),
    noneClose: {
      heading: "Nothing cheaper comes close",
      body: (card: string) => `We didn’t find a cheaper card in your colors that does what ${card} does. It’s worth keeping if you can.`,
    },
    showFewer: "Show fewer",
    free: "free",
    /** What a pick keeps of the card it replaces: one line each, after a check mark. */
    keeps: {
      jobs: (jobList: string) => `Keeps the ${jobList}`,
      findsAny: "Still finds any card",
      /** `what` carries its own article: `an instant or sorcery card`. */
      finds: (what: string) => `Still finds ${what}`,
      oneColor: (color: string) => `Makes ${color}`,
      bothColors: "Makes both of its colors",
      allColors: "Makes all of its colors",
    },
    /** What a pick costs or loses against it: one line each, after a dash. */
    costs: {
      moreMana: (mana: number) => `Costs ${mana} more mana`,
      goesTo: (place: string, usual: string) => `Goes ${place}, not ${usual}`,
      /** `cost` is the card's own words: `sacrifice a creature`. */
      alsoHaveTo: (cost: string) => `You also have to ${cost}`,
      loses: (jobList: string) => `Loses the ${jobList}`,
      entersTapped: "Enters tapped",
      entersTappedUnless: (condition: string) => `Enters tapped unless ${condition}`,
      /** `what` is the mana it is paid for: `coloredMana`, or the colors by name when it is only some. */
      life: (lifeAmount: number, what: string) => `Costs ${lifeAmount} life for ${what}`,
      lifeFetch: (lifeAmount: number) => `Costs ${lifeAmount} life to use`,
      needs: (landType: string, what: string) => `Needs ${landType} for ${what}`,
      coloredMana: "colored mana",
      /** A condition read the short way: the lands that enter untapped only in the first turns of a game. */
      early: "it’s one of your first three turns",
      /** …and the ones that ask you to reveal or control a kind of creature. */
      revealed: (creatureType: string) => `you reveal or control a ${creatureType}`,
      basicOnly: "Finds only a basic land",
      staysTapped: "Stays tapped on your next turn",
      losesAbilities: (abilityList: string) => `Loses ${abilityList}`,
    },
    /** Where a search puts the card, for `costs.goesTo`. */
    place: {
      hand: "to your hand",
      top: "to the top of your library",
      battlefield: "onto the battlefield",
      graveyard: "to your graveyard",
    },
    usual: {
      hand: "your hand",
      top: "the top of your library",
      battlefield: "the battlefield",
      graveyard: "your graveyard",
    },
    /** The keyword an evasive card grants, when both cards' text names it: `Keeps the trample`. */
    evasionWord: { trample: "trample", flying: "flying", menace: "menace" },
    /** Each job as a pick names it, after "Keeps the" or "Loses the". */
    job: {
      ramp: "ramp", draw: "card draw", removal: "removal", wipes: "board wipe",
      // E1 ruling b: ramp is named by its kind, since a stand-in keeps ramp only in a kind it shares.
      tapsForMana: "mana", fetchesLand: "land search", makesTreasure: "Treasure", burstMana: "burst of mana",
      counters: "+1/+1 counters", pump: "pump", haste: "haste", evasion: "evasion", etbDraw: "card draw",
      tokens: "tokens", treasure: "Treasure", protection: "protection", recursion: "recursion", blink: "blink",
      finisher: "finishing power", castFree: "free casts", mill: "mill", sacOutlet: "sacrifice outlet",
      deathTrigger: "death triggers", lifegain: "life gain", drain: "drain", spellslinger: "spell payoffs",
      landfall: "landfall", tribal: "creature type support",
      tutor: "card search", counterspell: "counterspell",
      costReduction: "cheaper spells", extraLandDrop: "extra land drops", multiplies: "extra mana",
      graveyardHate: "graveyard hate", discard: "discard", stax: "stax", clones: "cloning", theft: "theft",
      poison: "poison", goad: "goad", doublers: "doubling", fog: "fog",
    } satisfies Record<JobKey | "ramp", string>,
    /** The kind of answer a removal pick does not give, where the original did. */
    method: {
      destroy: "Doesn’t destroy it", exile: "Doesn’t exile it", bounce: "Doesn’t return it to hand",
      shrink: "Doesn’t shrink it", sacrifice: "Doesn’t make them sacrifice", bottom: "Doesn’t tuck it",
    },
    /** Close-out ruling 6: the abilities no pattern names are counted, never quoted. */
    otherAbilities: (abilityCount: number, afterNamed: boolean) =>
      afterNamed ? (abilityCount === 1 ? "one more" : `${abilityCount} more`) : abilityCount === 1 ? "an ability" : `${abilityCount} abilities`,
    take: "Take",
    takeAria: (add: string, cut: string) => `Take ${add} in place of ${cut}`,
    taken: "taken",
    takenNote: (cut: string) =>
      `${cut} has left the draft, so the other stand-ins are put away. Undo the swap to choose a different one.`,
    // R2: a panel under the pressed row. Mirrors deckTuningCopy.card.applyRefused.
    refused: {
      tag: "not taken",
      heading: "The deck changed before this swap could land",
      /** F11: the cause is stated only when the swap body reports it (the cut is no longer in the draft). */
      body: (deck: string, cut: string, add: string) =>
        `${deck} was edited after this list was read, in another tab or on another device. Nothing moved: ${cut} is still in, and ${add} isn’t.`,
      /** F11: every other refusal, which names no cause it cannot know. Owed to /copy-review. */
      bodyPlain: (cut: string, add: string) => `Nothing moved: ${cut} is still in, and ${add} isn’t.`,
      reread: "Read the list again",
      close: "Close",
    },
    /** F4: rendered as MutationError under the row that hosts the Undo swap. */
    undoRefused: "We couldn’t undo that swap. The deck is unchanged.",
    /** A take that threw rather than refused (F11): MutationError under the row. Owed to /copy-review. */
    takeFailed: "We couldn’t make that swap. The deck is unchanged.",
    foot: (s: StoreInfo, when: string) => `Cheapest printing of each, from ${s.name} · last checked ${when}`,
    loadingHeading: "Checking the binder",
    loadingSpells: (roles: string) => `finding cheaper ${roles}…`,
    failed: {
      tag: "didn’t load",
      heading: "The stand-ins didn’t come back",
      body: "We couldn’t read prices and your collection just now. It isn’t something you did. Try again in a moment.",
      kept: (cut: string) => `${cut} is still in the deck, and nothing was changed.`,
    },
    retry: "Try again",
    /** E1: the card's jobs reach only cards this deck does not play (a Wolf lord in a Dinosaur deck). */
    noJobHere: (name: string) =>
      `Everything ${name} does is limited to cards this deck doesn’t play, so there are no stand-ins for it.`,
    /** Neither its text nor, with the stand-ins' labels on, its card label names a job this deck can use:
     *  true of a card with no readable job, and of a labelled one whose jobs this deck cannot use. */
    noRole: (name: string) =>
      `${name} does no job we can name in this deck, so there are no stand-ins for it. We won’t guess at one.`,
    noRoleLand: (name: string) =>
      `${name}’s job is its own text, not a color it makes or a land it finds, so there are no stand-ins for it. We won’t guess at one.`,
    /** F5: a sold-out original with no free stand-in. */
    soldOutNone: (name: string) =>
      `${name} is sold out everywhere we check, and you have no free copy of anything that does its job.`,
  },

  /**
   * FITS YOUR DECKS (R2–R4, the addendum): the card modal's door and the stacked picker. Taken from
   * the handoff's copy file, which is the source where the canvas drifts (audit F13). The R1-only
   * keys (`heading`, `order`, `excludedOne`, `excludedMany`, `notLegal`, `noDecks`, `hardStop`,
   * `add`) are not carried: the door is hidden in those states, and H1 ruled no hard stop.
   */
  fits: {
    callout: "Find a deck for it",
    calloutAria: (card: string) => `Find a deck for ${card}`,
    pickerTitle: "Find a deck for it",
    backLabel: (card: string) => card,
    /** The plate's identity line, as the canvas draws it. */
    identity: (colorNames: string) => `${colorNames} · legal in Commander`,
    loadingHeading: "Checking your decks",
    loadingStatus: "reading each commander’s colors…",
    groupJoin: "could take it",
    groupHolds: "already holds it",
    copies: (owned: number, free: number) => (free > 0 ? `×${owned} · ${free} free` : `×${owned} · none free`),
    addUsesFree: "Add",
    addUsesFreeAria: (card: string, deck: string) => `Add ${card} to the ${deck} draft, using your free copy`,
    addToBuy: "Add to buy",
    addToBuyAria: (card: string, deck: string) => `Add ${card} to the ${deck} draft as a card to buy`,
    added: "in the draft",
    addedUsedLast: "It uses your free copy, so none are left.",
    addedFree: "It joins from your free copy.",
    addedToBuy: "It joins as a card to buy.",
    openDeck: "Open the deck →",
    addRefused: "We couldn’t add that. The deck is unchanged.",
    holds: (copyCount: number) => `holds ${copyCount}`,
    deckLinkAria: (deck: string) => `Open ${deck}`,
    /** The addendum's staple form: a universal staple quotes no one commander's figure. */
    cmdrStaple: "staple · any commander",
    // v2 D3 (ranking-rebuild addendum §1c): the row's one reason line, `{reason} · this deck {need}`.
    /** The group's order note (Hugh's Q7). Owed to /copy-review. */
    orderReasons: "combos first, then themes",
    /** Followed by the other piece's name, dotted: it opens that card. */
    reasonCombo: "Completes a combo with",
    reasonTheme: (cardCount: number, word: string) => `Joins ${cardCount} other ${word} ${cardCount === 1 ? "card" : "cards"}`,
    needLabel: "this deck",
    /** Each theme as the reason line names it: `Joins 9 other mill cards`. Owed to /copy-review. */
    themeWord: {
      counters: "+1/+1 counter", pump: "pump", haste: "haste", evasion: "evasion", etbDraw: "card-draw",
      draw: "card-draw", tokens: "token", treasure: "Treasure", protection: "protection", recursion: "recursion",
      blink: "blink", finisher: "finisher", castFree: "free-cast", mill: "mill", sacOutlet: "sacrifice",
      deathTrigger: "death-trigger", lifegain: "lifegain", drain: "drain", spellslinger: "spellslinger",
      landfall: "landfall", tribal: "tribal",
    },
    need: (role: string, count: number, target: number) => `${role} ${count} of ${target}`,
    /** "They’re listed above." is not carried: the holding decks are listed BELOW this sentence. */
    allHold: (card: string) => `Every deck that can play ${card} already holds it.`,
    noneByColors: (card: string, colorNames: string, colorCount: number) =>
      `None of your decks can play ${card}. It’s ${colorNames}, and none of your commanders has ${colorCount === 2 ? "both" : "all of them"}.`,
    noneByColorsOne: (card: string, color: string) =>
      `None of your decks can play ${card}. It’s ${color}, and none of your commanders is.`,
    stapleLabel: "staple",
    stapleNote: (card: string) =>
      `${card} is on the shared staples list: nearly every Commander deck runs it, whatever the commander. So no deck here shows how often its commander runs it. That figure would only say “staple”.`,
    stapleNoteNoRole: (card: string) =>
      `${card} is on the shared staples list: nearly every Commander deck runs it, whatever the commander. It has no role we count, so there’s no need figure either. What’s left is which decks can take it.`,
    /** F4: the stand-ins sheet's failed shape and tag, its two sentences about decks instead of prices. */
    failed: {
      heading: "Your decks didn’t come back",
      body: "We couldn’t read your decks just now. It isn’t something you did. Try again in a moment.",
    },
    /**
     * FIND A DECK, WITH A READ (handoff `design_handoff_the99_find_a_deck_read`, R2): the view inside
     * card details, its press, the read's rows and the fold over the free list. Transcribed from the
     * handoff's `find-a-deck-read · copy strings.ts`, through /copy-review. The model's sentence is not
     * copy (it is validated, locks 1 to 3); every figure here is the app's own count.
     */
    read: {
      backAria: (card: string) => `Back to ${card}`,
      press: "Which deck needs it most?",
      pressAria: (card: string) => `Which deck needs ${card} most? Uses 1 credit.`,
      pressAriaSpent: "Which deck needs it most? No credits left.",
      /** The press's segment, after the drawn ◆. */
      credit: "1 credit",
      offerLead: (deckCount: number, card: string) =>
        `A closer read of the ${deckCount} decks that can take ${card}: the few it really helps, how it helps each one in that deck’s own cards, and one cut, for the deck you choose.`,
      offerLeadOne: (deck: string, card: string) =>
        `A closer read of ${deck}, the one deck that can take ${card}: how it would help, in that deck’s own cards, and one cut.`,
      running: (deckCount: number, card: string) => (deckCount === 1 ? `Reading one deck for ${card}` : `Reading ${deckCount} decks for ${card}`),
      /** Followed by ` · {elapsed}`. */
      runningSub: "each deck’s plan and list, against the card’s text",
      runningKeep: "The list below stays as it is. You can leave this view; the run keeps going and waits here.",
      announceStarted: "Reading your decks.",
      /** Under the door in card details while a read for this card runs. */
      doorReading: "reading your decks…",
      resultHead: "Where it helps most",
      resultSubNow: (shown: number, deckCount: number) => `read just now · ${shown} of ${deckCount} decks`,
      resultSubNowOne: "read just now · the one deck",
      /** `when` is `Oct 11, 9:42 PM` in the reader's clock. */
      resultSubStored: (when: string, shown: number, deckCount: number) => `read ${when} · ${shown} of ${deckCount} decks`,
      /** Followed by ` · ` and the standing line. */
      resultFootSpent: "Used a credit",
      resultFootStored: "Free to reopen while your decks stay as they are.",
      onlyOne: (deck: string, card: string) => `${deck} is the only deck that can take ${card}`,
      swapIn: "Swap in",
      swapInToBuy: "Swap in to buy",
      swapped: "Swapped in",
      swapInAria: (card: string, deck: string, cut: string) => `Swap ${card} into ${deck}, cutting ${cut}`,
      swappedAria: (card: string, deck: string, cut: string) => `${card} is in ${deck} and ${cut} is out. Press to put ${cut} back.`,
      addOnly: "Add only",
      addOnlyToBuy: "Add only, to buy",
      added: "Added",
      addedToBuy: "Added, to buy",
      addOnlyAria: (card: string, deck: string) => `Add ${card} to ${deck} without cutting anything`,
      addedAria: (card: string, deck: string) => `${card} is in the ${deck} draft, with nothing cut. Press to take it out.`,
      addedNote: (deck: string) => `In the draft with nothing cut. Pick a card to cut from ${deck} when you’re ready.`,
      cutLabel: "cut",
      // ── The read's one included cut (addendum-one-cut) ──────────────────
      /** Under the head, while the cut is unused and the read lists more than one deck to choose from. It stands through an Add only, which can be taken back. */
      cutOffer: "Choose the deck where you think it would fit best.",
      findCut: "Find a cut",
      /** The press's segment, where a paid press says `1 credit`. */
      included: "included",
      findCutAria: (card: string, deck: string) => `Find a cut in ${deck} for ${card}. Included with this run.`,
      finding: "Finding…",
      /** Read out as it starts, over the shapes. */
      findingCut: (deck: string) => `Finding a card to cut from ${deck}`,
      /** What finding the cut is doing, one line at a time, over its bar. */
      cutSteps: {
        reading: (deck: string) => `Reading how ${deck} plays`,
        weighing: (deck: string) => `Comparing the weakest cards in ${deck}`,
        checking: () => "Checking the pick against its rules text",
      },
      findCutFailed: "We couldn’t find a cut just now. Your included cut is saved, so you can try again now or come back later.",
      announceCut: (cut: string, deck: string) => `${cut} is the cut to make in ${deck}.`,
      /** Under each card of the swap. */
      goesOut: "out",
      comesIn: "in",
      cutNoteSwapped: "out of the draft · press Swapped in to put it back",
      swapRefused: "We couldn’t make that swap. The deck is unchanged.",
      undoRefused: "We couldn’t undo that. The deck is unchanged.",
      announceReady: (deckCount: number) => (deckCount === 1 ? "The run found one deck." : `The run found ${deckCount} decks.`),
      announceSwapped: (card: string, cut: string) => `Swapped. ${card} is in the draft and ${cut} is out.`,
      announceUndone: (card: string, cut: string) => `Swap undone. ${cut} is back and ${card} is out.`,
      announceAdded: (card: string, deck: string) => `Added. ${card} is in the ${deck} draft.`,
      announceAddUndone: (card: string, deck: string) => `Taken out. ${card} is out of the ${deck} draft.`,
      thin: (kept: number) =>
        kept === 1 ? "Only one deck held up, so the credit came back." : `Only ${kept} decks held up, so the credit came back.`,
      /** Followed by ` · ` and the standing line (READINESS-audit F10: says they didn’t check out, not against what). */
      thinSub: "The other decks it named didn’t check out",
      noFitHead: "None of these decks is a real fit",
      noFitBody: (deckCount: number, card: string) =>
        `The run went through the ${deckCount} decks that can take ${card} and found none whose plan it really helps. The credit came back.`,
      noFitBodyOne: (deck: string, card: string) =>
        `The run went through ${deck}, the one deck that can take ${card}, and found it isn’t a real fit. The credit came back.`,
      noFitBodyStored: (deckCount: number, card: string) => `The run went through the ${deckCount} decks that can take ${card} and found none whose plan it really helps.`,
      noFitFootNow: "read just now · kept until your decks change",
      noFitFootStored: (when: string) => `read ${when} · kept until your decks change`,
      announceNoFit: "No real fit. The credit came back.",
      failedTag: "Didn’t finish",
      failedHead: "The run didn’t come back",
      failedBody: "The credit came back, and the list below is as it was. It isn’t something you did.",
      retry: "Try again",
      announceFailed: "The run didn’t come back. The credit came back.",
      // Refused before any credit: the prompt would pass the input ceiling, and the same decks would
      // refuse again, so no Try again is drawn (Proposed cuts' `tooBig` is the sibling).
      tooBigHead: "Too many decks for one run",
      tooBigBody: "This card fits more of your decks than a run can take at once. No credit is used.",
      announceTooBig: "Too many decks for one run. No credit is used.",
      // ── Stored, out of date (lock 6; handoff P10, P3g, P6c) ─────────────
      resultSubStale: (when: string) => `read ${when} · out of date`,
      staleOne: (deck: string, when: string) => `${deck} has changed since this read on ${when}, so the read may not hold any more.`,
      staleMany: (deckCount: number, when: string) => `${deckCount} of your decks have changed since this read on ${when}, so the read may not hold any more.`,
      staleSet: (when: string) => `Your decks that can take this card aren’t the same ones as at this read on ${when}, so the read may not hold any more.`,
      staleOverview: (deck: string, when: string) => `${deck} has a new overview since this read on ${when}. Run again to use it.`,
      noFitChanged: (deck: string, when: string) => `${deck} has changed since this read on ${when}, so it’s worth asking again.`,
      changedTag: "changed since",
      changedTagOverview: "new overview",
      readAgain: "Run again",
      /** Beside Run again, in place of creditsCopy.again (which names suggestions). */
      again: (standing: string) => `Replaces this run and uses a credit. ${standing}.`,
      /** `again` when the free allowance is spent and the press takes a paid credit (L3). */
      againPaid: (standing: string) => `Replaces this run and uses a paid credit. ${standing}.`,
      /** `againPaid` when the welcome lot funds the run (welcome credits D2). */
      againWelcome: (standing: string) => `Replaces this run and uses a welcome credit. ${standing}.`,
      /** `againPaid` when an earned credit funds the run (reward credits). */
      againEarned: (standing: string) => `Replaces this run and uses an earned credit. ${standing}.`,
      fold: "Every deck that could take it",
      foldAria: (deckCount: number, open: boolean) => `${open ? "Hide" : "Show"} every deck that could take it, ${deckCount}`,
    },
  },

  announce: {
    taken: (cut: string, add: string) => `Taken. ${add} is in the draft and ${cut} is out.`,
    undone: (cut: string, add: string) => `Swap undone. ${cut} is back and ${add} is out.`,
    limitSaved: (figure: string) => `Marking cards over ${figure}.`,
  },
} as const;
