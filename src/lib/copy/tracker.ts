// src/lib/copy/tracker.ts: the life tracker's strings (life tracker plan, PR 4: the play surface and its setup). Board
// references are to the handoff's F boards. Reused shipped strings are named, not copied.

import { personText, type PersonParts, type ThirdPartyName } from "../person-name";

type Name = string | ThirdPartyName;

export const trackerCopy = {
  setup: {
    title: "Set up the game",
    close: "Close",
    // Entry addendum: one line for every screen, since a game can start from desktop or an iPad.
    lead: "Lay the device flat and drag each player to the side they sit on.",
    // F02c: with I'll pick, the map also picks who goes first.
    pickLead: "Tap who goes first. Drag a face to move their seat.",
    mapAria: "Where everyone sits",
    seatAria: (name: Name, where: string): PersonParts => personText`${name}, ${where}. Drag to move`,
    pickAria: (name: Name): PersonParts => personText`${name}. Tap to go first`,
    firstAria: (name: Name): PersonParts => personText`${name} goes first. Tap someone else to change it`,
    // The keyboard's drag, read after each face's name.
    moveKeys: "Arrow keys move their seat.",
    moved: (name: Name, where: string): PersonParts => personText`${name}, now ${where}`,
    // Where a face sits: its side, then where along it when it shares the side ("left side, top").
    where: { left: "left side", right: "right side", top: "top end", bottom: "bottom end" },
    along: { top: "top", bottom: "bottom", left: "left", right: "right", middle: "middle" },
    table: "Table",
    tableAria: "How the table sits",
    life: "Starting life",
    lifeLess: "Less starting life",
    lifeMore: "More starting life",
    // Playtest addendum T2: turn tracking can be left off.
    turns: "Turns",
    turnsTrack: "Track",
    turnsOff: "Off",
    turnsOnLine: "End turn and a round count.",
    turnsOffLine: "Just life and counters.",
    first: "Who goes first",
    random: "Random",
    pick: "I’ll pick",
    pickHint: "Tap who goes first",
    goesFirst: "Goes first",
    start: "Start",
  },
  panel: {
    aria: (name: Name): PersonParts => personText`${name}’s panel`,
    ariaYou: "Your panel",
    lifeLabel: "Life",
    lose: (name: Name): PersonParts => personText`${name} loses 1 life`,
    gain: (name: Name): PersonParts => personText`${name} gains 1 life`,
    loseYou: "You lose 1 life",
    gainYou: "You gain 1 life",
    pending: (delta: number) => `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`,
    endTurn: "End turn",
    turnOf: (name: Name): PersonParts => personText`${name}’s turn`,
    yourTurn: "Your turn",
    undo: "Undo",
    out: "Out",
    // A null round is a game with turns off: the round is left out.
    outLife: (round: number | null) => `0 life${roundTail(round)}`,
    outPoison: (round: number | null) => `10 poison${roundTail(round)}`,
    outCommander: (commander: string, round: number | null) => `21 commander damage from ${commander}${roundTail(round)}`,
    /** A badge's visible text: "Poison 2", "Ghalta 6" (damage taken from that commander), "Tax +2". */
    badge: (what: string, counterValue: number) => `${what} ${counterValue}`,
    badgeTax: (taxAmount: number) => `Tax +${taxAmount}`,
    badgeAria: (text: string) => `${text}. Open it in the sheet`,
    /** The compact badge's visible figure: "8" (damage or a counter), "+4" (tax). The full words stay in its aria-label. */
    badgeFigure: (counterValue: number) => `${counterValue}`,
    badgeTaxFigure: (taxAmount: number) => `+${taxAmount}`,
    /** The last chip when the row cannot hold every badge: how many more there are; it opens the quick look. */
    badgeMore: (moreCount: number) => `+${moreCount}`,
    badgeMoreAria: (moreCount: number) => `${moreCount} more. Show every badge`,
    /** The peek: every badge with its words, opened from +N. */
    peekLabel: "Every badge",
    peekClose: "Close",
    peekTax: "Tax",
    /** After a damage or poison figure in the peek: "8/21", "3/10". */
    peekOf: (counterMax: number) => `/${counterMax}`,
    monarch: "Monarch",
    initiative: "Initiative",
    noDeck: "no deck",
    noDeckTablet: "no deck picked",
  },
  sheet: {
    aria: (name: Name): PersonParts => personText`${name}’s sheet`,
    ariaYou: "Your sheet",
    close: "Close",
    life: (lifeTotal: number) => `${lifeTotal} life`,
    tabs: { damage: "Commander damage", counters: "Counters", tax: "Tax", mana: "Mana", table: "Table" },
    tabsAria: "Sheet sections",
    fewer: (what: string) => `Fewer ${what}`,
    more: (what: string) => `More ${what}`,
    damageHint: "Damage a commander deals you in combat. It comes off your life too, and 21 from one commander puts you out. A partner deck gets one card per commander.",
    noOpponents: "No opponents at this table.",
    taxHint: "Tap + each time you cast your commander from the command zone. A partner deck shows one row per commander.",
    commanderFallback: "Commander",
    taxCast: "Times cast from the command zone",
    taxNext: "Next cast costs",
    taxAria: (commanderName: string) => `${commanderName} casts`,
    everyone: "+1 everyone",
    everyoneAria: (what: string) => `Give everyone still in 1 ${what}`,
    opponents: "+1 opponents",
    opponentsAria: (what: string) => `Give each opponent still in 1 ${what}`,
    manaHint: "Mana you have floating right now.",
    manaClear: "Clear all",
    historyTitle: "History",
    historyHint: "Every change this game, by round",
    historyHintNoRounds: "Every change this game",
    historyOpen: "Open",
    historyHide: "Hide",
    historyEmpty: "Nothing yet.",
    historyRound: (roundNumber: number) => `Round ${roundNumber}`,
    undoLast: "Undo last change",
    dayNight: "Day or night",
    day: "Day",
    night: "Night",
    noDayNight: "Neither",
    leaveTitle: "Leave the game",
    leaveHint: "Concede, or end it for everyone",
    concede: "Concede",
    endGame: "End game",
    endTitle: "How did it end?",
    endWon: (name: Name): PersonParts => personText`${name} won`,
    endWonYou: "You won",
    endDraw: "A draw",
    endBack: "Back",
  },
  counters: {
    poison: { name: "Poison", hint: "10 and you’re out" },
    energy: { name: "Energy", hint: "Paid for abilities" },
    experience: { name: "Experience", hint: "Never spent" },
    rad: { name: "Rad", hint: "Mills each turn" },
    tickets: { name: "Tickets", hint: "For Attractions" },
    speed: { name: "Speed", hint: "Max speed is 4" },
    storm: { name: "Storm", hint: "Spells this turn" },
    ring: { name: "The Ring", hint: (temptCount: number) => `Tempted ${temptCount} ${temptCount === 1 ? "time" : "times"}` },
    blessing: { name: "City’s blessing", hint: "Ten permanents, kept" },
    dungeon: { name: "Dungeon", hint: "Venture to start one" },
  },
  mana: { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colorless" },
  history: {
    you: "You",
    life: (who: Name, delta: number): PersonParts => personText`${who} ${delta > 0 ? "+" : "−"}${Math.abs(delta)} life`,
    counter: (who: Name, counter: string, delta: number): PersonParts => personText`${who} ${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${counter}`,
    damage: (who: Name, from: Name, delta: number): PersonParts => personText`${who} took ${delta > 0 ? "+" : "−"}${Math.abs(delta)} commander damage from ${from}`,
    tax: (who: Name, commanderName: string, delta: number): PersonParts => personText`${who} ${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${commanderName} cast`,
    mana: (who: Name, color: string, delta: number): PersonParts => personText`${who} ${delta > 0 ? "+" : "−"}${Math.abs(delta)} ${color} mana`,
    monarch: (who: Name | null): PersonParts => (who === null ? personText`Monarch cleared` : personText`${who} became the monarch`),
    initiative: (who: Name | null): PersonParts => (who === null ? personText`Initiative cleared` : personText`${who} took the initiative`),
    day: (value: "day" | "night" | null) => (value === null ? "Day and night cleared" : `It became ${value}`),
    endTurn: "Turn passed",
    turns: (on: boolean) => (on ? "Turn tracking on" : "Turn tracking off"),
    end: "Game ended by hand",
  },
  // What's what (addendum, 2026-11-22): the guide that labels every control at once. Each label is [name, tablet line,
  // phone line]. The badge line says "open", not "change": the monarch and initiative badges are not buttons.
  whatsWhat: {
    menuRow: "What’s what",
    menuLine: "What each button and badge does.",
    title: "What’s what",
    intro: "Every panel works like yours. Tap anywhere to go back to the game.",
    close: "Close the guide",
    round: ["Round", "Goes up when play gets back to whoever went first.", "Counts rounds, not turns."],
    monarch: ["Monarch", "Tap it, then tap who takes the crown.", "Tap, then tap who’s crowned."],
    initiative: ["Initiative", "Tap it, then tap who takes it.", "Tap, then tap who takes it."],
    dayNight: ["Day and night", "Off until a card starts it. Tap for day, tap again to flip.", "Tap for day, again to flip."],
    dice: ["Dice", "Roll a d6 or a d20, or flip a coin.", "A d6, a d20, or a coin."],
    undo: ["Undo", "Takes back the last change, one at a time.", "Takes back the last change."],
    menu: ["Menu", "Turn tracking and this\u00a0guide.", "Turn tracking and this\u00a0guide."],
    /** The Menu's row once Rules (the stack guide) is in it. */
    menuRules: ["Menu", "Rules, turn tracking, and this\u00a0guide.", "Rules, turn tracking, and this\u00a0guide."],
    endTurn: ["End turn", "Only on the player whose turn it is. Their edge is lit.", "Passes play on."],
    sheet: ["Your sheet", "Damage, counters, tax, mana, history.", "Damage, counters, and more."],
    badges: ["What’s on you", "Damage and counters you carry. Tap one to open it.", "Damage and counters you carry. Tap one to open it."],
    life: ["Life", "Tap − or + for 1. Hold for 10 at a time. It settles after 2 seconds.", "Tap − or + for 1. Hold for 10."],
  },
  strip: {
    stepAria: (counter: string) => `Change ${counter}`,
    round: (roundNumber: number) => `Round ${roundNumber}`,
    roundAria: (roundNumber: number, who: Name): PersonParts => personText`Round ${roundNumber}, ${who}’s turn`,
    roundAriaYou: (roundNumber: number) => `Round ${roundNumber}, your turn`,
    undo: "Undo",
    undoAria: "Undo the last change",
    monarchAria: (who: Name | null): PersonParts => (who === null ? personText`Monarch: nobody. Tap to pass it` : personText`Monarch: ${who}. Tap to pass it`),
    initiativeAria: (who: Name | null): PersonParts => (who === null ? personText`Initiative: nobody. Tap to pass it` : personText`Initiative: ${who}. Tap to pass it`),
    dayNightOff: "Day and night: not started. Tap to make it day",
    dayNightIs: (value: "day" | "night") => `It is ${value}. Tap to flip it`,
    dice: "Roll dice or flip a coin",
    menu: "Menu",
    back: "Back to the table",
    menuClose: "Close the menu",
    turnsRow: "Track turns",
    turnsLine: "End turn and rounds.",
    backLine: (device: "phone" | "tablet") => `Your game is saved on this ${device}.`,
  },
  pick: {
    monarchNow: "Monarch now",
    initiativeNow: "Has the initiative",
    takeCrown: "Take the crown",
    crown: (who: Name): PersonParts => personText`Crown ${who}`,
    takeInitiative: "Take the initiative",
    giveInitiative: (who: Name): PersonParts => personText`Give ${who} the initiative`,
  },
  dice: {
    d6: "d6",
    d20: "d20",
    coin: "Coin",
    d6Aria: "Roll a six-sided die",
    d20Aria: "Roll a twenty-sided die",
    coinAria: "Flip a coin",
    heads: "Heads",
    tails: "Tails",
    /** "an" before the numbers said with a leading vowel sound: 8, 11, 18. */
    rolled: (rollResult: number) => `Rolled ${rollResult === 8 || rollResult === 11 || rollResult === 18 ? "an" : "a"} ${rollResult}`,
    rollAgain: (result: string) => `${result}. Tap to roll again`,
    flipAgain: (result: string) => `${result}. Tap to flip again`,
    close: "Close",
  },
  // Random's d20 for who goes first: one die per seat, each number shown on its own panel.
  firstRoll: {
    goesFirst: "Goes first",
    tie: "Tied. Rolling again",
    /** The veil's button: the game is already started on the winner, so this only clears the dice. */
    play: "Play",
    first: (name: Name): PersonParts => personText`${name} goes first`,
    youFirst: "You go first",
  },
  over: {
    title: "Game over",
    notSaved: "The result didn’t save, so Log this game starts blank.",
    back: "Back to the table",
    // S4: the table closed while the game ran. The note sits above Log this game, and Back goes to Friends.
    closedByYou: (closeTime: string, until: string) => `You closed the table at ${closeTime}. This game still logs from it until ${until}.`,
    closedBy: (closer: Name, at: string, until: string): PersonParts => personText`${closer} closed the table at ${at}. This game still logs from it until ${until}.`,
    closedByUnknown: (closeTime: string, until: string) => `The table was closed at ${closeTime}. This game still logs from it until ${until}.`,
    // The table's logging ended while the result was open: the line takes Log this game's place.
    // U4: the table's logging ended while the result was open. The note takes Undo's slot, and Log and Start a new game go.
    stopped: (closeTime: string) => `This table stopped logging at ${closeTime}, so this ending stays. Log it from your deck’s Games tab.`,
    backFriends: "Back to Friends",
  },
  // The result (F11, S5). "Thursday night · 4 rounds · 1 h 14 min": the pod's name is drawn before it.
  result: {
    meta: (rounds: number | null, length: string | null) => `${rounds === null ? "" : ` · ${rounds === 1 ? "1 round" : `${rounds} rounds`}`}${length ? ` · ${length}` : ""}`,
    close: "Close the result",
    wins: (name: Name): PersonParts => personText`${name} wins`,
    youWin: "You win",
    winSub: (deck: Name, life: number): PersonParts => personText`${deck} · ${life} life left`,
    winSubNoDeck: (life: number) => `${life} life left`,
    draw: "A draw",
    // "Colin and you went out together · round 6"; a draw from End game: "Colin and you drew · round 6"
    drawOut: (who: PersonParts, round: number | null): PersonParts => personText`${who} went out together${roundTail(round)}`,
    drawHand: (who: PersonParts, round: number | null): PersonParts => personText`${who} drew${roundTail(round)}`,
    outKicker: "Out, last first",
    outYou: "You",
    outLife: (round: number | null) => `${roundHead(round)}life`,
    outPoison: (round: number | null) => `${roundHead(round)}10 poison`,
    outCommander: (round: number | null, commander: string) => `${roundHead(round)}21 commander damage from ${commander}`,
    outStillIn: (round: number | null) => `${roundHead(round)}still in at the end`,
    log: "Log this game",
    logWin: (name: Name): PersonParts => personText`Everyone seated finds ${name}’s win filled in when they log.`,
    logWinYou: "Everyone seated finds your win filled in when they log.",
    // "Logs as a draw for Colin and you, and a loss for Max and Peter."
    logDraw: (drew: PersonParts, lost: PersonParts | null): PersonParts =>
      lost ? personText`Logs as a draw for ${drew}, and a loss for ${lost}.` : personText`Logs as a draw for ${drew}.`,
    newGame: "Start a new game",
    // The toast as the next game's setup opens: the ended game was kept, not discarded (game start, 4.6).
    newGameKept: "Your last game is in Game to log on Home.",
    // The table could not be read for its decks (no connection), so setup opened on the seats this device holds.
    newGameOffline: "Decks didn’t load, so everyone keeps their last one.",
  },
  // Undo a mistaken ending (addendum U1 to U5): the row under the winner, its line naming the change that ended the game,
  // the toast once the game is back on, and the note that takes the row's place once someone seated has logged it.
  undo: {
    label: "Undo the last change",
    aria: (line: PersonParts): PersonParts => personText`Undo the last change: ${line}`,
    // "You −3 life, to 0 · round 4"; "you" in a list ("Colin and you −4 life"). Life can go below 0, as the out rows show it.
    life: (who: Name, amount: number, newTotal: number) => personText`${who} −${amount} life, to ${newTotal}`,
    commander: (who: Name, damage: number, commander: string, newTotal: number) => personText`${who} +${damage} commander damage from ${commander}, to ${newTotal}`,
    poison: (who: Name, amount: number, newTotal: number) => personText`${who} +${amount} poison, to ${newTotal}`,
    // Several out in one change: "Colin and you −4 life"; amounts that differ: "Colin −4 and you −3 life".
    lifeTogether: (who: PersonParts, amount: number) => personText`${who} −${amount} life`,
    lifeEach: (each: PersonParts) => personText`${each} life`,
    lifeAmount: (who: Name, amount: number) => personText`${who} −${amount}`,
    conceded: (who: Name) => personText`${who} conceded`,
    byHandWon: (who: Name) => personText`Ended by hand: ${who} won`,
    byHandDraw: "Ended by hand: a draw",
    round: (line: PersonParts, round: number | null): PersonParts => (round === null ? line : [...line, ` · round ${round}`]),
    backOn: "Game back on",
    undid: (line: PersonParts): PersonParts => personText`Undid ${line}`,
    failed: "Undo didn’t go through. The game is still over.",
    loggedYou: (loggedTime: string) => `You logged this game at ${loggedTime}, so this ending stays.`,
    loggedBy: (who: Name, at: string): PersonParts => personText`${who} logged this game at ${at}, so this ending stays.`,
    loggedUnknown: (loggedTime: string) => `This game was logged at ${loggedTime}, so this ending stays.`,
  },
  // The table page's tracker (addendum S1 to S6), above the read and at the head of the foot.
  table: {
    start: "Start the game",
    // S1: Start stays put, unavailable, with the reason under it.
    tooManyLead: (seated: number) => `The tracker fits up to 6 players, and ${seated} are seated.`,
    tooManyFix: " Clear a seat in Seats to start it.",
    // S2: a seat still picking its deck.
    waiting: (name: Name): PersonParts => personText`${name} hasn’t picked a deck yet. Start now and ${name} plays on a plain panel, or wait and their art comes with them.`,
    waitingYou: "You haven’t picked a deck yet. Start now and you play on a plain panel, or pick one first and your art comes with you.",
    waitingMany: (names: PersonParts): PersonParts => personText`${names} haven’t picked decks yet. Start now and they play on plain panels, or wait and their art comes with them.`,
    // F01: under Start when nothing else needs saying.
    startSub: "Tracks life and counters on this phone. Lay it in the middle of the table.",
    startSubDevice: "Tracks life and counters on this device. Lay it in the middle of the table.",
    // S6: Start returns under the last game.
    again: "Same seats, layout, and starting life as last time; change any of it at setup.",
    // S3 and S4: the game this device holds.
    inProgress: "Game in progress",
    inProgressAria: "A game in progress",
    // With turns off a game has no round and no turn, so neither is named (null).
    meta: (round: number | null, length: string) => (round === null ? length : `Round ${round} · ${length}`),
    out: "Out",
    you: "You",
    youInList: "you",
    savedPhone: (turn: Name): PersonParts => personText`Saved on this phone, right where you left it: ${turn}’s turn.`,
    savedPhoneYou: "Saved on this phone, right where you left it: your turn.",
    savedPhoneNoTurn: "Saved on this phone, right where you left it.",
    savedDevice: (turn: Name): PersonParts => personText`Saved on this device, right where you left it: ${turn}’s turn.`,
    savedDeviceYou: "Saved on this device, right where you left it: your turn.",
    savedDeviceNoTurn: "Saved on this device, right where you left it.",
    resume: "Back to the game",
    discard: "Discard this game",
    discarded: "Game discarded.", // shared toast, with the shipped "Undo"
    undo: "Undo",
    // S6: the last game, from this device.
    last: "Last game",
    lastAria: "The last game",
    lastMeta: (rounds: number | null, length: string | null) => [rounds === null ? null : rounds === 1 ? "1 round" : `${rounds} rounds`, length].filter(Boolean).join(" · "),
    won: (name: Name): PersonParts => personText`${name} won`,
    wonYou: "You won",
    draw: "A draw",
    notLogged: "You haven’t logged it yet: Log this game fills it in.",
  },
  // Life tracker entry (addendum-entry, C1 and C6): a game started from /play, with no Rule 0 table. Reuses Rule 0's
  // `setup.next`, `setup.inviteTitle`, `setup.decksTitle`, `setup.pick` and `setup.back`, and `result.meta`.
  entry: {
    // C2, the Home card: Start is the short word below xl, where the card's title already says what starts.
    homeKicker: "Life tracker",
    homeTitle: "Play a game",
    start: "Start a game",
    startShort: "Start",
    resume: "Resume",
    whoSub: "Pick your friends, or add anyone else by name. The tracker seats 2 to 6.",
    guestPromptSub: "Seat them by name.",
    // Game start handoff, row 1 and board W1 (verbatim): the pod chips above the tiles.
    podLabel: "Play as a pod",
    podNote: (pod: Name): PersonParts => personText`Seats the pod and plays at ${pod}’s Rule 0 table, so the pod picks decks there.`,
    podNext: "Next: the table",
    guestField: "Their name",
    guestSeat: "Seat them",
    guestTag: "guest",
    guestTileSub: "added by name",
    decksSub: "Pick your deck and the game logs to it.",
    friendRowSub: "or play without one",
    needsDeck: "Pick your deck to play with friends.",
    noDeck: "No deck",
    guestDeckSub: "guests have no deck",
    set: "Next: the table",
    playersRow: "Players",
    playersChange: "Change",
    logSub: "Opens your deck’s Games tab with this game filled in.",
    backHome: "Back to Home",
    // The installed app's long-press and right-click shortcut (manifest `shortcuts`; Android and desktop, iPhone ignores it).
    shortcut: "Life tracker",
    // "4 players · 6 rounds · 48 min": the tracker seats 2 to 6, so the count is always plural.
    resultMeta: (players: number, rounds: number | null, length: string | null) => `${players} players${resultMeta(rounds, length)}`,
  },
};

function resultMeta(rounds: number | null, length: string | null) {
  return trackerCopy.result.meta(rounds, length);
}

/** " · round 4", or nothing for a game with turns off (a null round). */
function roundTail(round: number | null) {
  return round === null ? "" : ` · round ${round}`;
}

/** "Round 4 · ", or nothing for a game with turns off. */
function roundHead(round: number | null) {
  return round === null ? "" : `Round ${round} · `;
}
