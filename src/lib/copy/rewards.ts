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
  /** The toast: a cheer, then what the credit is for. */
  cheer: {
    tools: "Hat trick!",
    scan: "Nice scan!",
    friend: "Friend added!",
    tracker: "Good game!",
    trade: "Good trade!",
    feedback: "Thank you!",
    week: "Well played!",
  } satisfies Record<Discovery | "week", string>,
  cheerMany: "Look at you go!",
  /** The last of the six just landed. */
  cheerAll: "All six earned!",
  landedFor: {
    tools: "You earned 1 credit for trying three smart tools.",
    scan: "You earned 1 credit for scanning your first cards.",
    friend: "You earned 1 credit for adding a friend.",
    tracker: "You earned 1 credit for saving a tracked game.",
    trade: "You earned 1 credit for finishing a trade.",
    feedback: "You earned 1 credit for telling us what you think.",
    week: "You earned this week’s extra credit.",
  } satisfies Record<Discovery | "week", string>,
  landedMany: (creditCount: number) => `You earned ${credits(creditCount)} for things you’ve already done.`,
  progress: (earned: number, total: number) => `${earned} of ${total}`,
  progressAria: (earned: number, total: number) => `${earned} of ${total} one-time credits earned`,
  see: "See credits",
} as const;
