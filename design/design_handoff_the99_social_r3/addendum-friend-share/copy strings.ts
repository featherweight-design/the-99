// Share my spares with a friend (Social R3 addendum, 2026-11-28, R2b approved). Proposal for /copy-review.
// Names are ThirdPartyName, drawn with personText / PersonText. Curly quotes as drawn.
export const friendShareCopy = {
  /** The friend's page, under the head (T1). The visible label carries no name (R2b); the spoken one does. */
  box: {
    label: "Share my spares",
    aria: (name: string) => `Share my spares with ${name}`,
    /** T2: the faint line, only when it says something. */
    on: (name: string) => `${name} can see them, ask for one and offer a trade.`,
    podCovers: (name: string, pods: string) => `${name} already sees them through ${pods}.`,
    podToo: (name: string, pods: string) => `${name} also sees them through ${pods}.`,
    /** T3: an open ask, in --accent-text with the diamond. */
    asked: (name: string, ago: string) => `${name} asked to see them · ${ago}`,
  },
  /** Friend › Spares (E). Replaces socialCopy.friend.spares.noneTitle / noneBody. */
  empty: {
    downTitle: (name: string) => `${name}’s spares are face down`,
    downBody: (name: string) =>
      `${name} hasn’t shared them with you yet. Once they do, you’ll see every card they have spare, and can ask for one or offer a trade.`,
    ask: (name: string) => `Ask ${name} to share`,
    askNote: (name: string) => `${name} gets one notification. You can ask once every 14 days.`,
    askedBody: (name: string, date: string) => `You asked ${name} to share on ${date}. When they turn it on, their spares show here.`,
    asked: "✓ Asked",
    askAgain: (date: string) => `You can ask again on ${date}.`,
    /** E4: the shipped emptyTitle stays; the body names the direct share. */
    openBody: (name: string) => `${name} shares with you. When they have a copy no deck of theirs is asking for, it shows here.`,
    /** E5: the tab's line. The pods-only form stays socialCopy.friend.spares.line. */
    lineDirect: "Shared with you.",
    lineDirectAndPods: (pods: string) => `Shared with you and ${pods}.`,
  },
  /** Settings › Spares (W). Replaces settingsCopy offeredTo / offeredNone. */
  whoSees: {
    head: "Who sees them",
    count: (n: number, direct: number, pod: number, pods: string) =>
      `${n} friends see your spares: ${direct} directly, ${pod} through ${pods}.`,
    bandDirect: (n: number) => `Directly · ${n}`,
    bandPods: (n: number) => `Through your pods · ${n}`,
    directly: "Directly",
    /** Joined to pod names with " · " when shared both ways. */
    asked: (ago: string) => `Asked to see them · ${ago}`,
    showAll: (n: number) => `Show all ${n}`,
    showFewer: "Show fewer",
    foot: "You choose on each pod, and on each friend’s page.",
    friends: "Friends ›",
    noneTitle: "Nobody sees your spares yet.",
    noneBody: "Share them with a pod in Friends, or with one friend from their page.",
  },
  /** The feed and push (A). */
  feed: {
    kindName: "Friends asking to see your spares",
    kicker: "Spares ask",
    title: (name: string) => `${name} asks to see your spares`,
    line: (name: string) => `One share lets ${name} see them, ask for one and offer a trade.`,
    press: "Share my spares",
    pressAria: (name: string) => `Share my spares with ${name}`,
    receiptTitle: (name: string) => `You share your spares with ${name}`,
    receiptLine: (name: string) => `${name} can see them now. Change it on ${name}’s page ›`,
    pushBody: (name: string) => `Share them from ${name}’s page.`,
    /** A6: the asker told. Same kind and toggle. */
    grantedTitle: (name: string) => `${name} shared their spares with you`,
    grantedLine: (name: string, spares: number, wanted: number) =>
      `${name} has ${spares} spares. ${wanted} are on your wishlist.`,
    grantedPress: (name: string) => `See ${name}’s spares ›`,
  },
};
