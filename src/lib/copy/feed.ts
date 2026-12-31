// The news feed (menu and Home handoff; plan `2026-10-22-menu-home.md` PR 4). `news` is Settings' Notifications
// section (announcements handoff R1b-1, `R1b-Settings.dc.html`), placeholder copy from the board.
import { friendShareCopy } from "./friend-share";
import type { FeedKind } from "../feed/kinds";
import { personText, type PersonParts, type ThirdPartyName } from "../person-name/brand";
import { storeCopy } from "./store";
import { tradeCopy } from "./trades";
import { STORE_INFO } from "../stores/info";

// The lines that name a friend. Push text names the friend as a plain string (`toPushItem` reveals it, the one server-side
// reveal), so a plain name still yields a string; a branded one (Home's feed, Waiting on you) yields parts.
function tradeMatchTitle(friend: string, card: string): string;
function tradeMatchTitle(friend: ThirdPartyName, card: string): PersonParts;
function tradeMatchTitle(friend: string | ThirdPartyName, card: string): string | PersonParts;
function tradeMatchTitle(friend: string | ThirdPartyName, card: string): string | PersonParts {
  return typeof friend === "string" ? `${friend} has a spare ${card}` : personText`${friend} has a spare ${card}`;
}
/** A friend's trade matches on one day, rolled into one row (Cart on your wishlist Q1). Home only, so always branded. */
function tradeMatchRolledTitle(friend: ThirdPartyName, cardCount: number): PersonParts {
  return personText`${friend} has spares of ${cardCount} cards you want`;
}
function spareRequestTitle(friend: string, card: string): string;
function spareRequestTitle(friend: ThirdPartyName, card: string): PersonParts;
function spareRequestTitle(friend: string | ThirdPartyName, card: string): string | PersonParts;
function spareRequestTitle(friend: string | ThirdPartyName, card: string): string | PersonParts {
  return typeof friend === "string" ? `${friend} asks for your spare ${card}` : personText`${friend} asks for your spare ${card}`;
}
function spareOfferTitle(friend: string, card: string): string;
function spareOfferTitle(friend: ThirdPartyName, card: string): PersonParts;
function spareOfferTitle(friend: string | ThirdPartyName, card: string): string | PersonParts;
function spareOfferTitle(friend: string | ThirdPartyName, card: string): string | PersonParts {
  return typeof friend === "string" ? `${friend} is offering you ${card}` : personText`${friend} is offering you ${card}`;
}
function seeSpares(friend: string): string;
function seeSpares(friend: ThirdPartyName): PersonParts;
function seeSpares(friend: string | ThirdPartyName): string | PersonParts;
function seeSpares(friend: string | ThirdPartyName): string | PersonParts {
  return typeof friend === "string" ? `See ${friend}’s spares` : personText`See ${friend}’s spares`;
}
function askFriend(friend: string): string;
function askFriend(friend: ThirdPartyName): PersonParts;
function askFriend(friend: string | ThirdPartyName): string | PersonParts;
function askFriend(friend: string | ThirdPartyName): string | PersonParts {
  return typeof friend === "string" ? `Ask ${friend}` : personText`Ask ${friend}`;
}

/**
 * What's new's Show all sheet (tool-discovery R10, G20; handoff `feedSheetCopy`). The chips name the four kinds the handoff
 * draws; every other kind takes its Settings name (`feedCopy.news.kinds`), the nearest drawn pattern. `Today` and
 * `Earlier` are `feedCopy.home`'s.
 */
export const feedSheetCopy = {
  title: "What’s new",
  /** The head's count: every item, and how many of them are unseen. */
  count: (itemCount: number, fresh: number) => (fresh > 0 ? `${itemCount} · ${fresh} new` : `${itemCount}`),
  all: "All",
  kinds: { "price-drop": "Price drops", combo: "Combos", "new-set": "New sets", "trade-match": "Trade matches" } as Partial<Record<FeedKind, string>>,
  thisWeek: "This week",
  close: "Close What’s new",
};

export const feedCopy = {
  news: {
    /** The mono section head, drawn uppercase by CSS. */
    head: "Notifications",
    /** The mono column head over each kind's in-app box (uppercase by CSS), and the foot's bold lead. */
    inApp: "In app",
    /** Each kind's in-app box, by name: the row's text no longer toggles it, so the box carries its own name. */
    inAppAria: (name: string) => `In app: ${name}`,
    /** Each kind's checkbox: its name, bold, and the line under it. In `FEED_KINDS` order. */
    kinds: {
      // Set release (R10): first, on by default. Drafts for `/copy-review`.
      release: { name: "Releases", line: "When a set with Commander decks comes out. One push for its page and what fits your decks." },
      "new-set": { name: "New sets", line: "When a set comes out." },
      "new-precon": { name: "New precons", line: "When a Commander precon comes out." },
      // Wizards' announcements (announcements handoff, call 7): drafts for `/copy-review`. Default on, so `defaultOn` follows each line.
      "secret-lair": { name: "Secret Lair drops", line: "When Wizards announces a Secret Lair drop, and again before it goes on sale." },
      "commander-decklists": { name: "Commander decklists", line: "When Wizards posts a Commander set’s decklists." },
      "wizards-news": { name: "Other Wizards news", line: "Everything else Wizards announces." },
      // Card of the week (Lore handoff S1): default on. Draft for `/copy-review`.
      lore: { name: "Card of the week", line: "Every Monday morning: a card, its artist, and the story behind it." },
      "price-drop": { name: "Price drops on your wishlist", line: "A card you want gets cheaper, or a precon reaches your price." },
      "trade-match": { name: "Trade matches", line: "A friend has a spare of a card on your wishlist." },
      "spare-request": { name: "Friends asking for your spares", line: "A friend asks for one of your spares." },
      "spare-share": friendShareCopy.feed.settings,
      trade: tradeCopy.feed.settings,
      combo: { name: "Combos you can make", line: "You now own both halves of a two-card combo." },
    } satisfies Record<FeedKind, { name: string; line: string }>,
    /** After a default-on kind's line (spare requests, board `Friend-Side`): it starts checked and stays so. */
    defaultOn: "On by default.",
    /**
     * The mono foot, after a bold `inApp`: `home`, then the push clause while the Push column stands
     * (`pushSettingsCopy.foot`).
     */
    foot: { home: ": a count on Home and an update to the news list." },
    failed: "We couldn’t save that. Try again.", // toast, role alert
  },
  /**
   * Home's What's new and its lead story (plan PR 6; `Home-States.dc.html`, `Feed-Kinds.dc.html`). Placeholders for
   * `/copy-review`. Money arrives formatted (`formatCents`); this module formats no numbers but counts.
   */
  home: {
    /** The section's mono head, drawn uppercase by CSS. */
    head: "What’s new",
    /** The head's count of unseen items, lowercase by CSS. */
    newCount: (newCount: number) => `· ${newCount} new`,
    /** The head's right link, to Settings, wherever the reader has chosen (What's new empty handoff, DRAFT for
     *  `/copy-review`). */
    choose: "Choose notifications",
    /** Day labels, only when the shown list holds both. "Earlier" rather than the board's "Earlier this week": the feed keeps fourteen days. */
    today: "Today",
    earlier: "Earlier",
    /**
     * Upcoming drops (drop alerts, `design_handoff_the99_drop_alerts`): the group's label, the row's sale lines and its
     * kicker age slot. DRAFT, for `/copy-review`. Clocks and days arrive formatted (`drop-lines.ts`); no countdown.
     */
    upcoming: "Upcoming drops",
    drop: {
      /** The kicker's age slot, in place of how long ago. */
      age: { inDays: (dayCount: number) => `in ${dayCount} days`, tomorrow: "tomorrow", today: "today", queueOpen: "pre-queue open", live: "on sale now" },
      /** `day` is `Mon Nov 16`; `clock` is `12 p.m.` plus `your time` or the store's label. */
      sale: (day: string, clock: string) => `On sale ${day}, ${clock}`,
      saleDayOnly: (day: string) => `On sale ${day}, time to be announced`,
      saleSince: (clock: string) => `On sale since ${clock}`,
      /** `at` is `at 11 a.m.` or, on another day than the sale's, `Tue at 12 a.m.`; a clock in the store's zone carries its label. */
      queueOpens: (queueOpensAt: string) => `Pre-queue opens ${queueOpensAt}`,
      queueOpened: (queueOpenedAt: string) => `Pre-queue opened ${queueOpenedAt}`,
      yourTime: "your time",
      /** The mono line. */
      store: "US store",
      storeClock: (clock: string) => `${clock} on the US store`,
    },
    /** The footer, past five: what is not shown, and the press that shows it in place. */
    more: (moreCount: number) => `${moreCount} more`,
    showAll: (itemCount: number) => `Show all ${itemCount}`,
    /** Kinds on, nothing in the window: the bold lead, then a tease of two of the kinds that are on (`quietTease`). */
    quietLead: "Nothing new right now.",
    /** With every kind off, after the offer's ✕ or from Settings (small items 6, item 6): why the box is empty. Drafts for
     *  `/copy-review`. */
    offLead: "Nothing will show here.",
    offRest: "Every kind of news is off.",
    /**
     * The quiet box's one line under the lead (What's new empty handoff, B): two kinds on, never all of them. Drafts for
     * `/copy-review`. The phrases come from `tease`, picked in `TEASE_ORDER` (`whats-new.tsx`).
     */
    quietTease: (phrases: readonly string[]) => `We’ll tell you here when ${phrases.join(" or ")}.`,
    /** Each kind as the quiet line teases it, after "when". Drafts for `/copy-review`. */
    tease: {
      release: "a set with Commander decks comes out",
      "new-set": "a new set comes out",
      "new-precon": "a precon drops",
      "secret-lair": "a Secret Lair drop is announced",
      "commander-decklists": "Commander decklists go up",
      "wizards-news": "Wizards has news",
      lore: "a new Card of the week is out",
      "price-drop": "a wishlist card gets cheaper",
      "trade-match": "a friend has a spare you want",
      "spare-request": "a friend asks for your spare",
      "spare-share": friendShareCopy.feed.tease,
      trade: tradeCopy.feed.tease,
      combo: "you can make a new combo",
    } satisfies Record<FeedKind, string>,
    /**
     * Each kind as the offer line names it, mid-sentence (announcements G1): its own inline form, never a lowercased
     * Settings name, which would print "secret lair". The three Wizards kinds keep their capitals; every other entry is what lowercasing gave.
     */
    quietName: {
      release: "releases",
      "new-set": "new sets",
      "new-precon": "new precons",
      "secret-lair": "Secret Lair drops",
      "commander-decklists": "Commander decklists",
      "wizards-news": "Wizards news",
      lore: "Card of the week",
      "price-drop": "price drops on your wishlist",
      "trade-match": "trade matches",
      "spare-request": "friends asking for your spares",
      "spare-share": friendShareCopy.feed.quietName,
      trade: tradeCopy.feed.quietName,
      combo: "combos you can make",
    } satisfies Record<FeedKind, string>,
    /**
     * The offer line while the reader has never chosen: at the foot of What's new's rows (announcements call 3,
     * `Offer.dc.html`), and with nothing in the window under the quiet line, or alone with no kind on (small items 5,
     * `Offer-Empty`; it replaces the retired opt-in panel). Placeholders for `/copy-review`. Closed: the bold `lead`, then
     * `rest`, with Pick ▾ and a ✕. Opened: the bold `lead`, then `openRest`, over the shipped boxes (`news.kinds`), `save`
     * and `foot`.
     */
    offer: {
      lead: "Pick what else you want to hear about.",
      /**
       * The kinds this reader can still pick, by their quiet names, never a kind they cannot get (wishlist or friends
       * off): the first three, then "and more" past three. The board's "New sets, price drops, trade matches, and more." is
       * this with all of them on.
       */
      rest: (names: readonly string[]) => {
        const shown = names.slice(0, 3);
        const head = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(", ")}${names.length > 3 ? ", " : names.length === 3 ? ", and " : " and "}${shown.at(-1)}`;
        const line = names.length > 3 ? `${head}, and more.` : `${head}.`;
        return line.charAt(0).toUpperCase() + line.slice(1);
      },
      openRest: "You can change it in Settings.",
      /** The press that opens the boxes in place; a ▾ follows it, unspoken. */
      pick: "Pick",
      /** The ✕: it saves an empty choice (`feed_offer_closed_at`) and sticks, kinds on or not (small items 6, item 6).
       *  Draft for `/copy-review`. */
      closeAria: "Hide this for good",
      /** The boxes' save (handoff call 7, as shipped). */
      save: "Show these",
    },
    /** The mono kicker naming each kind. */
    kicker: {
      release: "Release",
      "new-set": "New set",
      "new-precon": "New precon",
      "secret-lair": "Secret Lair",
      "commander-decklists": "Commander decklists",
      "wizards-news": "Wizards news",
      lore: "Card of the week",
      "price-drop": "Price drop",
      "trade-match": "Trade match",
      "spare-request": "Spare request",
      "spare-share": friendShareCopy.feed.kicker,
      trade: tradeCopy.feed.kicker,
      combo: "Combo",
    } satisfies Record<FeedKind, string>,
    /** Each kind's one title. */
    title: {
      newSet: (set: string) => `${set} is out`,
      newPrecon: (precon: string) => `${precon} precon is out`,
      priceDrop: (card: string) => `${card} is cheaper`,
      tradeMatch: tradeMatchTitle,
      /** Several matches from one friend on one day (Q1): `Colin has spares of 4 cards you want`. */
      tradeMatchRolled: tradeMatchRolledTitle,
      /** Also the title of the same ask on `/friends`' Waiting on you. */
      spareRequest: spareRequestTitle,
      /** An offer to the reader (You have it): the same row and lead, turned around. */
      spareOffer: spareOfferTitle,
      combo: (firstCardName: string, secondCardName: string) => `${firstCardName} + ${secondCardName}`,
    },
    /** Each kind's one line. */
    line: {
      newSet: (cardCount: number) => `${cardCount} cards.`,
      /**
       * New cards for your decks: the set's size, then how many suit the reader's decks. One deck is named; past one,
       * counted. DRAFT for `/copy-review`. `286 cards, 4 for Ashen Banner Parade.` / `286 cards, 8 for 2 of your decks.`
       */
      newSetFits: (setSize: number | null, fitCount: number, decks: readonly string[]) => {
        const who = decks.length === 1 ? decks[0] : `${decks.length} of your decks`;
        return setSize ? `${setSize} cards, ${fitCount} for ${who}.` : `${fitCount} cards for ${who}.`;
      },
      newPrecon: (owned: number, cardCount: number) => `You own ${owned} of its ${cardCount} cards.`,
      /** Follows the struck old price and the new one, both formatted. */
      priceDrop: "at the cheapest printing.",
      /** A precon at or under its alert. Few copies are said, since they can sell before the news is read. */
      preconAlert: (alert: string, quantity: number | null) => `Your alert was for ${alert}.${quantity !== null && quantity < 5 ? ` Only ${quantity} for sale.` : ""}`,
      /** The same line for a wishlist entry that names a printing; `printing` is `SLD 2125` (`wishlistPrintingLabel`). */
      priceDropAt: (printing: string) => `at ${printing}.`,
      tradeMatch: "It’s on your wishlist.",
      /**
       * A rolled row's line (Q1): two cards by name, then how many more. `Sai, Ghalta, and 2 more. On your wishlist.`;
       * two in all, `Miku and Captain America. On your wishlist.` `names` is the cards the catalog still holds, newest first.
       */
      tradeMatchRolled: (names: readonly string[], cardCount: number) => {
        const shown = names.slice(0, 2);
        const more = cardCount - shown.length;
        const list = shown.length === 0 ? "" : more > 0 ? `${shown.join(", ")}${shown.length > 1 ? "," : ""} and ${more} more. ` : `${shown.join(" and ")}. `;
        return `${list}On your wishlist.`;
      },
      spareRequest: "Answer in Friends.",
      spareOffer: "Answer in Friends.",
      /** Source-neutral: an upload, a hand add and a bought card all complete a pair. */
      combo: (added: string) => `You added ${added}.`,
      /** The lead of the combo sheet the feed opens on its own (small items 12 PR 3b); the second sentence is a DRAFT for `/copy-review`. */
      comboSheet: (added: string) => `You added ${added}. You own both halves now.`,
      /** A Commander decklists post's mono count of lists out, under its summary (board `Row-States` §5). */
      listsSoFar: (listCount: number, totalListCount: number) => `${listCount} of ${totalListCount} ${totalListCount === 1 ? "list" : "lists"} so far`,
      /** One list is just "1 list": "All 1 lists" read as a defect. */
      listsAll: (listCount: number) => (listCount === 1 ? "1 list" : `All ${listCount} lists`),
    },
    /** The press, ending `›` where drawn as a link. */
    press: {
      newSet: "See the set",
      /** New cards for your decks: the row's main press, to the set filtered to them; See the set becomes the quiet one. */
      newSetFits: "Cards for your decks",
      newPrecon: "Open in Precons",
      /** Card of the week (Lore handoff H1). */
      lore: "Read the story",
      /** Set release (R9). */
      release: "See the release",
      /** The card on Mana Pool, in a new tab (Hugh, 2026-10-27). Its own words, shorter than card details' link out; the
       *  link-out icon and the spoken new-tab suffix are `FeedPress`'s, as `ExternalLink` draws them. */
      priceDrop: storeCopy.feedBuy(STORE_INFO.manapool),
      tradeMatch: seeSpares,
      /** With spare requests on, the press opens that card's spares sheet with Ask (signature card call 9). */
      tradeMatchAsk: askFriend,
      combo: "See the combo",
      /** A new-combo item's second press: the Collection's combos view, that pair tagged NEW (quick filters PR 5). */
      combosView: "See your combos",
      /** A Secret Lair or Wizards news post, on magic.wizards.com in a new tab (the link-out icon and the spoken suffix are `FeedPress`'s). */
      readOnWizards: "Read on Wizards",
      /** A Commander decklists post, the same way; beside See the lists, it is the row's quieter press. */
      readPost: "Read the post",
      /** A Commander decklists post's in-app press, the row's main one: the post's set on Precons (Announcements UI 6b). */
      seeLists: "See the lists",
      /** An answer to the reader's own spare request: opens that one request over Home (small items item 3). */
      answer: "Your request",
      /** You have it R2: the friend's answer to the reader's OFFER opens that offer over Home (board `Sheet`). */
      offerAnswer: "Your offer",
    },
    /** The kicker of an answer to the reader's own spare request (spare requests handoff, board `Asker-States`). */
    answerKicker: "Your request",
    /** You have it R2: the kicker of the friend's answer to the reader's offer (it read `Your request` before). */
    offerAnswerKicker: "Your offer",
    /** The kicker of an offer to the reader (You have it), as Waiting on you's row names it. */
    offerKicker: "Spare offer",
    /**
     * The ✕ on a What's new item, its lead story and a Waiting on you row (Hugh's ruling 2026-10-27): it hides the item
     * for good and answers nothing. Placeholders for `/copy-review`.
     */
    dismiss: {
      aria: (title: string | PersonParts) => personText`Hide “${title}”`,
      failed: "We couldn’t hide that. Try again.", // toast, role alert
    },
    /**
     * Clear all of What's new (clear-all handoff, R1): the foot's press, its accessible name, the receipt's toast
     * (role status, with Undo) and the failure's (role alert). `cleared` counts what was cleared, not what was drawn.
     */
    clearAll: {
      label: "Clear all",
      aria: "Clear all of What’s new",
      cleared: (itemCount: number) => `Cleared ${itemCount} from What’s new.`,
      undo: "Undo",
      failed: "We couldn’t clear those. Try again.",
      /** Undo's own refusal (not drawn in the handoff): the items stay cleared, so it says what did not happen. */
      undoFailed: "We couldn’t undo that. Try again.",
    },
  },
  /**
   * The Announcements archive, `/announcements` (small items 11, item 3; board `Archive`). Copy-reviewed (apply pass). The sub line is computed from the stored posts, never a drawn figure (the board's "Jan 2023" was a
   * placeholder: the oldest stored post is from 2015).
   */
  archive: {
    /** The entry in What's new's foot on Home; a `›` follows it, unspoken. */
    entry: "Past announcements",
    title: "Announcements",
    back: "Home",
    sub: (itemCount: number, since: number | null) => (since === null ? `${itemCount} ${itemCount === 1 ? "post" : "posts"} from Wizards` : `${itemCount} ${itemCount === 1 ? "post" : "posts"} from Wizards since ${since}`),
    kindsAria: "Kind",
    /** The kind switch: short names at a phone, the kinds' own names from `md`. */
    segments: {
      all: { short: "All", long: "All" },
      "secret-lair": { short: "Secret Lair", long: "Secret Lair" },
      "commander-decklists": { short: "Decklists", long: "Commander decklists" },
      "wizards-news": { short: "News", long: "Wizards news" },
    },
    /** The label beside the month jump at a phone, where the list's order is not otherwise said. */
    newestFirst: "newest first",
    jump: { open: (label: string) => `${label}, jump to a month`, title: "Jump to a month", close: "Close" },
    /** A month head: the month, then how many posts it holds under the chosen kind. */
    monthCount: (itemCount: number) => `· ${itemCount}`,
    /** The foot: how many are drawn of how many there are, then the press that loads the next thirty. */
    shown: (shownCount: number, totalCount: number) => `${shownCount} of ${totalCount}`,
    older: "Show older",
    /** A kind with no post in the month the reader is parked on, naming both; the press to the nearest month that has one carries the rest. */
    empty: (kind: string, month: string) => `No ${kind} in ${month}.`,
    emptyKind: { all: "posts", "secret-lair": "Secret Lair posts", "commander-decklists": "Commander decklists", "wizards-news": "Wizards news" },
    emptyGo: (month: string) => `Go to ${month}`,
    /** A load that failed: under the rows already loaded, and in the box when the first load failed. */
    failedOlder: "We couldn’t load older posts.",
    failedFirst: "We couldn’t load announcements.",
    retry: "Try again",
    loading: "Loading older posts",
  },
  /** First-run Home's last checklist row, to Settings (`.frw.new`). */
  firstRun: {
    title: "Choose your notifications",
    line: "New sets, price drops, friends’ spares. Optional notices that show up once you turn them on.",
  },
} as const;
