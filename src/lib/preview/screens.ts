// The admin's preview screens (`/preview/screens`): which there are, and the states each can be opened in. Data only, so the
// list, the bar and the page that draws a screen (`components/preview/draw-screen.tsx`) agree on what exists.
import type { previewScreensCopy } from "../copy/preview-screens";

type ScreenName = keyof typeof previewScreensCopy.screens;
type StateName = keyof typeof previewScreensCopy.states;
export type GroupName = keyof typeof previewScreensCopy.groups;

/** A screen this page draws from sample data: its states, the first of which it opens on. `signUp`: it also differs once anyone can join. */
type Drawn = { states: readonly StateName[]; signUp?: true };

export const DRAWN = {
  signIn: { signUp: true, states: ["email", "badEmail", "googleRefused", "password", "wrongPassword", "paused", "cantUse", "code", "wrongCode", "reset", "newPassword", "shortPassword", "newDevice"] },
  joinFriend: { signUp: true, states: ["email", "badEmail", "tooManyEmails", "sendingPaused", "code", "wrongCode", "expiredCode", "confirmed", "haveAccount", "expired", "ended"] },
  joinStore: { signUp: true, states: ["email", "code", "confirmed", "haveAccount", "full", "revoked", "listed", "launched"] },
  signUpInvite: { signUp: true, states: ["make", "shortPassword", "dead"] },
  inviteOnly: { states: ["page"] },
  friendLinkOut: { signUp: true, states: ["invites", "noInvites"] },
  friendLinkIn: { states: ["sent", "sentAgain", "withdrawn", "both", "friends", "self", "failed", "limited", "ended"] },
  publicBox: { signUp: true, states: ["page"] },
  homeNew: { states: ["page"] },
  homeNoDecks: { states: ["page"] },
  collectionEmpty: { states: ["page"] },
  commandersEmpty: { states: ["ranked", "discover", "hidden"] },
  decksEmpty: { states: ["noDecks", "folder", "unfiled"] },
  setsEmpty: { states: ["page"] },
  historyEmpty: { states: ["page"] },
  wishlistEmpty: { states: ["withFriends", "noFriends"] },
  shoppingEmpty: { states: ["page"] },
  friendsEmpty: { states: ["page"] },
  commandersNoMatch: { states: ["filters", "search", "discoverSearch", "freeOnly", "allHidden"] },
  collectionNoMatch: { states: ["search"] },
  shoppingByFriend: { states: ["withFriends", "noFriends", "failed"] },
  welcome: { states: ["held", "partly", "expiring", "usedUp"] },
  signature: { states: ["page"] },
  install: { states: ["iphoneSafari", "iphoneChrome", "iphoneFirefox"] },
  checkIn: { states: ["page"] },
  guidedNote: { states: ["page"] },
  credits: { states: ["free", "pack", "plan", "planEnding", "planPastDue", "buyingPaused", "cancelled", "added", "readFailed"] },
  crash: { states: ["inApp", "wholeApp"] },
  notFound: { states: ["inApp", "publicPage"] },
  offline: { states: ["page"] },
  unsubscribe: { states: ["done", "broken"] },
} as const satisfies Partial<Record<ScreenName, Drawn>>;

export type DrawnScreen = keyof typeof DRAWN;
/** `signIn:password`: one screen in one state, which `drawScreen` switches on, so a state with no drawing does not type-check. */
export type Moment = { [S in DrawnScreen]: `${S}:${(typeof DRAWN)[S]["states"][number]}` }[DrawnScreen];

/** A screen that has a page of its own already: its states are addresses there. */
const LINKED = {
  openSignUp: [["email", "/preview/sign-up?step=email"], ["code", "/preview/sign-up?step=code"], ["nameStep", "/preview/sign-up?step=name"]],
  openHome: [["page", "/preview/landing?sign-up=open"]],
  release: [["announced", "/release/nau/preview?stage=announced"], ["day0", "/release/nau/preview?stage=day0"], ["day14", "/release/nau/preview?stage=day14"]],
  tours: [["home", "/?tour=1"], ["collection", "/collection?tour=1"], ["friends", "/friends?tour=1"]],
  testerNote: [["page", "/?preview=tester-note"]],
} as const satisfies Partial<Record<ScreenName, readonly (readonly [StateName, string])[]>>;

export const GROUPS: readonly { name: GroupName; screens: readonly (DrawnScreen | keyof typeof LINKED)[] }[] = [
  { name: "flagged", screens: ["openSignUp", "openHome", "release"] },
  { name: "signedOut", screens: ["signIn", "joinFriend", "joinStore", "signUpInvite", "inviteOnly", "friendLinkOut", "friendLinkIn", "publicBox"] },
  { name: "empty", screens: ["homeNew", "homeNoDecks", "collectionEmpty", "commandersEmpty", "decksEmpty", "setsEmpty", "historyEmpty", "wishlistEmpty", "shoppingEmpty", "friendsEmpty"] },
  { name: "lists", screens: ["commandersNoMatch", "collectionNoMatch", "shoppingByFriend"] },
  { name: "once", screens: ["tours", "testerNote", "welcome", "signature", "install", "checkIn", "guidedNote"] },
  { name: "credits", screens: ["credits"] },
  { name: "errors", screens: ["crash", "notFound", "offline", "unsubscribe"] },
];

export const SCREENS_PATH = "/preview/screens";
export const isDrawn = (screen: string): screen is DrawnScreen => Object.hasOwn(DRAWN, screen);
export const differsOnceOpen = (screen: DrawnScreen): boolean => "signUp" in DRAWN[screen];

/** A drawn screen's address. The first state and invite-only are the defaults, so they are left out. */
export function screenHref(screen: DrawnScreen, state: string, open: boolean): string {
  const query = new URLSearchParams();
  if (state !== DRAWN[screen].states[0]) query.set("state", state);
  if (open && differsOnceOpen(screen)) query.set("sign-up", "open");
  const search = query.toString();
  return `${SCREENS_PATH}/${screen}${search ? `?${search}` : ""}`;
}

/** The state an address asks for, or the screen's first for none or one it does not have. */
export function stateOf(screen: DrawnScreen, asked: unknown): StateName {
  const states: readonly StateName[] = DRAWN[screen].states;
  return states.find((s) => s === asked) ?? states[0];
}

export const momentOf = (screen: DrawnScreen, state: StateName) => `${screen}:${state}` as Moment;

/** Every state of a screen on the list, with its address. */
export function linksOf(screen: DrawnScreen | keyof typeof LINKED): { state: StateName; href: string }[] {
  if (isDrawn(screen)) return DRAWN[screen].states.map((state) => ({ state, href: screenHref(screen, state, false) }));
  return LINKED[screen].map(([state, href]) => ({ state, href }));
}
