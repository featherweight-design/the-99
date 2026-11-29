// Share my spares with a friend (Social R3 addendum, handoff `design/design_handoff_the99_social_r3/addendum-friend-share/`).
// A2 carried the feed kind's words; B the box on the friend's page, the Spares tab's empty states and its line (taken from
// the handoff's `copy strings.ts` after /copy-review); D Settings' Who sees them.
// A friend is a name on Home (`ThirdPartyName`, drawn as parts) and a plain string in a push, as `tradeCopy` takes one.
import { joinNames, listNames, personText, type PersonParts, type ThirdPartyName } from "../person-name/brand";

function askTitle(friend: string): string;
function askTitle(friend: ThirdPartyName): PersonParts;
function askTitle(friend: string | ThirdPartyName): string | PersonParts;
function askTitle(friend: string | ThirdPartyName): string | PersonParts {
  return typeof friend === "string" ? `${friend} asks to see your spares` : personText`${friend} asks to see your spares`;
}

function grantedTitle(friend: string): string;
function grantedTitle(friend: ThirdPartyName): PersonParts;
function grantedTitle(friend: string | ThirdPartyName): string | PersonParts;
function grantedTitle(friend: string | ThirdPartyName): string | PersonParts {
  return typeof friend === "string" ? `${friend} shared their spares with you` : personText`${friend} shared their spares with you`;
}

type Name = string | ThirdPartyName;

export const friendShareCopy = {
  /** The box under a friend's head (T1 to T3), on every tab. */
  box: {
    label: "Share my spares",
    /** The checkbox's spoken name. */
    aria: (name: Name) => personText`Share my spares with ${name}`,
    /** T2, on. */
    on: (name: Name) => personText`${name} can see them, ask for one and offer a trade.`,
    /** T2, off while one of the reader's pods shares with them. */
    podCovers: (name: Name, pods: readonly ThirdPartyName[]) => personText`${name} already sees them through ${listNames(pods)}.`,
    /** T2, on while a pod shares too. */
    podToo: (name: Name, pods: readonly ThirdPartyName[]) => personText`${name} also sees them through ${listNames(pods)}.`,
    /** T3: the friend's open ask, with how long ago (`ago`). */
    asked: (name: Name, ago: string) => personText`${name} asked to see them · ${ago}`,
    ago: (days: number) => (days <= 0 ? "today" : days === 1 ? "1 day ago" : `${days} days ago`),
    /** A failed save: the pod card's toast, without its noun (there is no pod here). The box returns to its last state. */
    failed: "We couldn’t change that. Try again.",
  },
  /** Friend › Spares, empty (E2 to E4), and the tab's line (E5). */
  empty: {
    downTitle: (name: Name) => personText`${name}’s spares are face down`,
    downBody: (name: Name) => personText`${name} hasn’t shared them with you yet. Once they do, you’ll see every card they have spare, and can ask for one or offer a trade.`,
    /** Four words against the three-word button cap: the name is the point (copy-review KEEP). */
    ask: (name: Name) => personText`Ask ${name} to share`,
    askNote: (name: Name) => personText`${name} gets one notification. You can ask once every 14 days.`,
    askedBody: (name: Name, date: string) => personText`You asked ${name} to share on ${date}. When they turn it on, their spares show here.`,
    /** The held press; its check is an aria-hidden glyph beside it, never read out. */
    asked: "Asked",
    askAgain: (date: string) => `You can ask again on ${date}.`,
    openBody: (name: Name) => personText`${name} shares with you. When they have a copy no deck of theirs is asking for, it shows here.`,
    /** The ask's failure toast. */
    failed: "We couldn’t send that. Try again.",
    /** E5: the line under the strip, naming each road the share takes. Null when it reaches the reader by none: never a "Shared with ." with no name. */
    line: (direct: boolean, pods: readonly ThirdPartyName[]) =>
      direct ? personText`Shared with ${listNames(["you", ...pods])}.` : pods.length > 0 ? personText`Shared with ${listNames(pods)}.` : null,
  },
  /** Settings › Spares › Who sees them (W1 to W4): every friend who sees the reader's spares, and how. Pointers, never switches. */
  whoSees: {
    head: "Who sees them",
    /**
     * W1's count line, naming the split. The singular reads "1 friend sees"; a road with nobody on it is left out; past
     * three pods the pods are counted, not listed (copy-review). Null with nobody on either road.
     */
    count: (direct: number, pod: number, pods: readonly ThirdPartyName[]): PersonParts | null => {
      const n = direct + pod;
      if (n === 0) return null;
      const who = n === 1 ? "1 friend sees your spares" : `${n} friends see your spares`;
      const through = pods.length > 3 ? `your ${pods.length} pods` : listNames(pods);
      if (pod === 0) return [`${who} directly.`];
      if (direct === 0) return personText`${who} through ${through}.`;
      return personText`${who}: ${direct} directly, ${pod} through ${through}.`;
    },
    bandDirect: (n: number) => `Directly · ${n}`,
    bandPods: (n: number) => `Through your pods · ${n}`,
    /** A row's line: `Directly`, the pods, or both joined with " · ". */
    line: (direct: boolean, pods: readonly ThirdPartyName[]) => joinNames(direct ? ["Directly", ...pods] : pods, " · "),
    /** An open ask's line, under the asker's name; `ago` as "2 days ago". */
    asked: (ago: string | null) => (ago === null ? "Asked to see them · just now" : `Asked to see them · ${ago}`),
    showAll: (n: number) => `Show all ${n}`,
    showFewer: "Show fewer",
    foot: "You choose on each pod, and on each friend’s page.",
    friends: "Friends",
    friendsAria: "Choose who sees your spares in Friends",
    noneTitle: "Nobody sees your spares yet.",
    noneBody: "Share them with a pod in Friends, or with one friend from their page.",
  },
  feed: {
    /** Settings' News row: one checkbox for the ask and the asker told (the handoff's A6). */
    settings: { name: "Friends asking to see your spares", line: "A friend asks to see your spares, or shares theirs after you ask." },
    kicker: "Spares ask",
    /** The offer line's and Settings' mid-sentence forms. */
    tease: "a friend asks to see your spares",
    quietName: "friends asking to see your spares",
    /** The sharer's item: a friend asks. */
    title: askTitle,
    line: (friend: ThirdPartyName) => personText`One share lets ${friend} see them, ask for one and offer a trade.`,
    press: "Share my spares",
    pressAria: (friend: ThirdPartyName) => personText`Share my spares with ${friend}`,
    /** The row once shared, from the row or the friend's page (N2): the line, then the link to the box. */
    receiptTitle: (friend: ThirdPartyName) => personText`You share your spares with ${friend}`,
    receiptLine: (friend: ThirdPartyName) => personText`${friend} can see them now.`,
    receiptLink: (friend: ThirdPartyName) => personText`Change it on ${friend}’s page ›`,
    /** The asker's item's kicker (N6): no longer an ask. */
    grantedKicker: "Spares",
    /** The asker's item's line, counted when Home is read (G6). Nothing on the wishlist: the count alone. */
    grantedLine: (friend: ThirdPartyName, spares: number, wanted: number) =>
      spares === 0
        ? personText`${friend} has no spares right now.`
        : personText`${friend} has ${spares === 1 ? "1 spare" : `${spares} spares`}.${wanted === 0 ? "" : wanted === 1 ? " 1 is on your wishlist." : ` ${wanted} are on your wishlist.`}`,
    /** The asker's item: the friend shared, after an open ask (A6). */
    grantedTitle,
    grantedPress: (friend: ThirdPartyName) => personText`See ${friend}’s spares ›`,
    /** The push body under `title`: where the share is made. */
    pushBody: (friend: string) => `Share them from ${friend}’s page.`,
    /** The push body under `grantedTitle`. */
    grantedPushBody: "See them in Friends.",
  },
};
