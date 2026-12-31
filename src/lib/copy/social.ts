// Social R1 (friends and pods): copy. Taken from the handoff's `social-r1 · copy strings.ts` (R2), after
// /copy-review. PR B brought the menu row, the title and the signed-out card; PR C1 the head (the name line and
// its field), the modals' Close and the commander picker. The friends list, the open links and the Add a friend
// dialog arrive with PR C2, the request card with PR D (`landing`) and the pods with PR E (`pods`).

import { joinNames, listNames, personText, type PersonParts, type ThirdPartyName } from "../person-name/brand";
import { cardList } from "./trades";

/** A count with thousands separators, kept out of the copy editor's `{hN}` slots by living outside the string. */
const n = (x: number) => x.toLocaleString("en-US");

/**
 * The asker's two answer titles. Home's feed and the push text name the friend as a plain string for now (family D), so
 * a plain name still yields a string; a branded one yields parts.
 */
function answerCanSpare(friend: string, card: string): string;
function answerCanSpare(friend: ThirdPartyName, card: string): PersonParts;
function answerCanSpare(friend: string | ThirdPartyName, card: string): string | PersonParts;
function answerCanSpare(friend: string | ThirdPartyName, card: string): string | PersonParts {
  return typeof friend === "string" ? `${friend} can spare ${card}` : personText`${friend} can spare ${card}`;
}
function answerKeeping(friend: string, card: string): string;
function answerKeeping(friend: ThirdPartyName, card: string): PersonParts;
function answerKeeping(friend: string | ThirdPartyName, card: string): string | PersonParts;
function answerKeeping(friend: string | ThirdPartyName, card: string): string | PersonParts {
  return typeof friend === "string" ? `${friend} is keeping ${card}` : personText`${friend} is keeping ${card}`;
}

const members = (x: number) => (x === 1 ? "Just you" : `${x} members`);
const friends = (x: number) => (x === 1 ? "1 friend" : `${x} friends`);

const days = (x: number) => (x === 1 ? "1 day" : `${x} days`);

export const socialCopy = {
  // Friends on Home (Social R3 addendum, handoff `addendum-friends-home`; /copy-review 2026-10-16). Shipped strings are
  // reused rather than repeated: page.invite, page.invitePending, page.accepted(name), invites.left(ms), invites.show,
  // invites.tooMany, friends.openAria(name).
  home: {
    /** The mono label, drawn uppercase by CSS. */
    head: "Friends",
    /** After `head`, in its own tracking: how many friends. */
    headCount: (friendCount: number) => `· ${friendCount}`,
    all: "All friends", // the › is drawn
    you: "You", // under your own face, in the no-friends state only
    invite: "Add the people you play with.",
    /** G5: the line's second sentence. */
    inviteMore: "Seat them when you log a game, and see their spares when you shop.",
    more: (moreCount: number) => `+${moreCount}`, // the overflow slot, aria-hidden
    moreSub: "more",
    links: (linkCount: number) => (linkCount === 1 ? "Friend link open" : `${linkCount} friend links open`),
    seeAll: "See them", // the › is drawn; to /friends
  },
  // The first-run checklist's Friends row (Discovery R3·3; addendum-friends-home §3; /copy-review 2026-10-17): last,
  // under step 3, never numbered. Shipped strings reused: home.links(1), invites.left(ms), invites.show, page.accepted.
  checklist: {
    title: "Add your friends",
    body: "Invite friends with your unique invite link.",
    /** C2: the row's press is Show. `left` is `invites.left(ms)`, lower-cased here because it sits mid-sentence. */
    rowAria: (left: string) => `Add your friends. Friend link open, ${left.charAt(0).toLowerCase()}${left.slice(1)}. Show the link`,
    doneTitle: "Friends",
    /** C3 at more than one friend; at one it is `page.accepted(name)`. */
    doneMany: (friendCount: number) => `You have ${friends(friendCount)}.`,
    doneAria: (line: string | PersonParts) => personText`Friends. ${line} Open Friends`,
  },
  // The account menu row (popover and sheet), second, under About. Absent with the switch off.
  menu: { friends: "Friends" },

  page: {
    title: "Friends",
    // The head's name line. `name` is the viewer's own display name.
    nameLine: (name: string) => ({ before: "Friends see you as ", name, action: "Change" }),
    // The privacy line (menu and Home PR 7, G4): what a friend's Decks tab shows of yours. Undrawn; words through /copy-review.
    decksSeen: "Friends see your deck names, commanders, and statuses, never the lists.",
    // With friend decks on (`SOCIAL_FRIENDS_ENABLED`), the line follows the reader's own two Settings rules, and
    // `settings` is drawn as a link to /settings. Passed /copy-review.
    decksSeenBy: {
      finished: "Friends can see your decks, except ones in “Draft” or “Building” status.",
      all: "Friends can see all your decks and their lists.",
      none: "Friends can’t see your decks.",
      change: "Change this in",
      settings: "Settings",
    },
    nameField: {
      label: "Your name, as friends see it",
      // Handoff 20, call 1: the face is named a signature card, not a commander.
      hint: "Up to 30 characters. Friends see this and your signature card.",
      save: "Save",
      cancel: "Cancel",
      failed: "We couldn’t save your name. Try again.", // toast, role alert
    },
    invite: "Add a friend",
    invitePending: "Making a link…",
    // Held at MAX_OPEN_INVITES; the line under the held button, joined to it by aria-describedby.
    held: "10 friend links open, the most at once. Revoke one, or wait for one to be used.",
    // Receipt strip after Accept, role status, bare ✕ (aria-label "Close").
    accepted: (name: string | ThirdPartyName) => personText`You and ${name} are friends.`,
    close: "Close",
  },

  friends: {
    head: (friendCount: number) => `Friends · ${friendCount}`,
    emptyTitle: "No friends yet",
    emptyBody: "Friends are added by friend link only: send one, or show its QR code at the table. Nobody can find you by name.",
    since: (date: string) => `since ${date}`, // "since today", "since Oct 2"
    today: "today",
    yesterday: "yesterday",
    menuAria: (name: ThirdPartyName) => personText`${name} actions`,
    remove: "Remove friend",
    removeHeading: (name: ThirdPartyName) => personText`Remove ${name}?`,
    // THE SENTENCE: unfriend removes each from the pods the other owns, and is silent.
    removeBody: (name: ThirdPartyName) => personText`${name} leaves the pods you own, and you leave ${name}’s. ${name} isn’t notified.`,
    removeConfirm: "Remove friend",
    removing: "Removing…",
    removeFailed: "We couldn’t remove that friend. Try again.", // toast, role alert
    // The row's link to the friend's page (R2 P1), spoken; the › itself is drawn.
    openAria: (name: ThirdPartyName) => personText`${name}’s page`,
    /** The per-friend chip (You have it): how many of their wanted cards the reader can spare; it opens their wishlist. */
    spareChipAria: (name: ThirdPartyName, copyCount: number) => personText`You can spare ${String(copyCount)} of ${name}’s wanted cards`,
    // Friend trades: the chips name their direction on desktop; on a phone the list's key line does.
    spareChipWord: " they want",
    wantChipWord: " you want",
    wantChipAria: (name: ThirdPartyName, cardCount: number) => personText`${name} has spares of ${String(cardCount)} ${cardCount === 1 ? "card" : "cards"} you want`,
    keyWant: "their spares you want",
    keySpare: "your spares they want",
  },

  // A friend's page, `/friends/[publicId]` (Social R2 P2, P3; handoff `social-r2 · copy strings.ts` friend block).
  friendPage: {
    back: "‹ Friends",
    since: (since: string) => `Friend ${since}`, // `since` is friends.since's "since Oct 2"
    head: (name: ThirdPartyName) => personText`${name}’s wishlist`,
    emptyTitle: (name: ThirdPartyName) => personText`${name}’s wishlist is empty`,
    emptyBody: (name: ThirdPartyName) => personText`When ${name} adds a card, it shows here with how many they want until they have them.`,
    // The strip under a friend's head (menu and Home, PR 7). Placeholder words, for /copy-review.
    tabsAria: "Friend sections",
    tabs: { spares: "Spares", wishlist: "Wishlist", decks: "Decks" },
    spares: {
      count: (spareCount: number) => (spareCount === 1 ? "1 spare" : `${spareCount} spares`),
      onWishlist: "on your wishlist",
      /** Friend trades: the tile's count chip while the reader's ask is open, and after the friend's yes. */
      chipAsked: "Asked",
      chipYours: "Accepted",
      /** Appended to the line with spare requests on (signature card call 8): a tile press opens the card's modal, with Ask. */
      pressToAsk: " Press one to ask for it.",
      /** Friend trades: the tab holds trades too, so its line names both presses. */
      pressToAskOrTrade: " Press one to ask for it or trade for it.",
      /** A landing on a spare the friend no longer offers (call 9): the shared toast, and no modal. */
      gone: (name: string | ThirdPartyName, card: string) => personText`${name} no longer has a spare ${card}.`,
      emptyTitle: (name: string | ThirdPartyName) => personText`${name} has no spares to show`,
    },
    decks: {
      emptyTitle: (name: ThirdPartyName) => personText`${name} has no decks yet`,
      // Friend decks (handoff call 6, States): every tile opens the deck, and the tile shows a count, never a status.
      // Passed /copy-review: the head names the friend and the strip names the tab, so the line says only the order and the press.
      line: "Newest first. Select one to see the deck list.",
      emptyBody: (name: ThirdPartyName) => personText`A deck ${name} shares shows here, with its whole list.`,
      /** The tile's press, named with what the tile shows, in its order. */
      tileAria: (deck: string | ThirdPartyName, commander: string | null, colour: string, cards: string): PersonParts =>
        joinNames([deck, commander, colour, cards].filter((x): x is string | ThirdPartyName => Boolean(x))),
    },
  },

  // Hidden from friends (friend decks handoff, README 4 and 4b): the deck ⋯ menu's row, the /decks
  // tile's glyph and its key. Passed /copy-review.
  hideDeck: {
    row: "Hidden from friends",
    /**
     * A deck the owner's Settings rules already hide (draft hidden row, #2988): the row is not a checkbox it cannot untick but a
     * block that says why, then one row per way out the player has. DRAFT: copy-review.
     */
    why: {
      seeDecksOff: "Friends can’t see any of your decks.",
      draftReady: "It’s a draft. Friends see it once you commit it.",
      draftShort: (cardCount: number, size: number) => `It’s a draft with ${cardCount} of ${size} cards. Friends see it once it’s full and committed.`,
      draftFull: "It’s a draft. Friends see it once it’s ready and committed.",
      empty: "It has no cards yet. Friends see it once it’s full and committed.",
      building: (cardCount: number, size: number) => `It’s short, ${cardCount} of ${size} cards. Friends see it once it’s full again.`,
    },
    commit: "Commit as v1",
    /** The way out in Settings, by the rule's own sentence; the sub-line says where it lands, the `›` is drawn apart. */
    settings: { drafts: "Show drafts to friends", building: "Show decks I’m building", all: "Show my decks to friends" },
    inSettings: "In Settings",
    settingsAria: (label: string) => `${label}, in Settings`,
    failed: "We couldn’t change that. Your deck is unchanged.", // toast, role alert
    /** The /decks key's word, and what the tile's name says after its status. */
    key: "hidden from friends",
  },

  // A friend's deck, opened read-only (friend decks handoff, board 1 and States). The own band, the shared-deck lines,
  // the group notes and the basics line are the precon page's own words (`preconsCopy`). Passed /copy-review.
  friendDeck: {
    back: (name: ThirdPartyName) => personText`‹ ${name}’s decks`,
    eyebrow: (name: ThirdPartyName) => personText`${name}’s deck · read-only`,
    cards: (count: number) => (count === 1 ? "1 card" : `${count.toLocaleString("en-US")} cards`),
    listNote: "By type, A–Z within each group · press a card for its details, hover for its art",
    listNoteCard: "By type, A–Z within each group · press a card for its details",
    keyOwned: "you own it",
    keyNotOwned: "you don’t",
    keyAria: "What the dots mean",
    emptyTitle: (name: ThirdPartyName) => personText`${name} hasn’t added cards yet`,
    // The Commander group sits directly above, so the body does not name the commander again (copy-review).
    emptyBody: (name: ThirdPartyName) => personText`The list shows here as ${name} builds it.`,
  },

  // `/friends`' Waiting on you (menu and Home PR 7, board `Friends` 2a to 2c). Placeholder words, for /copy-review.
  waiting: {
    /** The mono section head, drawn uppercase by CSS; `n` is every row the section shows. */
    head: (requestCount: number) => `Waiting on you · ${requestCount}`,
    kind: { "spare-request": "Spare request", "trade-match": "Trade match" },
    /** For a screen reader, beside the unseen diamond. */
    unseen: "new",
    tradeTitle: (friend: string | ThirdPartyName, card: string) => personText`${friend} has a spare ${card}`,
    tradeDetail: (friend: string | ThirdPartyName, pods: readonly ThirdPartyName[]) =>
      // No pod when the friend shares directly with the reader.
      pods.length === 0
        ? personText`It’s on your wishlist. ${friend} shares spares with you.`
        : personText`It’s on your wishlist. ${friend} shares spares with ${joinNames(pods)}.`,
    /** The link to the friend's Spares tab; the board's trailing `›` is drawn apart, hidden from a screen reader. */
    seeSpares: (friend: string | ThirdPartyName) => personText`See ${friend}’s spares`,
    /** With spare requests on, the link opens that card's spares sheet with Ask (signature card call 9). */
    askFriend: (friend: string | ThirdPartyName) => personText`Ask ${friend}`,
  },

  invites: {
    head: (linkCount: number) => `Open friend links · ${linkCount}`,
    row: "Friend link",
    made: (when: string) => `made ${when}`, // "made today, 9:41 PM", "made Oct 9"
    // Time left, from expiresAt: whole days down to 1, then under a day (--warning). Rounded, so a link made a
    // moment ago reads `7 days left`, as the boards draw it, rather than six and a fraction floored to 6.
    left: (msLeft: number) => {
      if (msLeft < 86_400_000) return "Under a day left";
      return `${days(Math.round(msLeft / 86_400_000))} left`;
    },
    show: "Show",
    revoke: "Revoke",
    showAria: (made: string) => `Show the link made ${made}`,
    revokeAria: (made: string) => `Revoke the link made ${made}`,
    tooMany: "You have 10 friend links open. Revoke one to make another.", // toast, no retry
    createFailed: "We couldn’t make a friend link. Try again.", // toast, Try again
    revokeFailed: "We couldn’t revoke that link. Try again.", // toast, role alert; the row comes back
    retry: "Try again",
  },

  // R2: the signature commander, set in the head of /friends only.
  commander: {
    choose: "Choose your commander", // the line's press and the empty tile's aria-label
    changeAria: (commander: string) => `Your commander: ${commander}. Change`,
    title: "Your commander",
    sub: "Friends see its art beside your name. Any commander, owned or not.",
    search: "Search commanders",
    fromDecks: "From your decks",
    savedNote: "Saved as soon as you pick one.",
    anyNote: "Any commander in the catalog, owned or not.",
    clear: "Use initials instead",
    noResults: (query: string) => `No commander matches “${query}”.`,
    // Not drawn by the boards (E15): a search that failed, in the list's place, role alert. Typing asks again.
    searchFailed: "We couldn’t search commanders. Try again.",
    /** Spoken beside a colorless commander's pips, which carry color alone. */
    colorless: "Colorless",
    failed: "We couldn’t save your commander. Try again.", // toast, role alert
  },

  // The signature card (avatar handoff 20): the face as any card in any printing. Drawn in place of `commander`
  // wherever the surface names a signature card; `commander` is what a surface without it draws.
  signature: {
    choose: "Choose your signature card", // the head's press, the empty tile's aria-label, and the ask's
    changeAria: (card: string) => `Your signature card: ${card}. Change`,
    title: "Your signature card",
    sub: "Friends see its art beside your name. Any card, any printing, owned or not.",
    search: "Search cards",
    anyNote: "Any card in the catalog, owned or not.",
    noResults: (query: string) => `No card matches “${query}”.`,
    // A search that failed: the error line in the list's place, with Try again (FieldsFailed, W3).
    searchFailed: "We couldn’t search cards.",
    /** A result with more than one printing: its trailing `N printings ›`, the chevron drawn apart. */
    printings: (printingCount: number) => `${printingCount} printings`,
    /** The same row, spoken: it opens a screen rather than saving. */
    printingsAria: (card: string, printingCount: number) => `${card}, ${printingCount} printings. Choose one`,
    /** A row or tile whose save is in flight. */
    saving: "Saving",
    back: "Back",
    printingsSub: (printingCount: number) => `${printingCount} printings. Press one to use its art.`,
    previewNote: "Friends see this, cropped to its art.",
    previewSaving: "Saving…",
    previewNow: "What friends see now.",
    usualArt: "Usual art",
    /** The preview's printing line: "Eternal Masters · EMA". */
    previewLine: (set: string, code: string) => `${set} · ${code}`,
    setSearch: "Search sets, codes, or numbers",
    setNoResults: (query: string) => `No printing matches “${query}”.`,
    /** A printing tile's name, spoken: set, code and collector number, so two printings of one set differ. */
    tileName: (set: string, code: string, number: string) => (number ? `${set} ${code} #${number}` : `${set} ${code}`),
    /** A tile, spoken: its name, and whether it is the face now. */
    tileAria: (name: string, current: boolean) => (current ? `${name}, your signature card now` : name),
    /** P8: a pick that can no longer be drawn (its printing lost its art), on that card's printing screen only. */
    gone: "The printing you picked can’t be shown now, so friends see the usual art. Pick another any time.",
    // A card's printings that could not be read: the error line in the grid's place, with Try again (W3).
    printingsFailed: "We couldn’t load its printings.",
    failed: "We couldn’t save your signature card. Try again.", // the picker's line under the press (W1)
    // Asked once (calls 4, 5): Home's first-run row and its strip. The row's title and the strip's link are `choose`.
    rowSub: "Flaunt your favorite card with your friends. Any card, any printing.",
    /** The row once picked: the title is `title`, the line names the card. */
    doneLine: (card: string) => `${card}. Change it any time on Friends.`,
    doneAria: (card: string) => `Your signature card: ${card}. Change it any time on Friends`,
    stripLead: "Friends see your initials.",
    stripRegion: "Your signature card",
    stripDismiss: "Don’t ask again",
  },

  dialog: {
    title: "Add a friend",
    // C2 (copy review): opening a link does not spend it; accepting does.
    sub: "Show this at the table, or send the link. The first person to accept it becomes your friend.",
    qrAria: "QR code for the friend link",
    qrCaption: "Scan with a phone camera",
    linkAria: "Friend link",
    copy: "Copy link",
    copied: "✓ Copied",
    share: "Share link", // phone, only where navigator.share exists
    shareText: "Add me as a friend on The 99",
    meta: (expires: string) => `Works once · expires ${expires}`, // "Thu, Oct 22"; under a day: "Fri, Oct 16, 9:12 PM"
    soon: "under a day left",
    close: "Close",
  },

  // The request card at /friend/[token] (PR D).
  landing: {
    kicker: "Friend request", // also the card back's word, drawn uppercase by CSS
    // The signed-out kicker at desktop, in the accent: the landing's own mark (R1 decision 8).
    brand: "The Ninety-Nine",
    signedOutTitle: "Someone sent you a friend request",
    signedOutBody: "Sign in to turn the card over and see who it’s from.",
    signIn: "Sign in",
    signedOutFine: "No account? The 99 is invite-only. Ask whoever sent this to invite you.",
    /** While anyone can make an account. */
    signedOutFineOpen: "No account? Make one free, then open this link again.",
    openTitle: (name: ThirdPartyName) => personText`${name} wants to be friends`,
    typeRequest: "Friend request",
    typeOwn: "Your friend link",
    typeFriend: (since: string) => `Friend · since ${since}`,
    // The card's text box (rules text), not a paragraph beside it. Handoff 20, call 1: the three rules and the empty
    // credit name the face as a signature card.
    openRules: (name: ThirdPartyName) => personText`When you accept, you and ${name} become friends. Each of you sees the other’s name, signature card, and wishlist. You can also open each other’s finished decks, except ones you hide.`,
    ownRules: "This is what a friend sees when they open your link: your name, your signature card, and an Accept.",
    friendRules: (name: ThirdPartyName) => personText`You and ${name} are friends. Each of you sees the other’s name, signature card, and wishlist. You can also open each other’s finished decks, except ones you hide.`,
    noSignature: "No signature card chosen",
    credit: (commander: string) => `Art · ${commander}`, // drawn uppercase by CSS
    noCommander: "No commander chosen",
    mark: "The 99", // the card's footer, right; drawn uppercase by CSS
    cardAria: (name: string | ThirdPartyName, commander: string | null, type: string) => personText`${name}${commander ? `, ${commander}` : ""}. ${type}`,
    accept: "Accept",
    accepting: "Accepting…",
    decline: "Decline",
    openFine: (name: ThirdPartyName) => personText`${name} isn’t notified if you decline.`,
    expiredTitle: "This friend link has expired",
    expiredBody: "Friend links last 7 days. Ask for a new one.",
    // Redeemed, declined, revoked and not found: one card, no name.
    endedTitle: "This friend link is no longer valid",
    endedBody: "A friend link works once, and only until it expires or is taken back. Ask for a new one.",
    selfTitle: "This is your own friend link",
    // C2: accepting spends a link, opening it does not.
    selfBody: "Send it to the friend you want to add. It works once, for the first person who accepts it.",
    copyLink: "Copy link",
    copied: "✓ Copied",
    copyFailed: "We couldn’t copy the link. Copy it from the address bar.", // toast, no retry
    alreadyTitle: (name: ThirdPartyName) => personText`You and ${name} are already friends`,
    alreadyBody: "Nothing to accept. This link is used up now.", // opening it spent it (SpendFriendLink)
    declinedTitle: "Request declined",
    declinedBody: (name: ThirdPartyName) => personText`${name} isn’t notified. The link no longer works.`,
    toFriends: "Go to Friends",
    toHome: "Go to Home",
    acceptFailed: "We couldn’t accept that friend request. Try again.", // toast, Try again
    declineFailed: "We couldn’t decline that friend request. Try again.", // toast, Try again
    retry: "Try again",
  },
  // Pods on /friends (PR E1: the table; E2 adds the header menu). Taken from the handoff's `pods.*`.
  pods: {
    head: (podCount: number) => `Pods · ${podCount}`,
    newPod: "New pod",
    emptyTitle: "No pods yet",
    emptyBody: "A pod is a group of friends you play with. You choose which pods can see your spare cards.",
    nameLabel: "Pod name",
    nameHint: "Up to 40 characters. You add friends to it next.",
    create: "Create",
    cancel: "Cancel",
    // The card's meta line.
    metaOwn: (memberCount: number) => `${members(memberCount)} · yours`,
    metaOther: (memberCount: number, owner: ThirdPartyName) => personText`${members(memberCount)} · ${owner} owns it`,
    solo: "Just you so far. Add friends to play with.",
    you: "You",
    ownerTag: "owner",
    notFriendTag: "not a friend",
    removeMemberAria: (name: ThirdPartyName, pod: string | ThirdPartyName) => personText`Remove ${name} from ${pod}`,
    addFriends: "+ Add friends",
    /** The owner's edit state (small items item 7, board `Pod-Edit`): Edit shows each seat's ✕, Done puts them away. */
    edit: "Edit",
    done: "Done",
    share: "Share my spares with this pod",
    // Add friends (dialog at desktop, sheet at phone).
    addTitle: (pod: string | ThirdPartyName) => personText`Add to ${pod}`,
    addSub: "Only your friends can be added. They aren’t notified.",
    addConfirm: (friendCount: number) => (friendCount === 0 ? "Add friends" : `Add ${friends(friendCount)}`), // held at 0
    addAllIn: "Every friend is already in this pod.",
    addNoFriends: "No friends to add yet. Add one first.",
    // Ticked past the batch cap (ADD_MEMBERS_MAX): the button holds and this says why.
    addMax: (max: number) => `You can add up to ${max} at a time.`,
    failed: "We couldn’t change that pod. Try again.", // toast, role alert
    // The header's `…` menu (E2). Rename is the owner's alone; everyone can leave.
    save: "Save",
    menuAria: (pod: string | ThirdPartyName) => personText`${pod} actions`,
    rename: "Rename",
    leave: "Leave pod",
    del: "Delete pod",
    leaveHeading: (pod: string | ThirdPartyName) => personText`Leave “${pod}”?`,
    leaveOwnerBody: (next: ThirdPartyName) => personText`It passes to ${next}, its longest-standing member. Nobody is notified.`,
    leaveMemberBody: (owner: ThirdPartyName) => personText`Only ${owner} can add you back. Nobody is notified.`,
    // The owner adds only their own friends, so a member who is not theirs (after a hand-on) needs that first (C1).
    leaveMemberStrangerBody: (owner: ThirdPartyName) => personText`Only ${owner} can add you back, once you’re friends. Nobody is notified.`,
    /** A pod drawn with no owner seat (it cannot be, bar a redraw in flight): the line that names nobody. */
    leaveNoOwnerBody: "Only its owner can add you back. Nobody is notified.",
    leaveLastBody: "You’re its last member, so leaving deletes it.",
    leaveConfirm: "Leave pod",
    leaveLastConfirm: "Leave and delete",
    delHeading: (pod: string | ThirdPartyName) => personText`Delete “${pod}”?`,
    delBody: "No friendship changes, and nobody is notified.",
    delConfirm: "Delete pod",
    deleting: "Deleting…",
    leaving: "Leaving…",
  },
} as const;

const spares = (x: number) => (x === 1 ? "1 spare" : `${x} spares`);

/**
 * Friends' spares in the stand-ins modal (Social R2 PR 8a; handoff `social-r2 · copy strings.ts` `spareCopy`,
 * frames S3 and O1 to O3). The modal's title is `modalTitleBoth` with spares and stand-ins, `modalTitleSpares`
 * with spares alone, and the shipped `Cheaper stand-ins` otherwise.
 */
export const spareCopy = {
  modalTitleBoth: "Before you buy",
  modalTitleSpares: "Friends with a spare",
  close: "Close",
  /** The section's head: the title's words and how many friends have one. */
  section: (friendCount: number) => `Friends with a spare · ${friendCount}`,
  /** The pods a friend's share reaches the reader through, listed as `shares with A and B`. */
  via: (pods: readonly ThirdPartyName[]) => personText`shares with ${listNames(pods)}`,
  count: (spareCount: number) => spares(spareCount),
  foot: "A spare is a copy none of their decks uses, drafts included. Reach out to offer a trade or bargain your prized family goat, and it’s yours!",
  /** The Shopping key's item, beside the press's spare glyph, at both widths (S2). */
  key: "friend has a spare",
  /** The key's group name where it stands alone (the Wishlist tab, the all-decks cart: keys addendum K1, K7). */
  keyRegionAria: "Spare marks",
  /** The other-ways press holding the spare glyph alone, on any row the deck is buying; it opens that card's modal. */
  markerAria: (card: string) => `Friends with a spare of ${card}`,
  /** The row's one press when it holds both ⇄ and a friend's spare (#1875). */
  pressBothAria: (card: string, limit: string) => `Cheaper stand-ins and friends with a spare of ${card}, over your ${limit} limit`,
  /** The spares-only modal's Replacing box: no deck line, since it can open where no one deck is meant (the cart). */
  replacing: "replacing",
  /** The spares-only modal's deck line on a friend's Spares tab (spare sheet decks R1): the reader's decks still short of
   *  the card, `For A`, `For A and B`, past two `For A, B and N more`. Under the card, in the box. */
  forDecks: (decks: readonly string[]) => `For ${cardList(decks)}`,
  /** The sheet's loader while a card's spares are read on open (a trade match's Ask in place, product call 8). */
  loadingHeading: "Checking your friends’ spares",
  /**
   * Spare requests in the same modal and on the same row (plan `2026-10-22-spare-requests.md` PR 3b; handoff
   * `design_handoff_the99_spare_requests`, `Shopping` and `Asker-States`, calls 4 and 6). Placeholders for
   * `/copy-review`. Marks and statuses say Requested, Accepted, Declined; never Rejected.
   */
  request: {
    ask: "Ask",
    askInstead: "Ask instead",
    askAgain: "Ask again",
    requested: "Requested",
    accepted: "Accepted",
    declined: "Declined",
    /** The friend row's one sub line: the spare count, then the pods (or the ask's days, or its expiry). */
    count: (spareCount: number) => spares(spareCount),
    pods: (pods: readonly ThirdPartyName[]) => joinNames(pods),
    daysLeft: (dayCount: number) => (dayCount === 1 ? "1 day left" : `${dayCount} days left`),
    noAnswer: (dayCount: number) => `no answer in ${dayCount} days`,
    askAria: (friend: string | ThirdPartyName, card: string) => personText`Ask ${friend} for ${card}`,
    askInsteadAria: (friend: string | ThirdPartyName, card: string) => personText`Ask ${friend} for ${card} instead`,
    askAgainAria: (friend: string | ThirdPartyName, card: string) => personText`Ask ${friend} for ${card} again`,
    /** The ⓘ beside the section head: the old foot line, cut to one tooltip (call 6). */
    tipLabel: "What a spare is",
    tip: "Copies none of their decks use. Ask, and they answer yes or no. The trade (or the goat) is between you.",
    /** The one state sentence under the rows, for the state the rows are in. */
    oneAtATime: (from: string | ThirdPartyName) => personText`One request at a time. Ask instead moves it from ${from}.`,
    whenYours: "When it’s yours, press buy on the row.",
    /** `whenYours` where the row has no buy press, because its surface mounts no I got it provider: the player adds the copy to the collection by hand. */
    whenYoursNoBuy: "When it’s yours, add it to your collection.",
    nobodyElse: "Nobody else you know has a spare.",
    /** The sheet's read of friends' spares failed (W3), with Try again. */
    readFailed: "We couldn’t check your friends’ spares.",
    readRetry: "Try again",
    /** A failed Ask, Ask instead, Ask again or Offer: the line under the row it was pressed on (error placement W1); a failed Yes, No or ✕ is the shared toast (G5). The row is left as it was. */
    failed: "We couldn’t send that. Try again.",
    /** The Shopping key's items, after `friend has a spare`, each only while a row draws it (call 4). The dot covers an
     *  open ask and a trade waiting on an answer (Shopping marks addendum R2, C3). */
    keyRequested: "trade/request\u00a0pending",
    keyAccepted: "accepted",
    /** The row press's name, with why the glyph is marked. */
    markAria: (base: string, mark: "requested" | "offered" | "accepted") => (mark === "offered" ? `${base}, trade offered` : `${base}, ${mark}`),
    /** Shopping marks addendum C5: the spares sheet's friend row while a live trade with them carries the card. */
    tradeOffered: "Offered",
    tradeAccepted: "Accepted",
    /**
     * The holder's side (PR 3d; board `Friend-Side`, call 8): the ask as a Waiting on you row and Home's lead story,
     * with Yes and No and the days left, and the receipt the row turns into for the visit. The title is the feed's
     * own (`feedCopy.home.title.spareRequest`).
     */
    /** "You have 2 spare. Peter wants 1 for Dragons of Tarkir."; the deck clause only when the ask names one. */
    incomingDetail: (spare: number, friend: string | ThirdPartyName, copies: number, deck: string | ThirdPartyName | null) =>
      personText`You have ${spare} spare. ${friend} wants ${copies}${deck ? personText` for ${deck}` : ""}.`,
    yes: "Yes",
    no: "No",
    yesAria: (friend: string | ThirdPartyName, card: string) => personText`Yes, spare ${card} for ${friend}`,
    noAria: (friend: string | ThirdPartyName, card: string) => personText`No, don’t spare ${card} for ${friend}`,
    /** The receipt's kicker, drawn uppercase by CSS. */
    receiptKind: { yes: "Spare request · accepted", no: "Spare request · declined" },
    sparing: (card: string, friend: string | ThirdPartyName) => personText`You’re giving ${card} to ${friend}`,
    sparingDetail: (friend: string | ThirdPartyName, card: string) =>
      personText`${friend}’s been notified. Hand ${card} over when you meet; your collection stays as it is until you change it.`,
    keeping: (card: string) => `You’re keeping ${card}`,
    keepingDetail: (friend: string | ThirdPartyName) => personText`${friend}’s been notified.`,
    /**
     * An OFFER made to the reader (You have it, PR 3a; handoff `design_handoff_the99_you_have_it`, board Friends C1 to C2):
     * the friend's Waiting on you row, Yes and No as an ask's, and its receipt. The row's title is `feedCopy.home.title.spareOffer`.
     */
    offer: {
      kind: "Spare offer",
      detail: (from: string | ThirdPartyName, spare: number, want: number) => personText`${from} has ${spare} spare. You want ${want}.`,
      yesAria: (friend: string | ThirdPartyName, card: string) => personText`Yes, take ${card} from ${friend}`,
      noAria: (friend: string | ThirdPartyName, card: string) => personText`No, pass on ${card} from ${friend}`,
      receiptKind: { yes: "Spare offer · accepted", no: "Spare offer · declined" },
      accepted: (card: string, friend: string | ThirdPartyName) => personText`You said yes to ${card} from ${friend}`,
      acceptedDetail: (friend: string | ThirdPartyName) => personText`${friend}’s been notified. You two arrange the handover.`,
      declined: (card: string, friend: string | ThirdPartyName) => personText`You passed on ${card} from ${friend}`,
      declinedDetail: (friend: string | ThirdPartyName) => personText`${friend}’s been notified. Nothing else changes.`,
      /** The offerer's side: the friend's answer to the reader's offer, as a Home item (the push says the same). */
      answered: {
        yes: (friend: string | ThirdPartyName, card: string) => personText`${friend} said yes to ${card}`,
        yesLine: "You two arrange the handover.",
        no: (friend: string | ThirdPartyName, card: string) => personText`${friend} passed on ${card}`,
        noLine: "Nothing else changes.",
      },
    },
    /**
     * The asker's side (PR 3d; board `Asker-States`, call 7): Your requests on `/friends`, in the feed's rows. The
     * kicker names the state (uppercase by CSS); No longer spare and No longer needed are copy only on the board.
     */
    mine: {
      head: (requestCount: number) => `Your requests · ${requestCount}`,
      order: "newest first",
      kind: {
        open: "Requested",
        yes: "Accepted",
        no: "Declined",
        expired: "No answer",
        unavailable: "No longer spare",
        unneeded: "No longer needed",
      },
      asked: (friend: string | ThirdPartyName, card: string) => personText`You asked ${friend} for ${card}`,
      /** "For Thopter Works · 12 days left"; the days alone with no deck. */
      openDetail: (deck: string | null, daysLeftText: string) => (deck ? `For ${deck} · ${daysLeftText}` : daysLeftText),
      canSpare: answerCanSpare,
      acceptedDetail: "You two arrange the handover. Once it’s yours, press buy on it in Shopping or add it to your collection.",
      /** `acceptedDetail` for a standalone ask, whose card may be on no deck's list: the collection takes it by hand. */
      acceptedDetailNoBuy: "You two arrange the handover. Once it’s yours, add it to your collection.",
      keeping: answerKeeping,
      nobodyElse: "Nobody else you know has a spare of it.",
      /** After a No, when other friends offer the card: the first by spares, and how many more. */
      othersHave: (first: string | ThirdPartyName, more: number) =>
        more === 0 ? personText`${first} has a spare too.` : personText`${first} and ${more} more have a spare too.`,
      noAnswer: (friend: string | ThirdPartyName, card: string) => personText`${friend} didn’t answer about ${card}`,
      noAnswerDetail: (dayCount: number, deck: string | null) => `Requested ${dayCount} days ago${deck ? `, for ${deck}` : ""}.`,
      noLongerSpare: (friend: string | ThirdPartyName, card: string) => personText`${friend} no longer has a spare ${card}`,
      noLongerSpareDetail: "Your request is still open. ✕ withdraws it.",
      noLongerNeededDetail: "It’s off your buy lists now. ✕ withdraws the request.",
      withdrawAria: (friend: string | ThirdPartyName, card: string) => personText`Withdraw your request to ${friend} for ${card}`,
      clearAria: (friend: string | ThirdPartyName, card: string) => personText`Clear your request to ${friend} for ${card}`,
      /**
       * One answered request opened over Home (small items item 3, board `Spare-Answer-Sheet`): the sheet's title, its
       * Clear (named by `clearAria`) and the foot's way to the whole list.
       */
      sheet: { title: "Your request", loading: "Loading the answer", close: "Close", clear: "Clear", all: "All your requests ›" },
    },
  },
} as const;

/**
 * You have it, PR 3b (handoff `design_handoff_the99_you_have_it`, `copy strings.ts` `haveCopy`): a friend's Wishlist
 * tab marking the cards the reader can spare, and the sheet that offers one. Reused shipped strings are named in comments.
 */
export const haveItCopy = {
  key: { spare: "you can spare", asked: "asked you", offered: "offered", accepted: "accepted", under: "under your threshold" },
  aria: (card: string) => `You can spare ${card}`,
  /** A spare under the reader's Offer threshold (Settings › Spares): the dashed tile, the key word, the call-out when only these exist, and the sheet. */
  under: {
    aria: (card: string, min: number) => `You have a spare ${card}, under your threshold of ${min}`,
    sub: (min: number) => `under your threshold of ${min}`,
    foot: (min: number) => `You offer a card only when you have ${min} or more spare copies.`,
    settings: "Change it in Settings ›",
    /** After the call-out's body when some spares can be offered; alone when none can. */
    more: (spareCount: number) => (spareCount === 1 ? "1 more is under your threshold." : `${spareCount} more are under your threshold.`),
    title: (spareCount: number) => (spareCount === 1 ? "You have 1 spare under your threshold" : `You have ${spareCount} spares under your threshold`),
    body: (min: number) => `You offer a card from ${min} spare copies; change it in Settings › Spares.`,
  },
  /** The press's aria with its mark, as `spareCopy.request.markAria` does for the Wishlist tab's press. */
  markAria: (base: string, mark: "asked" | "offered" | "accepted") => `${base}, ${mark === "asked" ? "asked you" : mark}`,
  title: "You have this",
  close: "Close",
  kicker: (friend: ThirdPartyName, wants: number) => personText`on ${friend}’s wishlist · wants ${wants}`,
  section: (spareCount: number) => `Your spares · ${spareCount}`,
  spare: (spareCount: number) => (spareCount === 1 ? "1 spare" : `${spareCount} spares`),
  spareSub: "not in a deck or draft",
  /** The row's title once the friend has an open ask on the card (`Colin asked for 1`). */
  asked: (friend: ThirdPartyName, copyCount: number) => personText`${friend} asked for ${copyCount}`,
  offer: "Offer",
  offerAria: (friend: ThirdPartyName, card: string) => personText`Offer ${friend} ${card}`,
  offered: "Offered",
  accepted: "Accepted",
  daysLeft: (dayCount: number) => (dayCount === 1 ? "1 day left" : `${dayCount} days left`),
  foot: {
    offer: (friend: ThirdPartyName) => personText`Offer it and ${friend} answers yes or no. Trade to ask for one of ${friend}’s spares back.`,
    /** The card sits in a live trade with this friend: the sheet's one action opens it. */
    inTrade: (friend: ThirdPartyName) => personText`It’s in your trade with ${friend}. Open it to change what’s in it.`,
    offered: (friend: ThirdPartyName) => personText`${friend} has been notified. You’ll hear when they answer.`,
    asked: (friend: ThirdPartyName) => personText`${friend} asked you for it. Yes tells them it’s theirs.`,
    accepted: (friend: ThirdPartyName) =>
      personText`${friend} said yes. Hand it over when you meet; your collection stays as it is until you change it.`,
  },
  callout: {
    eyebrow: "Your spares",
    title: (spareCount: number) => `You have ${spareCount} to spare`,
    body: "Offer one from its tile, or trade.",
    /** Up to four names read whole ("A, B, C, and D"); past four, the first three and how many more. */
    names: (list: readonly string[]) => {
      const join = (l: readonly string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")}${l.length > 2 ? "," : ""} and ${l[l.length - 1]}`);
      return list.length <= 4 ? join(list) : `${list.slice(0, 3).join(", ")}, and ${list.length - 3} more`;
    },
    filterAria: "Show",
    filterAll: "All ·",
    filterSpare: "You can spare ·",
  },
} as const;

/** Find a friend's spares (handoff `design_handoff_the99_spares_search`). Reused shipped strings are named in comments. */
export const sparesSearchCopy = {
  search: {
    placeholderWide: "Search by name or type…",
    placeholderCompact: "Name or type…",
    aria: "Search spares by name or type",
  },
  result: (shown: number, total: number) => (shown === total ? `${n(total)} spares` : `${n(shown)} of ${n(total)} spares`),
  wanted: {
    label: "Wanted",
    wishlist: "On your wishlist",
    deck: "A deck needs it",
    // The box of hand-added cards on a friend's page, where the Wishlist's own "Added by you" could read as the friend's spares.
    added: "Added to your wishlist",
    panelAria: "Filter by what you want",
  },
  sort: { trigger: (current: string) => `Sort · ${current}`, wantedFirst: "Wanted first", newest: "Newest", name: "Name", most: "Most spares", panelAria: "Sort spares" },
  sheet: { title: "Filter spares", colourHeading: "Color identity", typeHeading: "Type", wantedHeading: "Wanted", show: (spareCount: number) => (spareCount === 1 ? "Show 1 spare" : `Show ${spareCount} spares`), match: (shown: number, total: number) => `${shown} of ${total} match` },
  chip: { search: (query: string) => `“${query}”`, colours: (colorCount: number) => (colorCount === 1 ? "1 color" : `${colorCount} colors`), types: (typeCount: number, first: string) => (typeCount === 1 ? first : `${typeCount} types`), wanted: (wantedCount: number, first: string) => (wantedCount === 1 ? first : `${wantedCount} wanted`) },
  tile: { deck: (deckCount: number) => (deckCount === 1 ? "a deck needs it" : `${deckCount} decks need it`) },
  none: {
    heading: (query: string) => (query ? `No spares match “${query}”.` : "No spares match those filters."),
    body: (friend: string | ThirdPartyName) =>
      personText`Search looks at each card’s name and type line, so “wizard” or “saga” works. ${friend} may still have it in a deck.`,
    /** Your own spares: the first sentence only, since nobody else holds them. */
    bodyOwn: "Search looks at each card’s name and type line, so “wizard” or “saga” works.",
    keepSearch: "Keep only search",
    clear: "Clear all filters",
  },
} as const;

/** You have it R2 (board `Sheet`): the offerer's answer sheet over Home. The row's kicker words are request history's. */
export const offerSheetCopy = {
  title: "Your offer",
  close: "Close",
  yesDetail: "Hand it over when you meet; your collection stays as it is until you change it.",
  noDetail: spareCopy.request.offer.answered.noLine,
  /** The line under, mono: when it was offered and how many. */
  meta: (date: string, copies: number) => `Offered ${date} · ${copies === 1 ? "1 copy" : `${copies} copies`}`,
} as const;
