/**
 * The core action events (engagement tracking, PR 1): what a signed-in reader does with the product, for funnels and
 * retention in PostHog. The single home of the event names and each property's closed set. No property is typed
 * `string`, so no card name, deck name, query, reader name or Clerk id can ride along (`engagement-events.test.ts`
 * fails the build on one). Sent by `captureEngagement` (`posthog.ts`) from the browser, after the server action
 * answered ok; the identity is what `identifyReader` already set, and no new one is added.
 */
import { THEMES, type ThemeKey } from "../theme/themes";

export const DECK_CREATED_SOURCE = ["scratch", "free", "precon", "import", "archidekt", "guided"] as const;
export const DECK_CARD_ADDED_VIA = ["search", "suggestion", "combo"] as const;
export const COLLECTION_IMPORTED_VIA = ["csv", "sync"] as const;
/** How many cards an import carried, bucketed: the exact count is never sent. */
export const IMPORT_SIZE_BUCKET = ["1_to_10", "11_to_100", "101_to_1000", "1001_plus"] as const;
export const importSizeBucket = (n: number): (typeof IMPORT_SIZE_BUCKET)[number] =>
  n <= 10 ? "1_to_10" : n <= 100 ? "11_to_100" : n <= 1000 ? "101_to_1000" : "1001_plus";
export const UPGRADE_APPLIED_KIND = ["precon"] as const;
/** What a purchase was: the kind only, never an amount, a balance, a plan name or a Stripe id. */
export const CREDITS_BOUGHT_KIND = ["plan", "pack"] as const;
/** Which offer a checkout was started for (the kind only, as `credits_bought`): never an amount, a plan name or a Stripe id. */
export const CHECKOUT_STARTED_KIND = ["plan", "pack"] as const;
/** Which store a shopping link-out went to, and which control sent it: the store's registry id, never a link, a card or a deck. */
export const SHOPPING_LINKOUT_STORE = ["manapool", "tcgplayer", "cardkingdom"] as const;
export const SHOPPING_LINKOUT_VIA = ["cart", "deck_strip", "paste", "precon"] as const;
/** How the install ask was shown: the browser's own prompt, or an iPhone browser's how-to sheet. */
export const PWA_INSTALL_SHOWN_HOW = ["native", "ios_sheet"] as const;
/** How an install was seen to land: the browser's accept (or `appinstalled`), or the first launch of the installed app (the only signal an iPhone gives). */
export const PWA_INSTALL_ACCEPTED_HOW = ["native", "first_launch"] as const;
/** Where a recommendation run rendered. One surface today; a closed set so a new one is added here, never typed free. */
export const RECOMMENDATION_RUN_SURFACE = ["choose"] as const;

/** Where a tracker game was started from: the Home card, its Resume button, a deck, the app shortcut, a Rule 0 table, or the address typed (`direct` also catches an unknown value, an addition to the handoff's set). `deck` and `shortcut` are reserved for the ?deck= link and the manifest shortcut (PR D); only `home` is linked today. */
export const TRACKER_START_FROM = ["home", "resume", "deck", "shortcut", "table", "direct"] as const;
/** How many seats are friends or guests at a started game, bucketed: a quick table holds at most five besides the reader. */
export const TRACKER_SEAT_BUCKET = ["0", "1", "2", "3", "4_plus"] as const;
export const trackerSeatBucket = (n: number): (typeof TRACKER_SEAT_BUCKET)[number] => (n >= 4 ? "4_plus" : (String(n) as "0" | "1" | "2" | "3"));
/** Whether a finished game could be logged to a deck: one of its seats carries a deck. */
export const TRACKER_FINISH_LOGGED = ["yes", "no"] as const;

/** How a scanned card reached the list: Auto adds at once (`fast`), Normal waits for the reader's pick (`normal`). */
export const CARD_SCAN_MODE = ["fast", "normal"] as const;
/** Which collection control a reader first used: the search box, or one filter. Never what they typed or picked. */
export const COLLECTION_FILTER_CONTROL = ["search", "color", "type", "set", "availability", "quick"] as const;

/**
 * Set release (handoff C29): every release's main-set code, the route key in `RELEASES` (`lib/releases/records.ts`).
 * A closed set kept by hand, because the records type their codes as `string`; `engagement-events.test.ts` fails the
 * build when a record is added without its code here.
 */
export const RELEASE_CODE = ["nau"] as const;
export type ReleaseCode = (typeof RELEASE_CODE)[number];
export const releaseCode = (code: string): ReleaseCode | null => (RELEASE_CODE as readonly string[]).includes(code) ? (code as ReleaseCode) : null;
/** Which of the release page's two days drew: release day (fits by colour) or from EDHREC's take-over (about day 14). */
export const RELEASE_STAGE = ["day0", "day14"] as const;
/** Which rule filled the deck box a reader left from: the colour rule, or EDHREC's new-cards picks. */
export const RELEASE_DECK_FIT = ["colours", "edhrec"] as const;
/** Which release surface the reader closed: Home's release card or What's new row ✕ (not Clear all), or the takeover's ✕ or Esc (never its *See the release*). */
export const RELEASE_DISMISSED_FROM = ["home", "takeover"] as const;

/**
 * The features with no event of their own, for one question: which of them do readers use? One name each, never which deck,
 * card, trade or friend. `suggestions` and `proposed_cuts` are a run started, `deck_notes` a note added, `pod` a pod created, `trade` is an offer sent, changed or answered; `friend_accept` an invite or a request accepted.
 */
export const FEATURE_USED = [
  "suggestions", "proposed_cuts", "overview", "analysis", "mana_trade", "top_off", "sample_hand", "maybeboard", "card_tags",
  "tokens", "deck_notes", "deck_update", "deck_export", "public_link", "cards_export", "trade", "spare_ask", "spare_offer",
  "pod", "friend_accept", "wishlist_sync", "push_on", "problem_report",
] as const;
/** How a Guided build ended while its reader watched: a full deck, one a few cards short, or a failed run. */
export const GUIDED_OUTCOME = ["done", "short", "failed"] as const;

/** Every theme in the registry, by key, so a new theme is counted from the day it ships. */
export const THEME_KEY: readonly ThemeKey[] = THEMES.map((t) => t.key);
/** Whether this browser holds a theme choice. `no` is the default theme, never picked. */
export const THEME_CHOSEN = ["yes", "no"] as const;
/** Where a theme was picked: the account menu or the first-run tour. The public landing's switch sends nothing (`check:public-reads` keeps analytics out of it); its choice shows in `theme_in_use` once that visitor signs in. */
export const THEME_PICKED_VIA = ["menu", "tour"] as const;

export type EngagementEvents = {
  deck_created: { source: (typeof DECK_CREATED_SOURCE)[number] };
  deck_card_added: { via: (typeof DECK_CARD_ADDED_VIA)[number] };
  deck_game_logged: Record<never, never>;
  collection_imported: { via: (typeof COLLECTION_IMPORTED_VIA)[number]; size: (typeof IMPORT_SIZE_BUCKET)[number] };
  wishlist_added: Record<never, never>;
  upgrade_applied: { kind: (typeof UPGRADE_APPLIED_KIND)[number] };
  friend_invite_created: Record<never, never>;
  credits_bought: { kind: (typeof CREDITS_BOUGHT_KIND)[number] };
  recommendation_run: { surface: (typeof RECOMMENDATION_RUN_SURFACE)[number] };
  tracker_start: { from: (typeof TRACKER_START_FROM)[number]; friends: (typeof TRACKER_SEAT_BUCKET)[number]; guests: (typeof TRACKER_SEAT_BUCKET)[number] };
  tracker_finish: { logged: (typeof TRACKER_FINISH_LOGGED)[number] };
  // Free-to-paid steps. Question: where do free players meet the offer, and where do they drop? The credits modal's
  // opening is already `welcome_where_opened` (tool-events.ts, closed set of surfaces); these are the steps after it.
  /** Buy pressed and Stripe's Checkout URL handed back (the action answered ok), before the browser leaves. Against `credits_bought`, it is the drop between pressing Buy and paying. */
  checkout_started: { kind: (typeof CHECKOUT_STARTED_KIND)[number] };
  /** The return from Stripe's Checkout with `?checkout=cancelled`: the reader closed it unpaid. */
  checkout_abandoned: Record<never, never>;
  // Shopping. Question: does the cart lead to purchases?
  /** The all-decks shopping list (`/decks/shopping`) drew. */
  shopping_list_opened: Record<never, never>;
  /** A link-out to a store was pressed: which store, and from the cart, a deck's Shopping strip, or a store's paste row. */
  shopping_linkout: { store: (typeof SHOPPING_LINKOUT_STORE)[number]; via: (typeof SHOPPING_LINKOUT_VIA)[number] };
  // PWA. Question: how many readers install?
  /** The install ask was pressed and showed the browser's prompt or the iPhone how-to sheet. */
  pwa_install_shown: { how: (typeof PWA_INSTALL_SHOWN_HOW)[number] };
  /** The install landed: the browser reported accepted, or the installed app launched for the first time on this account. */
  pwa_install_accepted: { how: (typeof PWA_INSTALL_ACCEPTED_HOW)[number] };
  // Behavior events, PR 2 (collection side). Each names the question it answers.
  // Question: where do uploads die? Preview shown vs. `collection_imported` (the confirm) vs. this Cancel.
  csv_preview_shown: Record<never, never>;
  csv_abandoned: Record<never, never>;
  // Question: do players use the scanner? Started, then a card landed on the list, vs. the search add below.
  card_scan_started: Record<never, never>;
  card_scan_added: { mode: (typeof CARD_SCAN_MODE)[number] };
  // Question: how many sessions add by search instead of the scanner (adoption, once per session, not volume)? Distinct from `deck_card_added` (decks only).
  card_manual_added: Record<never, never>;
  // Question: do players search or filter their collection at all, and with which control first?
  collection_filter_used: { control: (typeof COLLECTION_FILTER_CONTROL)[number] };
  // Set release (C29). Question: does the release reach readers, and does it send them into their decks?
  /** The release page drew for a reader (never on the admin preview). */
  release_viewed: { code: ReleaseCode; stage: (typeof RELEASE_STAGE)[number] };
  /** A deck box's Consider or *N more in the set* link was pressed. */
  release_deck_open: { fit: (typeof RELEASE_DECK_FIT)[number] };
  /** A new commander's Build around was pressed (from day 14). */
  release_build_around: Record<never, never>;
  /** The reader closed a release surface without going in. */
  release_dismissed: { from: (typeof RELEASE_DISMISSED_FROM)[number] };
  // Question: which features do readers use? Sent once the action answered ok (a sample hand is client-only: at its press).
  feature_used: { feature: (typeof FEATURE_USED)[number] };
  // Question: how do Guided builds end? One a run, a retry's own run included, and only for a run its reader waited out.
  guided_finished: { outcome: (typeof GUIDED_OUTCOME)[number] };
  // Themes. Question: which themes do readers keep, and is a new one worth drawing?
  /** The theme a signed-in reader's page wears when the app loads: what they keep, where `theme_picked` is what they try. */
  theme_in_use: { theme: ThemeKey; chosen: (typeof THEME_CHOSEN)[number] };
  /** A theme was put on from a picker. An arrow key puts on each theme it steps to, so this counts themes tried. */
  theme_picked: { theme: ThemeKey; via: (typeof THEME_PICKED_VIA)[number] };
};

/** Each event's closed sets, property by property: what the guard test checks a built event against. */
export const ENGAGEMENT_EVENT_VALUES: { [E in keyof EngagementEvents]: { [P in keyof EngagementEvents[E]]: readonly EngagementEvents[E][P][] } } = {
  deck_created: { source: DECK_CREATED_SOURCE },
  deck_card_added: { via: DECK_CARD_ADDED_VIA },
  deck_game_logged: {},
  collection_imported: { via: COLLECTION_IMPORTED_VIA, size: IMPORT_SIZE_BUCKET },
  wishlist_added: {},
  upgrade_applied: { kind: UPGRADE_APPLIED_KIND },
  friend_invite_created: {},
  credits_bought: { kind: CREDITS_BOUGHT_KIND },
  recommendation_run: { surface: RECOMMENDATION_RUN_SURFACE },
  tracker_start: { from: TRACKER_START_FROM, friends: TRACKER_SEAT_BUCKET, guests: TRACKER_SEAT_BUCKET },
  tracker_finish: { logged: TRACKER_FINISH_LOGGED },
  checkout_started: { kind: CHECKOUT_STARTED_KIND },
  checkout_abandoned: {},
  shopping_list_opened: {},
  shopping_linkout: { store: SHOPPING_LINKOUT_STORE, via: SHOPPING_LINKOUT_VIA },
  pwa_install_shown: { how: PWA_INSTALL_SHOWN_HOW },
  pwa_install_accepted: { how: PWA_INSTALL_ACCEPTED_HOW },
  csv_preview_shown: {},
  csv_abandoned: {},
  card_scan_started: {},
  card_scan_added: { mode: CARD_SCAN_MODE },
  card_manual_added: {},
  collection_filter_used: { control: COLLECTION_FILTER_CONTROL },
  release_viewed: { code: RELEASE_CODE, stage: RELEASE_STAGE },
  release_deck_open: { fit: RELEASE_DECK_FIT },
  release_build_around: {},
  release_dismissed: { from: RELEASE_DISMISSED_FROM },
  feature_used: { feature: FEATURE_USED },
  guided_finished: { outcome: GUIDED_OUTCOME },
  theme_in_use: { theme: THEME_KEY, chosen: THEME_CHOSEN },
  theme_picked: { theme: THEME_KEY, via: THEME_PICKED_VIA },
};

/**
 * Sends per event name (per feature for `feature_used`, per theme for `theme_picked`) per reader session, the cap that bounds PostHog volume whatever the traffic. One for every
 * event except adds, which a reader makes in runs.
 */
export const ENGAGEMENT_SEND_CEILING: { [E in keyof EngagementEvents]: number } = {
  deck_created: 1,
  deck_card_added: 3,
  deck_game_logged: 1,
  collection_imported: 1,
  wishlist_added: 1,
  upgrade_applied: 1,
  friend_invite_created: 1,
  credits_bought: 1,
  recommendation_run: 1,
  // A night's games run in a row, so a few sends per session; the cap still bounds the volume.
  tracker_start: 3,
  tracker_finish: 3,
  checkout_started: 2,
  checkout_abandoned: 1,
  shopping_list_opened: 1,
  // A reader may shop at one store from several controls: a few sends, still bounded.
  shopping_linkout: 3,
  pwa_install_shown: 1,
  pwa_install_accepted: 1,
  // A reader may look at a second file after cancelling the first.
  csv_preview_shown: 2,
  csv_abandoned: 1,
  card_scan_started: 1,
  // Adoption, not volume: the first two scanned cards of a session, so a reader who tries both modes shows up in both.
  card_scan_added: 2,
  card_manual_added: 1,
  // "First used in a session": the first control only.
  collection_filter_used: 1,
  // A reader may open the release page again in a session (from Home, then the set page): a couple of sends.
  release_viewed: 2,
  // A reader may open a few of their decks from the page.
  release_deck_open: 3,
  release_build_around: 2,
  // Home's card and the takeover are separate surfaces: one each.
  release_dismissed: 2,
  // Once a session for EACH feature (`engagementCeilingKey`): adoption, not volume.
  feature_used: 1,
  // Two of EACH outcome: failures come first in a chain of retries, and must not use up the send of the build that worked.
  guided_finished: 2,
  theme_in_use: 1,
  // One for EACH theme: a reader trying several shows up once in each.
  theme_picked: 1,
};

/** What a ceiling counts: the event's name, plus the feature for `feature_used`, the outcome for `guided_finished` and the theme for `theme_picked`, so one never uses up another's send. */
export function engagementCeilingKey<E extends keyof EngagementEvents>(name: E, props: EngagementEvents[E]): string {
  if (name === "feature_used") return `${name}:${(props as EngagementEvents["feature_used"]).feature}`;
  if (name === "guided_finished") return `${name}:${(props as EngagementEvents["guided_finished"]).outcome}`;
  if (name === "theme_picked") return `${name}:${(props as EngagementEvents["theme_picked"]).theme}`;
  return name;
}
