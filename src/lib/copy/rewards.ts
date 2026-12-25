// Reward credits: the list on Home and on /credits, and the toast when one lands. Counts arrive as arguments. The rule is
// `src/lib/rewards/rule.ts`; the switch is `REWARD_CREDITS_ENABLED`.

import type { Discovery } from "../rewards/rule";

const credits = (creditCount: number) => `${creditCount} credit${creditCount === 1 ? "" : "s"}`;

export const rewardsCopy = {
  head: "Earn free credits",
  /** Beside the head, in mono. */
  count: (earned: number, total: number) => `· ${earned} of ${total}`,
  sub: "1 credit each, the first time. They never expire.",
  hide: "Hide",
  hideAria: "Hide Earn free credits. It stays on Credits.",
  rows: {
    tools: "Try three smart tools",
    scan: "Scan cards with your camera",
    friend: "Add a friend",
    tracker: "Save a life tracker game",
    trade: "Trade with a friend",
    feedback: "Tell us what you think",
  } satisfies Record<Discovery, string>,
  toolsSoFar: (tried: number, needed: number) => `${tried} of ${needed} so far`,
  plus: "+1",
  earned: "Earned",
  week: "Every week",
  weekRow: "Log a game or finish a trade",
  weekDone: "Earned this week",
  /** The toast: how many landed, then what for. */
  landed: (creditCount: number) => `You earned ${credits(creditCount)}`,
  landedFor: {
    tools: "Tried three smart tools",
    scan: "Scanned your first cards",
    friend: "Added a friend",
    tracker: "Saved a tracked game",
    trade: "Finished a trade",
    feedback: "Thanks for the feedback",
    week: "This week’s credit",
  } satisfies Record<Discovery | "week", string>,
  landedMany: "You’d already done these",
  see: "See credits",
} as const;
