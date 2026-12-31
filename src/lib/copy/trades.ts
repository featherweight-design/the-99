// Friend trades copy (plan `2026-11-27-friend-trades.md`; handoff `design_handoff_the99_friend_trades`, STATES.md). Every
// string STATES.md names, from Design's proposal (`scratch-gen/proposal.diff`), through `/copy-review` (PR 4). Keys the
// proposal carried that STATES.md no longer draws (the R2 and R4 heads the R4c call-out replaced) are left out; the PR
// that draws a board adds its words. Totals are a figure each side, never a comparison: no string here says fair, even,
// short, over, better or worse.
import { joinNames, personText, type PersonParts, type ThirdPartyName } from "../person-name/brand";
import type { TradeEvent } from "../feed/kinds";
import { cartPanel } from "./all-decks-cart";

/**
 * A list of card names for a line: `A`, `A and B`, and past two `A, B, and N more` (N the rest). Plain card names, never a
 * person's.
 */
export function cardList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]}, and ${names.length - 2} more`;
}

// Push text names the friend as a plain string (`toPushItem` reveals it, the one server-side reveal), so a plain name
// yields a string; a branded one (Home's feed) yields parts.
function eventTitle(event: TradeEvent, friend: string): string;
function eventTitle(event: TradeEvent, friend: ThirdPartyName): PersonParts;
function eventTitle(event: TradeEvent, friend: string | ThirdPartyName): string | PersonParts;
function eventTitle(event: TradeEvent, friend: string | ThirdPartyName): string | PersonParts {
  const s = typeof friend === "string";
  switch (event) {
    case "offer":
      return s ? `${friend} offers a trade` : personText`${friend} offers a trade`;
    case "counter":
      return s ? `${friend} countered your trade` : personText`${friend} countered your trade`;
    case "accept":
      return s ? `${friend} accepted your trade` : personText`${friend} accepted your trade`;
    case "decline":
      return s ? `${friend} declined your trade` : personText`${friend} declined your trade`;
  }
}

type Name = ThirdPartyName;

/** A wanted card's reason, said after its aria (the chip is aria-hidden). Empty when nothing wants it. */
const said = (line: string, why?: string) => (why ? `${line.replace(/\.$/, "")}. ${why}` : line);
const days = (n: number) => (n === 1 ? "1 day left" : `${n} days left`);

export const tradeCopy = {
  /** The box's side labels (mono, uppercase by CSS) and the counts under the figure. */
  side: { them: (f: Name) => personText`From ${f}`, you: "From you", aria: "Whose cards" },
  cards: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  total: "Total",
  noneYet: "Nothing yet",
  pickTheirs: (f: Name) => personText`Add from ${f}’s spares below.`,
  pickYours: "Add from your spares below.",
  /** The friend's side of the picker, when a card the reader wants is shown (the key sits under it). */
  youWantListed: (f: Name, n: number) => personText`${f} has ${n === 1 ? "1 card" : `${n} cards`} you want, listed first.`,
  /** Why a spare is wanted, appended to its aria. */
  wantedWhy: { wishlist: "On your wishlist.", deck: "A deck needs it." },
  /** A counter's figure, under the new one: the side's total in the offer it replaces. */
  was: (figure: string) => `was ${figure}`,
  /** Under a card in a counter: new to this side, or taken out of it. */
  added: "Added",
  removed: "Taken out",
  /** One side with more cards than the row holds whole (addendum many-cards C2, C4): the tile, its spoken name, the list. */
  moreTile: (n: number) => `+${n}`,
  moreLabel: "more",
  showAll: { them: (n: number, f: Name) => personText`Show all ${n} cards from ${f}`, you: (n: number) => `Show all ${n} cards from you` },
  listHead: { them: (n: number, f: Name) => personText`From ${f} · all ${n}`, you: (n: number) => `From you · all ${n}` },
  showFewer: "Show fewer",
  takeOutAria: (card: string) => `Take ${card} out of the trade`,
  /** Under a card that stopped being spare (Needs a look). */
  gone: "No longer available",
  /** Under the card the reader already said yes to (Make it a trade). */
  agreed: "Your yes",
  daysLeft: days,
  /** The sheet's band, by state (STATES.md, the sheet table). */
  band: {
    draft: (f: Name) => personText`Propose a trade to ${f}`,
    askBack: (f: Name) => personText`Make it a trade with ${f}`,
    theirs: (f: Name) => personText`${f}’s offer`,
    yours: "Your offer",
    counterDraft: "Your counter",
    theirCounter: (f: Name) => personText`${f}’s counter`,
    accepted: "Accepted",
    traded: "Traded",
    look: "Needs a look",
  },
  /** The band's end on a counter: the trade's days are the whole trade's (D6), never reset by a counter. */
  replaces: (f: Name, day: string) => personText`Replaces ${f}’s offer of ${day}`,
  replacesYours: (day: string) => `Replaces your offer of ${day}`,
  /** The foot's presses. */
  send: "Send offer",
  /** What any of the three send presses reads while it sends. */
  sending: "Sending…",
  /** What Withdraw, Rescind trade and Mark traded read while they wait. */
  withdrawing: "Withdrawing…",
  rescinding: "Rescinding…",
  marking: "Marking…",
  /** A press that didn't land, under the box it was pressed in. */
  failed: {
    send: "We couldn’t send your offer. Try again.",
    yes: "We couldn’t send your answer. Try again.",
    no: "We couldn’t send your answer. Try again.",
    withdraw: "We couldn’t withdraw your offer. Try again.",
    rescind: "We couldn’t rescind this trade. Try again.",
    mark: "We couldn’t mark this traded. Try again.",
  },
  sendCounter: "Send counter",
  sendAskBack: "Send",
  counter: "Counter",
  withdraw: "Withdraw",
  rescind: "Rescind trade",
  keepTheirs: "Keep their offer",
  markTraded: "Mark traded",
  clear: "Clear",
  newTrade: "Propose a new trade",
  /** Yes and No's accessible names on a trade: they answer the whole offer, not one card. */
  yesAria: (f: Name) => personText`Yes, accept ${f}’s offer`,
  noAria: (f: Name) => personText`No, decline ${f}’s offer`,
  counterAria: (f: Name) => personText`Counter ${f}’s offer`,
  /** The foot's lines. */
  answerBy: (f: Name, n: number) => personText`${f} has ${n === 1 ? "1 day" : `${n} days`} to answer.`,
  askBackFoot: (f: Name, card: string) => personText`${f} has 14 days to answer. Your yes on ${card} stands either way.`,
  /** Make it a trade: why the yes card is on your side. */
  askBackWhy: (f: Name, card: string) => personText`You already said yes to giving ${f} ${card}. Pick what you’d like back.`,
  counterFoot: (f: Name) => personText`Your counter replaces ${f}’s offer. The days left stay as they are.`,
  /** Send waits on a card each side; the line says why, in place of a dead press (Hugh 2026-11-17). */
  needsBoth: (f: Name) => personText`Pick a card from ${f} and one of yours to send.`,
  waiting: (f: Name) => personText`Waiting on ${f}.`,
  acceptedFoot: "Hand them over when you meet, then mark it traded.",
  themMarked: (f: Name) => personText`${f} marked it traded. Mark it once you have yours.`,
  /** Accepted foot after the reader's mark (one-sided confirm D4): whether their collection has been updated yet. */
  youMarked: (f: Name, updated: boolean) => (updated ? personText`You marked it traded. Your collection is updated. Waiting on ${f}.` : personText`You marked it traded. Your collection hasn’t changed yet.`),
  /** Traded foot (addendum-trade-confirm C10): the day, and whether the reader's collection has been updated yet. */
  tradedFoot: (day: string, updated: boolean) => (updated ? `Traded ${day}. Your collection is updated.` : `Traded ${day}. Your collection hasn’t changed yet.`),
  lookLine: (card: string, f: Name) => personText`${f} no longer has a spare ${card}. Counter without it, or answer No.`,
  lookLineYours: (card: string) => `You no longer have a spare ${card}. Counter without it, or withdraw.`,
  /** The picker. */
  pick: {
    loading: "Loading spares to trade",
    aria: "Spares to trade",
    theirs: (f: Name) => personText`${f}’s spares`,
    yours: "Your spares",
    /** A picked card the search hides stays in the box above; the line under the result count says so. */
    hidden: (names: readonly string[]) => (names.length === 1 ? `Not shown here: ${names[0]}, in the trade above.` : `Not shown here: ${names.length} cards in the trade above.`),
    /** The Wanted filter's one row on your own spares: the friend's wishlist is never split by their decks. */
    onTheirList: "On their wishlist",
    /** `Wanted ▾`: a count on the trigger; the chips under it name what is on. */
    wanted: {
      ...cartPanel("Wanted"),
      triggerOne: undefined,
      triggerCount: (groupCount: number) => (groupCount === 0 ? "Wanted" : `Wanted ${groupCount}`),
    },
    searchAria: { them: (f: Name) => personText`Search ${f}’s spares by name or type`, you: "Search your spares by name or type" },
  },
  wantsListed: (f: Name, n: number) => personText`${n === 1 ? "One is" : `${n} are`} on ${f}’s wishlist, listed first.`,
  key: { wants: "wants it", offered: "already offered", promised: "promised" },
  /** A picker tile's toggle: one press in, the same press out (aria-pressed). */
  addPress: "Add",
  inPress: "In the trade",
  addAria: (card: string, price?: string, why?: string) => said(price ? `Add ${card}, ${price} to the trade` : `Add ${card} to the trade`, why),
  /** Part promised (addendum-promised C3): `free` of `of` copies a Yes has not promised. */
  addFreeAria: (card: string, free: number, of: number, price?: string, why?: string) =>
    said(price ? `Add ${card}, ${price} to the trade. ${free} of ${of} free.` : `Add ${card} to the trade. ${free} of ${of} free.`, why),
  /** After "+ Add" on a part-promised card: the copies still free. */
  free: (n: number) => `· ${n} free`,
  /** C1: every copy a Yes promised; the flat label in Add's place, both sides. */
  promised: "Promised",
  promisedAria: {
    yours: (card: string, fs: readonly Name[]) => personText`${card} is promised to ${joinNames(fs, " and ")}, so it can't be added.`,
    /** The other side never says who. */
    theirs: (card: string, why?: string) => said(`${card} is promised, so it can't be added.`, why),
  },
  /** C5: the friend's Yes to the reader themself (the label reads `socialCopy.friendPage.spares.chipYours`). */
  agreedAria: (card: string, f: Name, why?: string) => personText`${card}: ${f} already said yes to you.${why ? ` ${why}` : ""}`,
  /** Addendum-agreed C5: appended to Add's name while the friend's yes to the reader holds part of the copies. */
  agreedPartAria: (f: Name, n: number) => personText`${f} already said yes to your ask for ${n === 1 ? "one" : String(n)}.`,
  /** Addendum-agreed C6: appended to Add's name while the reader's ask to this friend waits. */
  askedAria: (f: Name, n: number) => personText`You already asked ${f} for ${n === 1 ? "one" : String(n)}.`,
  /** C2: the promise chip on your side, one name or `offeredCount`. */
  promisedChipAria: (fs: readonly Name[]) => personText`Promised to ${joinNames(fs, " and ")}. Show details`,
  promisedPop: { title: "Promised to", line: (day: string) => `Your yes · ${day}`, open: "Open ›" },
  inAria: (card: string, price?: string, why?: string) =>
    said(price ? `${card}, ${price} is in the trade. Select to take it out` : `${card} is in the trade. Select to take it out`, why),
  onTheirWishlist: (f: Name) => personText`${f} wants it`,
  /** Q9: a spare may sit in two live offers; the picker says so before you send. */
  alsoOffered: (fs: readonly Name[]) => personText`Offered to ${joinNames(fs, " and ")}`,
  offeredCount: (n: number) => `${n} friends`,
  offeredPop: { title: "Also in your offers to", line: (d: number) => `Waiting · ${d === 1 ? "1 day" : `${d} days`} left`, open: "Open ›" },
  /** The friend's Spares tab: the Trades box, held by the cap (Q10, one unanswered offer per friend). */
  liveTitle: (f: Name) => personText`Trades with ${f}`,
  openCount: (n: number) => (n === 1 ? "1 trade open" : `${n} trades open`),
  proposeAnother: "Propose another trade",
  capLine: "Resolve your open trade before proposing another.",
  capShort: "Offer waiting",
  /** A friend page's Spares tab, read after its count while a trade with that friend waits on the reader (the accent diamond). */
  tabWaits: "a trade waits on you",
  /** The spares sheet's page-friend row: the reader's spares on that friend's wishlist. `cards` is a `cardList`. */
  wantsShort: (cards: string) => `Wants your ${cards}`,
  /** The Spares tab's call-out and filter (R4c). */
  callout: {
    eyebrow: "Wanted",
    youWantTitle: (f: Name, n: number) => personText`${f} has ${n === 1 ? "1 card" : `${n} cards`} you want`,
    youWantBody: (cards: string) => `${cards}. Ask from its tile, or trade for it.`,
    theyWantTitle: (f: Name, n: number) => personText`${f} wants ${n} of your spares`,
    theyWantBody: (cards: string) => `${cards}. Offer them in a trade.`,
    noneTitle: "Trade spares for spares",
    noneBody: "Pick from both sides, then send it.",
    filterAria: "Show spares",
    filterAll: "All",
    filterWant: "You want",
    keyWish: "on your wishlist",
    keyDeck: "a deck needs it",
    /** Addendum-agreed C10: key entries, each only while a tile on screen draws that chip. */
    keyAsked: "you asked",
    keyAccepted: "accepted",
  },
  chipWishlist: "Wishlist",
  chipDeck: "A deck",
  /** In a deck's wanted box: how many other decks need the card too. */
  chipOtherDecks: (n: number) => (n === 1 ? "+1 deck" : `+${n} decks`),
  /** The spares sheet over a deck or All shopping: Trade beside Ask, and the trade made in the sheet. */
  sheet: {
    /** Read to a screen reader only, while the sheet draws the trade's shapes. */
    loading: "Loading the trade",
    press: "Trade",
    how: "Ask and they give it to you. Trade to offer one of your spares for it.",
    pressAria: (f: Name, card: string) => personText`Propose a trade with ${f} for ${card}`,
    open: "Trade open",
    openAria: (f: Name) => personText`Open your trade with ${f}`,
    title: (f: Name) => personText`Trade with ${f}`,
    close: "Close",
    back: "Friends’ spares",
    /** The way back to `You have this` on a friend's Wishlist tab. */
    backHave: "You have this",
    backHaveAria: "Back to You have this",
    backAria: "Back to your friends’ spares",
    sentTitle: (f: Name) => personText`Offer sent to ${f}`,
    sentBody: (f: Name) => personText`${f} has 14 days to answer. It’s on ${f}’s Spares tab and in Friends › Trades.`,
    done: "Done",
    openTrade: "Open the trade ›",
  },
  /** The friend head's way back after Open the trade from a deck or All shopping (FromDeck D4): the place it came from. */
  from: {
    shopping: "All shopping",
    back: "‹ Back",
    /** What a screen reader hears before the place the head's `‹ Back` returns to. */
    backAria: "Back to",
    /** The way back to another friend's Spares tab, whose spares sheet the trade opened from (spare sheet decks R1). */
    backTo: (friend: Name) => personText`${friend}’s spares`,
    /** The way back to the same friend's Wishlist tab, whose Trade press opened the trade (wishlist trade). */
    backToWishlist: (friend: Name) => personText`${friend}’s wishlist`,
  },
  /** Make it a trade, on the holder's Yes receipt. */
  askBack: "Make it a trade",
  askBackAria: (f: Name) => personText`Ask ${f} for a spare in return`,
  /** The Requests box's tab. */
  listTab: "Trades",
  /** One trade as a Trades row: kicker (uppercase by CSS), title, line, press (STATES.md, the rows table). */
  row: {
    kind: {
      offer: "Trade offer",
      offered: "Offered",
      countered: "Countered",
      accepted: "Accepted",
      themMarked: (f: Name) => personText`Traded by ${f}`,
      youMarked: "Traded by you",
      traded: "Traded",
      declined: "Declined",
      withdrawn: "Withdrawn",
      rescinded: "Rescinded",
      expired: "No answer",
      look: "Needs a look",
    },
    offer: (f: Name, theirs: string, yours: string) => personText`${f} offers ${theirs} for your ${yours}`,
    offered: (f: Name, theirs: string, yours: string) => personText`You offered ${yours} to ${f} for ${theirs}`,
    countered: (f: Name) => personText`${f} countered your trade`,
    counteredLine: (theirs: string, yours: string, n: number) => `Now ${theirs} for your ${yours} · ${days(n)}`,
    accepted: (f: Name) => personText`${f} accepted your trade`,
    acceptedYou: (f: Name) => personText`You accepted ${f}’s trade`,
    acceptedLine: "Hand them over, then mark it traded.",
    themMarked: (f: Name) => personText`${f} marked the trade done`,
    themMarkedLine: "Mark it too once yours are in hand.",
    youMarked: (f: Name) => personText`You marked the trade with ${f} done`,
    youMarkedLine: (f: Name) => personText`Your collection is updated. Waiting on ${f} to mark it too.`,
    traded: (f: Name) => personText`You and ${f} traded`,
    tradedLine: (theirs: string, yours: string, day: string) => `${theirs} for ${yours} · ${day}. Your collection is updated.`,
    updateLine: "Update your collection to match.",
    /** A Traded row three days on (C9): one line. */
    folded: (f: Name) => personText`Traded with ${f}`,
    updateFolded: "Update collection ›",
    pair: (theirs: string, yours: string) => `${theirs} for ${yours}`,
    declined: (f: Name) => personText`${f} declined your trade`,
    declinedYou: (f: Name) => personText`You declined ${f}’s trade`,
    withdrawn: (f: Name) => personText`${f} withdrew the trade`,
    withdrawnYou: (f: Name) => personText`You withdrew your trade with ${f}`,
    rescinded: (f: Name) => personText`${f} rescinded the trade`,
    rescindedYou: (f: Name) => personText`You rescinded the trade with ${f}`,
    nothingElse: "Nothing else changes.",
    expired: (f: Name) => personText`${f} didn’t answer your trade`,
    expiredYou: (f: Name) => personText`You didn’t answer ${f}’s trade`,
    expiredLine: (n: number) => `Offered ${n} days ago.`,
    look: (card: string) => `${card} is no longer available`,
    lookLine: (f: Name, n: number) => personText`${f}’s trade can’t go ahead as it is · ${days(n)}`,
    waitingLine: (f: Name, n: number) => personText`Waiting on ${f} · ${days(n)}`,
    open: "Open ›",
    answer: "Answer ›",
    seeCounter: "See the counter ›",
    takeLook: "Take a look ›",
    clearAria: "Clear this trade",
    /** The list's cap: five rows, then one line for the rest, naming the ones that wait on you. */
    moreWaiting: (waiting: number, rest: number) => (rest > waiting ? `${waiting} more waiting on you · ${rest} in all` : `${waiting} more waiting on you`),
    more: (n: number) => (n === 1 ? "1 more trade" : `${n} more trades`),
  },
  /** The confirm sheet and its receipt (addendum-trade-confirm C2 to C6). */
  confirm: {
    eyebrow: (f: Name, day: string) => personText`Trade with ${f} · ${day}`,
    title: "Update your collection",
    loading: "Loading the cards to update",
    close: "Close",
    addHead: "Add to your collection",
    removeHead: "Remove from your collection",
    count: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
    /** The tile's mono line: the set code and collector number, "RIX · #130". The finish is the foil glint, or nothing. */
    printingShort: (setCode: string, number: string) => (number === "" ? setCode.toUpperCase() : `${setCode.toUpperCase()} · #${number}`),
    /** A name-only holding's tile line. */
    noSet: "No set listed",
    /**
     * The tile's spoken name: "Ghalta, Primal Hunger, Rivals of Ixalan #130, nonfoil, add one copy". `place` is the set
     * and number when the holding has them ("Rivals of Ixalan #130", the set alone with no number, empty with no set).
     */
    tileAria: (name: string, place: string, finish: string, action: string) => [name, place, finish.toLowerCase(), action.toLowerCase()].filter((x) => x !== "").join(", "),
    /** The pinned foot's line, above Not now and Confirm. */
    foot: "Only your collection changes.",
    finish: { nonfoil: "Nonfoil", foil: "Foil", etched: "Etched" },
    plus: "+1",
    minus: "−1",
    plusAria: "Add one copy",
    minusAria: "Remove one copy",
    confirm: "Confirm",
    busy: "Updating…",
    retry: "Try again",
    notNow: "Not now",
    failedTitle: "We couldn’t update your collection.",
    failedBody: "Nothing changed. Try again.",
    /** The receipt toast. A part drops at zero. */
    saved: (added: number, removed: number) =>
      added > 0 && removed > 0 ? `Saved. ${added} added, ${removed} removed.`
        : added > 0 ? `Saved. ${added} added.`
        : removed > 0 ? `Saved. ${removed} removed.`
        : "Saved. Nothing to change.",
    which: (f: Name) => personText`Trade with ${f}`,
    skipped: (names: readonly string[]) => (names.length === 1 ? `${names[0]} skipped: it’s not in your collection.` : `${names.length} cards skipped: they’re not in your collection.`),
    /** A removal that fell back to another copy of the card, since the one the friend saw is gone. */
    fellBack: (n: number) => (n === 1 ? "1 removed copy was another printing." : `${n} removed copies were other printings.`),
    undo: "Undo",
    undoing: "Undoing…",
    undone: "Undone. Your collection is as it was.",
    undoFailed: "We couldn’t undo that.",
    undoFailedBody: "Check History before you try again.",
    history: "History",
    /** The press on a row and on the Traded foot. */
    update: "Update collection",
  },
  /** Picking which printing is on the trade, and correcting it before the collection is updated. */
  printing: {
    title: "Which printing?",
    /** The choices' spoken name: the title leaves the card out, since a long name would not fit. */
    titleAria: (card: string) => `Which printing of ${card}?`,
    add: "Add to the trade",
    use: "Use this one",
    cancel: "Cancel",
    finish: "Finish",
    inDeck: (deck: string) => `In ${deck}`,
    changeAria: (card: string, printing: string, finish: string) => `${card}, ${printing}, ${finish.toLowerCase()}. Change the printing`,
    /** Under a card in the picker with more than one printing to choose from, until one is on the trade. */
    printings: (n: number) => `${n} printings`,
    /** Needs a look, when the owner still has the card to spare in another printing. With none left, `lookLine` says so. */
    lookLine: (card: string, f: Name) => personText`${f} no longer has this printing of ${card}. Counter to choose another printing.`,
    lookLineYours: (card: string) => `You no longer have this printing of ${card}. Counter to choose another printing, or withdraw.`,
  },
  /** Empty states. */
  empty: {
    yoursTitle: "You have no spares to offer",
    yoursBody: "A spare is a copy none of your decks use, past your threshold in Settings › Spares.",
    /** The reader has spares or not, but this friend can't see them, so none can go on an offer. */
    unsharedTitle: (f: Name) => personText`${f} can’t see your spares`,
    unsharedBody: "Share them to add one to this trade.",
    unsharedAction: "Share my spares", unsharedBusy: "Sharing…",
    yoursAction: (f: Name) => personText`Ask ${f} for a spare instead`,
    theirsTitle: (f: Name) => personText`${f} has no spares right now`,
    theirsBody: (f: Name) => personText`Their spares show here once ${f}’s decks leave copies free.`,
    listTitle: "No trades yet",
    listBody: "Trades can be initiated from a friend’s “Spares” tab.",
  },
  feed: {
    /** Settings' News row. */
    settings: { name: "Trades", line: "A friend offers, counters, accepts, or declines a trade with you." },
    kicker: "Trade",
    /** The offer line's and Settings' mid-sentence forms. */
    tease: "a friend offers you a trade",
    quietName: "trades",
    /** The title per event; the friend is a name on Home (parts) and a plain string in a push. */
    title: eventTitle,
    offer: (friend: string | ThirdPartyName) => eventTitle("offer", friend),
    counter: (friend: string | ThirdPartyName) => eventTitle("counter", friend),
    accept: (friend: string | ThirdPartyName) => eventTitle("accept", friend),
    decline: (friend: string | ThirdPartyName) => eventTitle("decline", friend),
    /** The line under an offer: what the friend gives, for what the reader gives. Both are `cardList`s. */
    offerLine: (theirs: string, yours: string) => `${theirs} for your ${yours}.`,
    counterLine: (theirs: string, yours: string) => `Now ${theirs} for your ${yours}.`,
    acceptLine: "Hand them over, then mark it traded.",
    declineLine: "Nothing else changes.",
    press: "See the trade",
    pressCounter: "See the counter",
  },
};
