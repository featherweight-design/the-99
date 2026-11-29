// Share my spares with a friend (Social R3 addendum, handoff `design/design_handoff_the99_social_r3/addendum-friend-share/`).
// A2 carries the feed kind's words only: the box, the empty states and Settings' Who sees them arrive with PRs B to D.
// A friend is a name on Home (`ThirdPartyName`, drawn as parts) and a plain string in a push, as `tradeCopy` takes one.
import { personText, type PersonParts, type ThirdPartyName } from "../person-name/brand";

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

export const friendShareCopy = {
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
    /** The asker's item: the friend shared, after an open ask (A6). */
    grantedTitle,
    grantedPress: (friend: ThirdPartyName) => personText`See ${friend}’s spares ›`,
    /** The push body under `title`: where the share is made. */
    pushBody: (friend: string) => `Share them from ${friend}’s page.`,
    /** The push body under `grantedTitle`. */
    grantedPushBody: "See them in Friends.",
  },
};
