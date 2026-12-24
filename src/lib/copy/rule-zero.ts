// src/lib/copy/rule-zero.ts: the Rule 0 table check's strings (plan `2026-10-16-rule-zero.md`, PR 3).
// Set by /copy-review on 2026-10-17 from the handoff's `design/design_handoff_the99_rule_zero/rule-zero · copy
// strings.ts`, readiness gap 14 included: eight edits (the three "his" strings go pronoun-free, `swap.sub` names no
// gesture, `setup.tooFew`, `setup.friendDecksFoot` and `read.nothingBody` tightened, `expired.body` drops "Tables last
// the night", which contradicted the 24 hours then; on 2026-10-31 a table began closing the next morning and
// `expired.body` says "at 6 am, at least 4 hours after": a table set 00:00 to 02:00 closes that same morning). The honesty line was checked against the shipped detection strings
// and kept. Reused shipped strings are named, not copied: BRACKET_NAMES, `bracketPhrase` and the findings labels
// (deckAnalysisCopy), the provenance opener ("How we make these decisions"), the pod card's tags (socialCopy.pods),
// the game log's "You" (gameSeatsCopy). Board references are to the handoff's boards (E, U, T, S, L phone; F, V, D,
// W, H desktop).

import { isThirdPartyName, personText, upperFirst, type PersonParts, type ThirdPartyName } from "../person-name";

/** A name or a sentence that may name someone: the reader's own words stay strings, another reader's are parts. */
export type Said = string | ThirdPartyName | PersonParts;

const seated = (n: number) => `${n} seated`;

export const ruleZeroCopy = {
  // Entry (E1 to E3)
  entry: {
    row: "Rule 0 check",
    rowSub: "Seat tonight’s players, compare their decks",
    open: "Tonight’s table",
    openSub: (seatCount: number, closes: string) => `${seated(seatCount)} · open until ${closes}`, // "4 seated · open until 9:40 pm tomorrow"
    homeKicker: "Tonight’s table",
    homeBody: (setter: Said, deck: Said, seatCount: number, closes: string) =>
      personText`${setter} seated you with ${deck}. ${seated(seatCount)}, open until ${closes}.`,
    homeBodyOwn: (deck: Said, seatCount: number, closes: string) => personText`You’re seated with ${deck}. ${seated(seatCount)}, open until ${closes}.`,
    // Not drawn: your seat waits for a deck. `setter` is null when their profile is gone, so the sentence names nobody.
    homeBodyWaiting: (setter: Said | null, seatCount: number, closes: string) =>
      setter === null
        ? personText`You’re seated. Pick your deck at the table. ${seated(seatCount)}, open until ${closes}.`
        : personText`${setter} seated you. Pick your deck at the table. ${seated(seatCount)}, open until ${closes}.`,
    homeBodyWaitingOwn: (seatCount: number, closes: string) => `You set the table. Pick your deck there. ${seated(seatCount)}, open until ${closes}.`,
    homeOpen: "Open the table",
  },

  // Setup (U1 to U4)
  setup: {
    whoTitle: "Who’s playing?",
    /** Read to a screen reader only, while the sheet draws the players' shapes. */
    loading: "Loading the players",
    loadFailed: "The players didn’t load.",
    retry: "Try again",
    whoSub: (pod: Said) => personText`${pod} · pick tonight’s players. A game seats 2 to 8.`,
    noDecks: "no decks yet",
    picksOwn: "picks their own", // tile sub for a member who isn't your friend
    decks: (deckCount: number) => (deckCount === 1 ? "1 deck" : `${deckCount} decks`), // tile sub for you and a friend with decks ("5 decks")
    count: seated,
    next: "Next: decks",
    tooFew: "Seat one more player.",
    tooMany: "A game seats up to 8.",
    inviteTitle: "Playing with someone not on The 99?",
    inviteBody: (owner: Said) => personText`Invite them. Once they join and ${owner} adds them to the pod, they can take a seat.`,
    inviteBodyOwner: "Invite them. Once they join, add them to the pod and they can take a seat.",
    decksTitle: "Tonight’s decks",
    decksSub: "You start each seat; everyone can change their own on their phone.",
    pick: "Pick a deck",
    leaveIt: (name: Said) => personText`or leave it to ${name}`,
    leaveItRow: (name: Said) => personText`Leave it to ${name}`,
    leaveItSub: "their seat waits until they pick",
    notFriendRow: (name: Said) => personText`${name} picks their own`,
    notFriendSub: "not your friend, so their decks aren’t listed",
    friendDecksTitle: (name: Said) => personText`${name}’s deck`,
    yourDecksTitle: "Your deck", // the same screen for your own seat
    // Not drawn: your own seat with no deck (you have none, or Seats reopens a seat you cleared). Its pick is made on
    // the table, from your own seat.
    yourSeatWaits: "Pick yours on the table",
    friendDecksList: (name: Said) => personText`${name}’s decks`, // the list's name
    backToSeats: "Back to the seats", // the ‹ on a player's decks
    whoGroup: "Who is playing", // the tiles' group name
    close: "Close",
    friendDecksFoot: "Name and commander only. Brackets appear once the table is set.",
    back: "Players", // "‹ Players"
    set: "Set the table",
    // Not drawn by the boards: a Set the table or Seats the server refused (the table closed, a member left), in the
    // warning slot, role alert. The sheet stays open with the seats kept.
    failed: "We couldn’t set the table. Try again.",
    // Not drawn: the pod already has an open table you were not seated at (one per pod, G7).
    occupied: "This pod already has a table tonight.",
  },

  // The page and the read (T1 to T10)
  page: {
    title: "Rule 0 check",
    // The meta line after the pod's name (drawn in bold), then `open until`: its own line on the phone, after a ` · `
    // on desktop. "Thursday night · set by Colin · 4 seated · open until 9:40 pm tomorrow"
    metaSetBy: (setter: Said | null, seatCount: number) => personText` · set by ${setter ?? "you"} · ${seated(seatCount)}`,
    /** A pod-less (friends) table has no pod name to lead the line: "Set by Colin · 4 seated". */
    metaSetByNoPod: (setter: Said | null, seatCount: number) => personText`Set by ${setter ?? "you"} · ${seated(seatCount)}`,
    metaOpen: (closes: string) => `open until ${closes}`,
    closesTomorrow: (time: string) => `${time} tomorrow`, // "9:40 pm tomorrow"; today's close is the time alone
    closesOn: (time: string, day: string) => `${time} ${day}`, // "12:30 am Mon": two calendar days on, across a clock change
    seats: "Seats", // setter only
    /** A table set from Home: its back row goes to Home, not Friends (D10 addendum, G3). */
    backHome: "‹ Home",
    readKicker: "The read",
    updated: (when: string) => `updated ${when}`, // "updated just now", "updated 9:42 pm"
    log: "Log this game",
  },
  read: {
    balanced: (bracket: string) => `Balanced: every deck reads ${bracket}.`,
    // When the read seats do not all read the same: no single bracket is claimed for them.
    balancedMixed: "Balanced: every deck sits within a bracket of the rest.",
    balancedBody: "No deck sits a bracket or more from the rest. It’s a read of each list, so still say what you brought.",
    high: (whose: Said, deck: Said) => personText`${whose} ${deck} reads above the table.`, // "Colin’s Zimone Combo", "Your Zimone Combo"
    low: (whose: Said, deck: Said) => personText`${whose} ${deck} reads below the table.`,
    sitsAt: (middle: Said, deck: Said, reads: Said) => personText`The table sits at ${middle}; ${deck} reads ${reads}.`,
    oneBody: (middle: Said, deck: Said, reads: Said) => personText`The table sits at ${middle}; ${deck} reads ${reads}. Worth a word before you shuffle.`,
    // T3: a low seat's sentence ends on why low is worth raising, where a high one's ends on the shuffle.
    lowBody: (middle: Said, deck: Said, reads: Said) => personText`The table sits at ${middle}; ${deck} reads ${reads}. Low is worth the same word as high.`,
    // T7: a flagged seat whose declaration drifted says so in place of the closing line.
    driftNote: (whose: Said, declared: string) => personText`${whose} declared ${declared} is from before its last reading, so it settles nothing.`,
    // S1, S6: the viewer's own flagged seat with decks nearer the middle closes on them instead (after `sitsAt`).
    closer: (deckCount: number) => (deckCount === 1 ? "You have a deck that sits closer." : "You have decks that sit closer."),
    // S2: after the viewer's own swap this visit, in place of the read's sentence.
    youSwapped: (deck: Said) => personText`You swapped to ${deck}. The others see it on their next look.`,
    two: "Two decks sit off the table, one each way.",
    many: (deckCount: number) => `${deckCount} decks sit off the table.`,
    // T4, T6: the middle, then each flagged seat. T5: each seat after `splitBody`. Parts join with `readsList`.
    middleIs: (middle: Said) => personText`The middle is ${middle}.`,
    seatReads: (whose: Said, deck: Said, reads: Said) => personText`${whose} ${deck} reads ${reads}`,
    seatReadsRange: (whose: Said, deck: Said, range: Said, sourceText: string) => personText`${whose} ${deck} reads ${range}, measured from ${sourceText}`,
    seatDeclared: (name: Said, answer: Said) => personText`${name} declared ${answer}`, // "Colin declared Optimized", "You declared Optimized"
    // T8, T9: who the read compares while seats are left out. `names` comes from `seatNames`.
    comparing: (names: Said, both: boolean, reads: Said) => personText`Comparing ${names}: ${both ? "both" : "all"} read ${reads}.`,
    comparingMixed: (names: Said) => personText`Comparing ${names}: they sit within a bracket of each other.`,
    // `names` opens the sentence, so its first letter is capitalized (`upperFirst`), a name's included.
    readingMixed: (names: Said, name: Said) =>
      personText`${upperFirst(names)} sit within a bracket of each other. ${name}’s joins in a second.`,
    readingBody: (names: Said, both: boolean, reads: Said, name: Said) =>
      personText`${upperFirst(names)} ${both ? "both" : "all"} read ${reads}. ${name}’s joins in a second.`,
    band: "TABLE", // the rail's dashed middle
    railLabel: "Each seat placed on the five brackets",
    keyLabel: "What the counts on each seat are",
    split: "A split: these two decks are a bracket or more apart.",
    splitBody: "With two seats there’s no rest of the table, so both are marked.",
    leftOut: (seatCount: number) => (seatCount === 1 ? "One seat isn’t in the read yet." : `${seatCount} seats aren’t in the read yet.`),
    reading: (name: Said) => personText`Reading ${name}’s deck…`,
    nothing: "Nothing to compare yet.",
    nothingBody: "A read needs two seats with decks we’ve read.",
    since: "Since you looked",
    swappedTo: (name: Said, deck: Said) => personText`${name} swapped to ${deck}.`,
    honest:
      "Each bracket is read from the list. Game Changers are exact; combos, tutors, extra turns and land denial can be " +
      "missed. A flag is a reason to talk, not a ruling.",
    // the opener is deckAnalysisCopy.provenance.toggle + " →"
  },

  // A seat
  seat: {
    you: "YOU",
    /** A guest's sub line at the setter's table: they are on this device only (D10 addendum, G4). */
    guestSub: "not on The 99, so not in the read",
    /** A non-friend at a pod-less table whose name yields no initials (readiness F1's "a player"). */
    stranger: "A player",
    above: "Above the table",
    below: "Below the table",
    split: "Split",
    whyLead: "What puts it here:",
    whyCombo: (comboCardA: string, comboCardB: string, tutors: number) =>
      `it can find a two-card combo, ${comboCardA} + ${comboCardB}, with ${tutors === 1 ? "1 tutor" : `${tutors} tutors`} to reach it. Clash allows no two-card combos.`,
    whyLimit: (have: number, label: string, below: string, limit: number) => `${have} ${label}, where ${below} allows ${limit}.`,
    // Retired Dec 14, 2026 (extra turns are counted as cards at every limited bracket); kept for stored copy keys.
    loopNouns: ["combo that loops turns", "combos that loop turns"] as const,
    whyLow: (bracket: string) => `nothing we counted passes ${bracket}’s limits, and the rest of the table reads higher. Counts can miss cards, so ask what it’s built to do.`,
    // T6: a low range nobody answered. `name` is null for the viewer's own seat.
    whyLowRange: (lo: string, hi: string, name: Said | null) =>
      name === null
        ? personText`the rules leave ${lo} against ${hi} to the player, and you haven’t said. Even at ${hi} it sits below the table.`
        : personText`the rules leave ${lo} against ${hi} to the player, and ${name} hasn’t said. Even at ${hi} it sits below the table.`,
    undeclared: (sourceText: string) => `not declared · measured from ${sourceText}`,
    declared: (answer: string, range: string) => `declared ${answer} · reads ${range}`,
    drifted: (declared: string, sourceText: string) => `declared ${declared}, outside this reading · measured from ${sourceText}`,
    stale: "from before its last change",
    short: (cardCount: number) => `${cardCount} of 100 cards.`,
    shortBody: "A deck is read once it’s complete, so this seat is left out of the read for now.",
    over: (cardCount: number) => `${cardCount} cards, over 100.`,
    // Neutral on whether a reading exists: an over-100 deck may never have been read (the board's had one).
    overBody: "Any reading from before that change isn’t used. Back at 100, it joins the read.",
    readingNow: "Reading this deck.",
    readingNowBody: "It’s at 100 and hasn’t been read before; this takes a second or two.",
    waiting: (name: Said) => personText`${name} picks their own deck on their phone. Until then this seat is left out of the read.`,
    commanders: (commander: string, partner: string) => `${commander} + ${partner}`, // a partner pair, as whyCombo pairs cards
    picking: "Picking their deck", // T10: the deck line of a seat that waits
    pickingOwn: "Picking your deck",
    pickingSub: "their seat joins the read when they do", // T10: the commander line of a seat that waits
    pickingSubOwn: "your seat joins the read when you do",
    needsAnalysis: "Needs a fresh analysis.",
    needsAnalysisBody: (name: Said | null): string | PersonParts =>
      name === null
        ? "Analyze it again from its deck page. Until then your seat is left out of the read."
        : personText`${name} can analyze it again from the deck page. Until then this seat is left out of the read.`,
    label: (name: Said | null): string | PersonParts => (name === null ? "Your seat" : personText`${name}’s seat`),
    changeDeck: "Change deck",
    changedNow: "changed just now",
    changedAgo: (ago: string) => `changed ${ago}`, // "changed 1 min ago"
  },

  // The suggestion and Change deck (S1 to S6)
  swap: {
    title: "Closer to the table",
    sub: (middle: string) => `Your decks that read nearer ${middle}. A swap changes it for everyone at the table.`,
    swapIn: "Swap in",
    toast: (deck: string) => `Swapped to ${deck}.`, // shared toast, with the shipped "Undo"
    // Not drawn: a swap or an Undo the server refused (the table closed, the seat lapsed). The shared toast, role alert.
    failed: "We couldn’t change your deck. Try again.",
    undo: "Undo", // the shipped word every Undo uses
    sheetTitle: "Your deck tonight",
    sheetSub: "Nearest the table first. Everyone sees the change on their next look.",
    seatedTag: "seated",
    notRead: (cardCount: number) => `${cardCount} of 100 · not read yet`,
    // Not drawn: a deck of 100 we have not read yet (S3 draws only a short one).
    notReadYet: "not read yet",
    loadFailed: "We couldn’t load your decks. Try again.", // Change deck’s list did not arrive
    // Change deck's modal while the list is on its way (Picker board, loading frame, verbatim). Copy-reviewed: kept as drawn.
    finding: "Finding your decks",
    retry: "Try again", // Change deck's modal, after a list that did not arrive
    decksList: "Your decks", // the list's name
    close: "Close",
  },

  // Logging and expiry (L1 to L4)
  log: {
    // The from line bolds `<pod>’s table`: the form fills `from`'s slot with a mark and splits on it (the
    // `homeBody` pattern), so the bold lands on `fromPod` whatever the pod is called.
    from: (podTable: string) => `From ${podTable}. Seats filled; change anything.`,
    fromPod: (pod: Said) => personText`${pod}’s table`,
    fromTable: "from the table", // tag on a seat who isn't your friend
    seatedTwice: "A friend is in two seats. Clear one and save again.", // the save, when a hand pick repeats a table seat
  },
  expired: {
    title: "This table has closed",
    // A pod-less (friends) table (`pod` null) is "the table" in each of these sentences.
    body: (pod: Said | null, setter: Said) => pod === null
      ? personText`The table closed at 6 am, at least 4 hours after ${setter} set it. Games logged from it stay on each deck’s Games tab.`
      : personText`${pod}’s table closed at 6 am, at least 4 hours after ${setter} set it. Games logged from it stay on each deck’s Games tab.`,
    back: "Back to Friends",
    // Copy-reviewed (Close UI). A table its host closed (Table board C3 to C5), in place of `body`; kept as drawn.
    bodyClosedByYou: (pod: Said | null, time: string) => pod === null
      ? personText`You closed the table at ${time}. Games logged from it stay on each deck’s Games tab.`
      : personText`You closed ${pod}’s table at ${time}. Games logged from it stay on each deck’s Games tab.`,
    // Copy-reviewed (Close UI).
    bodyClosedBy: (closer: Said, pod: Said | null, time: string) => pod === null
      ? personText`${closer} closed the table at ${time}. Games logged from it stay on each deck’s Games tab.`
      : personText`${closer} closed ${pod}’s table at ${time}. Games logged from it stay on each deck’s Games tab.`,
    // Copy-reviewed (Close UI), the board's sentence without the closer.
    bodyClosedByUnknown: (pod: Said | null, time: string) => pod === null
      ? personText`The table was closed at ${time}. Games logged from it stay on each deck’s Games tab.`
      : personText`${pod}’s table was closed at ${time}. Games logged from it stay on each deck’s Games tab.`,
    // Log reminder C1 and L1 (copy-reviewed with the design): the closed page's Your game card, one per game the viewer played.
    yourGame: "Your game",
    /** The note under an unlogged game; the deck is drawn bold between the halves. */
    unlogged: (until: string) => ({ before: "You haven’t logged it yet. Seats and result are filled in for ", after: ` until ${until}.` }),
    /** The note under a logged game; `deck` is the viewer's own deck, `Sai Thopters’` or `Mothman’s`. */
    /** C2: the table is past its keep window, so nothing is filled in; the date is the table's 6 am. */
    pastKept: (day: string, deck: string) => `Logging from this table ended ${day} at 6 am, so nothing is filled in now. Your game with ${deck} can still be logged by hand.`,
    logByHand: "Log it by hand",
    logged: (day: string, time: string, deck: string) => `You logged this game on ${day} at ${time}. It’s on ${/s$/i.test(deck.trim()) ? `${deck}’` : `${deck}’s`} Games tab.`,
  },
  // Log reminder 2b (boards H1 to H3): Home's Game to log card. Copy-reviewed with the design.
  homeLog: {
    kicker: "Game to log",
    kickerMany: (gameCount: number) => `Games to log · ${gameCount}`,
    /** The one-game sentence; the deck is drawn bold between the halves. */
    body: (until: string) => ({ before: "Seats and result are filled in for ", after: ` until ${until}.` }),
    /** The pod, the day and the start time, under the kicker (one game) or under the result (a row): `Commander Club · Dec 2 · 9:31 pm`. */
    meta: (pod: Said | null, day: string, time: string) => (pod === null ? personText`${day} · ${time}` : personText`${pod} · ${day} · ${time}`),
    /** A tracker game's result line: its place, with the winner's name never kept (guest names stay on the device). */
    placedYou: (place: string) => `You placed ${place}`,
    /** A tracker game's who-played line: only the count is kept. */
    players: (seatCount: number) => `${seatCount} players`,
    /** A table game's who-played line: the other seats' names. */
    withNames: (names: PersonParts): PersonParts => personText`With ${names}`,
    /** The toast after hiding a tracker game (it has no table to stay on). */
    hiddenTracked: "Game hidden.",
    /** A tracker game's deck line when it has no deck. */
    noDeck: "No deck",
    /** The collapsed card's second line: the newest game's result, day and start time. */
    newest: (result: Said, day: string, time: string) => personText`Newest: ${result} · ${day}, ${time}`,
    /** The collapsed card's button name, for a screen reader: it opens the list. */
    expand: (gameCount: number) => `Show ${gameCount} games to log`,
    collapse: (gameCount: number) => `Hide ${gameCount} games to log`,
    /** A row's third line: the viewer's deck and where they placed. */
    placed: (deck: string, place: string) => `${deck}, ${place}`,
    log: "Log",
    lastDay: "Last day",
    // A pod-less (friends) table's game is "this game".
    rowLabel: (pod: Said | null) => (pod === null ? personText`Log this game` : personText`Log ${pod}’s game`),
    dismiss: (pod: Said | null) => (pod === null ? personText`Dismiss this game` : personText`Dismiss ${pod}’s game`),
    more: (gameCount: number) => `Show ${gameCount} more`,
    hidden: (until: string) => `Reminder hidden. Log this game stays on the table until ${until}.`,
    undo: "Undo",
    hideFailed: "We couldn’t hide that reminder. Try again.",
  },
  // Close the table (Table board C1 to C5, T1, D1, D2). The setter's text button at the table's foot and its confirm.
  close: {
    // Copy-reviewed (Close UI).
    action: "Close the table",
    /** The confirm's label while the close is in flight (Rule 0 defaults, C6/C7). */
    closing: "Closing\u2026",
    // Copy-reviewed (Close UI).
    title: (pod: Said | null) => (pod === null ? personText`Close the table?` : personText`Close ${pod}’s table?`),
    // Copy-reviewed (Close UI).
    body: "Everyone seated loses the table now, and it can’t be opened again. Games already logged stay on each deck’s Games tab.",
    // Copy-reviewed (Close UI).
    keep: "Keep it open",
    // Copy-reviewed (Close UI). The shared toast after a close the server refused or that did not arrive; kept as drawn.
    failed: "We couldn’t close the table. Try again.",
    retry: "Try again", // the shipped word the toast's action carries
    dismiss: "Close", // the ✕'s name, as Change deck's
  },
  // The in-app seat notice (Rule 0 revisions board "Notice", item 6): the shared toast, no clock. The ✕ is named `close.dismiss`.
  notice: {
    // Copy-reviewed (seat notice).
    // The sentence is "<host> seated you at <pod>’s table.": the board draws the two names semibold, so they are drawn between these runs.
    toast: { between: " seated you at ", end: "’s table." },
    /** A pod-less (friends) table: "<host> seated you." (life tracker entry F5, the push's `splitTitle`). */
    toastNoPod: " seated you.",
    // Copy-reviewed (seat notice).
    open: "Open",
  },
} as const;

/**
 * The `whose` the read's headlines take (`read.high`, `read.low`): `Colin’s`, or `Your` for the viewer's own seat,
 * as the reviewed file's own comment on `read.high` gives them. An engineering helper over that parameter, not a
 * new string: the headline opens on it, so the viewer's form is capitalized.
 */
export const whose = (name: Said | null): PersonParts => (name === null ? ["Your"] : personText`${name}’s`);

const flat = (x: Said): PersonParts => (typeof x === "string" || isThirdPartyName(x) ? [x] : x);

/** Copy pieces joined by `sep`, each staying parts, so a name inside one is still a name. */
export const joinSaid = (pieces: readonly Said[], sep = " "): PersonParts =>
  pieces.flatMap((p, i) => (i === 0 ? flat(p) : [sep, ...flat(p)]));

/** Parts of a read sentence (`seatReads`, `seatDeclared`, ...) as one sentence: `A, B.` */
export const readsList = (parts: readonly PersonParts[]): PersonParts =>
  // A part with its own comma (`reads Exhibition or Core, measured from Core`) takes semicolons between parts (T6).
  // Only the copy's own words are looked at, never a name.
  [...joinSaid(parts, parts.some((p) => p.some((x) => typeof x === "string" && x.includes(","))) ? "; " : ", "), "."];

/**
 * T8's count of the seats left out for their size: `Peter’s deck has 87 of 100 cards; Max’s has 101.` Null is the
 * viewer. The first names the deck; the rest take the possessive alone.
 */
export function leftOutCards(seats: readonly { name: Said | null; cards: number }[]): PersonParts {
  const parts = seats.map(({ name, cards }, i): PersonParts => {
    const who: PersonParts = name === null ? [i === 0 ? "Your deck" : "yours"] : i === 0 ? personText`${name}’s deck` : personText`${name}’s`;
    const n = cards < 100 ? `${cards} of 100 cards` : i === 0 ? `${cards} cards` : `${cards}`;
    return personText`${who} has ${n}`;
  });
  return parts.length === 0 ? [] : [...joinSaid(parts, "; "), "."];
}

/**
 * The seats a read compares, as T8 and T9 name them: `your seat and Colin’s`, `your seat, Colin’s and Max’s`. Null
 * is the viewer. The first names the seat; the rest take the possessive alone.
 */
export function seatNames(names: readonly (Said | null)[]): PersonParts {
  const words = names.map((n, i): PersonParts => (i === 0 ? (n === null ? ["your seat"] : personText`${n}’s seat`) : n === null ? ["yours"] : personText`${n}’s`));
  return words.length < 2 ? joinSaid(words, "") : personText`${joinSaid(words.slice(0, -1), ", ")} and ${words[words.length - 1]}`;
}
