// What each of the admin's preview screens draws (`lib/preview/screens.ts` lists them): the app's own component, handed the
// sample data that puts it in the state asked for. A state listed there with no case here does not type-check.
import type { ReactNode } from "react";
import NotFound from "../../app/not-found";
import OfflinePage from "../../app/offline/page";
import { previewLaunchEmailAction } from "../../app/preview/landing/actions";
import { discoveryCopy } from "../../lib/copy/commander-discovery";
import { commandersCopy } from "../../lib/copy/commanders";
import { packOffers } from "../../lib/copy/credits-page";
import { joinCopy, signInCopy } from "../../lib/copy/join";
import { waitPhrase } from "../../lib/copy/wait-phrase";
import { historyReachesBack } from "../../lib/collection/history-view";
import { historyShipDate } from "../../lib/collection/history-ship";
import { writtenForYou } from "../../lib/discovery/showcase";
import { buildCreditsModel, type AllowanceFacts } from "../../lib/payments/page-model";
import type { PlanSubscriptionFacts } from "../../lib/payments/plan-card-rule";
import { welcomeSheet, type WelcomeFacts } from "../../lib/payments/welcome-sheet";
import type { Moment } from "../../lib/preview/screens";
import { PREVIEW_FRIEND } from "../../lib/social/preview-people";
import { CollectionZero } from "../collection/collection-zero";
import { HistoryList } from "../collection/history-list";
import { AllHiddenEmpty } from "../commanders/all-hidden-empty";
import { HiddenList } from "../commanders/hidden-list";
import { NoCardsEmpty } from "../commanders/no-cards-empty";
import { CreditsView, type ReturnProp } from "../credits/credits-view";
import { CreditsReadFailed } from "../credits/read-failed";
import { CartView } from "../decks/cart/cart-view";
import { DecksZero } from "../decks/decks-zero";
import { CrashWordmark } from "../feedback/crash-wordmark";
import { FirstRunChecklist } from "../home/first-run";
import { HomeDecksZero } from "../home/home-decks-zero";
import { SignatureStrip } from "../home/signature-ask";
import { JoinFlow, type JoinPreview, type JoinStart } from "../join/join-flow";
import { FLYER_MAIN } from "../join/newcomer-column";
import { PublicNotFound } from "../public/not-found";
import { SignedOutBlock } from "../public/signed-out-block";
import { SignInFlow, type SignInPreview } from "../sign-in/sign-in-flow";
import { InviteOnly } from "../sign-up/invite-only";
import { SignUpFlow, type SignUpPreview } from "../sign-up/sign-up-flow";
import { LinkLanding, LinkLandingSignedOut, type LinkLandingState } from "../social/link-landing";
import { UnsubscribeView } from "../unsubscribe/unsubscribe-view";
import { WelcomeStrip } from "../welcome/welcome-strip";
import { WishlistView } from "../wishlist/wishlist-view";
import {
  CheckInPreview, HeldByFriend, HeldCrash, HeldDiscoverSearch, HeldFilters, HeldFolder, HeldFree, HeldFriends, HeldGuidedNote, HeldNoCards, HeldSearch, HeldSets,
  HeldUnfiled, InstallPreview,
} from "./held-screens";
import { PreviewStage } from "./preview-stage";

const EMAIL = "you@example.com";
const TOKEN = "preview";
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

/** The signed-out pages' own frame, a `div`: inside the shell a `<main>` is already drawn. */
const Newcomer = ({ children }: { children: ReactNode }) => <div className={FLYER_MAIN}>{children}</div>;
const Column = ({ children }: { children: ReactNode }) => <div className="mx-auto w-full max-w-[720px] px-[16px] py-[24px] md:px-[34px]">{children}</div>;

const signIn = (open: boolean, preview: SignInPreview) => <Newcomer><SignInFlow open={open} preview={preview} /></Newcomer>;
const signUp = (open: boolean, preview: SignUpPreview) => <Newcomer><SignUpFlow ticket={TOKEN} open={open} preview={preview} /></Newcomer>;
const friend = (open: boolean, kind: JoinStart["kind"], preview: JoinPreview = {}) => {
  const sender = PREVIEW_FRIEND;
  const start: JoinStart =
    kind === "email" ? { kind, sender }
      : kind === "code" ? { kind, sender, email: EMAIL, resendWaitMs: 60_000, expired: false }
        : kind === "proven" ? { kind, sender, email: EMAIL }
          : { kind };
  return <Newcomer><JoinFlow token={TOKEN} start={start} open={open} preview={preview} /></Newcomer>;
};
const store = (open: boolean, step: NonNullable<JoinPreview["step"]>) => (
  <Newcomer>
    <JoinFlow
      flyer token={TOKEN} open={open} preview={{ step, email: step === "email" ? "" : EMAIL }}
      start={step === "code" ? { kind: "code", email: EMAIL, resendWaitMs: 60_000, expired: false } : step === "proven" ? { kind: "proven", email: EMAIL } : step === "email" ? { kind: "email" } : { kind: "launched" }}
    />
  </Newcomer>
);
const linkIn = (preview: LinkLandingState) => <LinkLanding token={TOKEN} owner={PREVIEW_FRIEND} initial="friends" sentAt={null} friendsSince={inDays(-40).toISOString()} preview={preview} />;
const linkOut = (open: boolean, outOfInvites: boolean) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-[16px] px-[24px] py-[28px] md:flex-row md:gap-[56px]">
    <LinkLandingSignedOut token={TOKEN} owner={PREVIEW_FRIEND} outOfInvites={outOfInvites} open={open} />
  </div>
);

const welcome = (lot: WelcomeFacts["lot"], left: number, days: number) => {
  const sheet = welcomeSheet({ written: writtenForYou(true).rows, cards: 1840, decks: 4, groups: [] });
  return <Column><WelcomeStrip facts={{ lot, units: 10, left, days, expiresAtMs: inDays(days).getTime(), teaser: false, free: 1 }} sheet={sheet} place="dashboard" preview /></Column>;
};

const FREE: AllowanceFacts = { used: 0, limit: 1, nextAt: null };
const plan = (state: Partial<PlanSubscriptionFacts> & { days: number }): PlanSubscriptionFacts => ({ status: state.status ?? "active", cancelAtPeriodEnd: state.cancelAtPeriodEnd ?? false, currentPeriodEnd: inDays(state.days) });
const credits = (input: { allowance?: Partial<AllowanceFacts>; subscription?: PlanSubscriptionFacts; blocked?: boolean; ret?: ReturnProp } = {}) => {
  const built = buildCreditsModel({ switchOn: true, allowance: { ...FREE, ...input.allowance }, history: [], offers: packOffers(), subscription: input.subscription ?? null, blocked: input.blocked });
  return built.sees ? <CreditsView model={built.model} ret={input.ret ?? null} /> : null;
};

function draw(moment: Moment, open: boolean): ReactNode {
  switch (moment) {
    case "signIn:email": return signIn(open, { screen: "email", email: "" });
    case "signIn:badEmail": return signIn(open, { screen: "email", email: "you@", line: joinCopy.notAnEmail });
    case "signIn:googleRefused": return <Newcomer><SignInFlow open={open} googleRefused preview={{ screen: "email", email: "" }} /></Newcomer>;
    case "signIn:password": return signIn(open, { screen: "password", email: EMAIL });
    case "signIn:wrongPassword": return signIn(open, { screen: "password", email: EMAIL, line: signInCopy.wrong });
    case "signIn:paused": return signIn(open, { screen: "password", email: EMAIL, line: signInCopy.pausedNoWait });
    case "signIn:cantUse": return signIn(open, { screen: "password", email: EMAIL, line: signInCopy.cantUse, cantUse: true });
    case "signIn:code": return signIn(open, { screen: "code", email: EMAIL });
    case "signIn:wrongCode": return signIn(open, { screen: "code", email: EMAIL, line: joinCopy.codeWrong });
    case "signIn:reset": return signIn(open, { screen: "reset", email: EMAIL });
    case "signIn:newPassword": return signIn(open, { screen: "newPassword", email: EMAIL });
    case "signIn:shortPassword": return signIn(open, { screen: "newPassword", email: EMAIL, line: signInCopy.tooShort });
    case "signIn:newDevice": return signIn(open, { screen: "mfa", email: EMAIL });

    case "joinFriend:email": return friend(open, "email");
    case "joinFriend:badEmail": return friend(open, "email", { email: "you@", line: joinCopy.notAnEmail });
    case "joinFriend:tooManyEmails": return friend(open, "email", { email: EMAIL, line: joinCopy.limited(waitPhrase(20 * 60_000)) });
    case "joinFriend:sendingPaused": return friend(open, "email", { email: EMAIL, line: joinCopy.capped });
    case "joinFriend:code": return friend(open, "code");
    case "joinFriend:wrongCode": return friend(open, "code", { line: joinCopy.codeWrong });
    case "joinFriend:expiredCode": return friend(open, "code", { line: joinCopy.codeExpired });
    case "joinFriend:confirmed": return friend(open, "proven");
    case "joinFriend:haveAccount": return friend(open, "proven", { step: "account" });
    case "joinFriend:expired": return friend(open, "expired");
    case "joinFriend:ended": return friend(open, "ended");

    case "joinStore:email": return store(open, "email");
    case "joinStore:code": return store(open, "code");
    case "joinStore:confirmed": return store(open, "proven");
    case "joinStore:haveAccount": return store(open, "account");
    case "joinStore:full": return store(open, "full");
    case "joinStore:revoked": return store(open, "revoked");
    case "joinStore:listed": return store(open, "listed");
    case "joinStore:launched": return store(open, "launched");

    case "signUpInvite:make": return signUp(open, { screen: "make", email: EMAIL });
    case "signUpInvite:shortPassword": return signUp(open, { screen: "make", email: EMAIL, line: signInCopy.tooShort });
    case "signUpInvite:dead": return signUp(open, { screen: "refused", email: "" });
    case "inviteOnly:page": return <InviteOnly launchAction={previewLaunchEmailAction} />;

    case "friendLinkOut:invites": return linkOut(open, false);
    case "friendLinkOut:noInvites": return linkOut(open, true);
    case "friendLinkIn:sent": return linkIn({ kind: "sent", again: null });
    case "friendLinkIn:sentAgain": return linkIn({ kind: "sent", again: inDays(-3).toISOString() });
    case "friendLinkIn:withdrawn": return linkIn({ kind: "withdrawn" });
    case "friendLinkIn:both": return linkIn({ kind: "both" });
    case "friendLinkIn:friends": return linkIn({ kind: "friends" });
    case "friendLinkIn:self": return linkIn({ kind: "self" });
    case "friendLinkIn:failed": return linkIn({ kind: "failed" });
    case "friendLinkIn:limited": return linkIn({ kind: "limited" });
    case "friendLinkIn:ended": return linkIn({ kind: "ended" });
    case "publicBox:page": return <Column><SignedOutBlock launchAction={previewLaunchEmailAction} open={open ? { welcome: 10 } : null} /></Column>;

    case "homeNew:page": return <FirstRunChecklist store="manapool" news commandersPlace friends={{ friends: [], links: [], now: new Date().toISOString() }} />;
    case "homeNoDecks:page": return <Column><HomeDecksZero /></Column>;
    case "collectionEmpty:page": return <CollectionZero />;
    case "commandersEmpty:ranked": return <NoCardsEmpty copy={commandersCopy.noCards} />;
    case "commandersEmpty:discover": return <NoCardsEmpty copy={discoveryCopy.noCards} />;
    case "commandersEmpty:hidden": return <HiddenList rows={[]} />;
    case "decksEmpty:noDecks": return <DecksZero buildable={38} cards={1840} />;
    case "decksEmpty:folder": return <HeldFolder />;
    case "decksEmpty:unfiled": return <HeldUnfiled />;
    case "setsEmpty:page": return <div className="mx-auto w-full max-w-[900px] px-[16px] py-[20px] md:px-[34px] md:py-[28px]"><HeldSets /></div>;
    case "historyEmpty:page": {
      const nowMs = Date.now();
      const ship = historyShipDate();
      return <HistoryList initial={[]} nextBefore={null} nowMs={nowMs} reachesBack={historyReachesBack(ship, nowMs)} ship={ship} timeZone={null} />;
    }
    case "wishlistEmpty:withFriends": return <WishlistView tiles={[]} notices={[]} hasFriend />;
    case "wishlistEmpty:noFriends": return <WishlistView tiles={[]} notices={[]} hasFriend={false} />;
    case "shoppingEmpty:page": return <CartView cart={{ totalDecks: 4, decks: [], lines: [], priced: true, newestAsOf: null, holders: [] }} provenance={null} />;
    case "friendsEmpty:page": return <HeldFriends nowMs={Date.now()} />;

    case "commandersNoMatch:filters": return <HeldFilters />;
    case "commandersNoMatch:search": return <HeldSearch />;
    case "commandersNoMatch:discoverSearch": return <HeldDiscoverSearch />;
    case "commandersNoMatch:freeOnly": return <HeldFree />;
    case "commandersNoMatch:allHidden": return <AllHiddenEmpty lane="owned" hidden={6} hiddenHref="/commanders/hidden" />;
    case "collectionNoMatch:search": return <HeldNoCards />;
    case "shoppingByFriend:withFriends": return <HeldByFriend kind="none" />;
    case "shoppingByFriend:noFriends": return <HeldByFriend kind="noFriends" />;
    case "shoppingByFriend:failed": return <HeldByFriend kind="failed" />;

    case "welcome:held": return welcome("held", 10, 21);
    case "welcome:partly": return welcome("partly", 6, 14);
    case "welcome:expiring": return welcome("expiring", 4, 2);
    case "welcome:usedUp": return welcome("usedUp", 0, 14);
    case "signature:page": return <Column><SignatureStrip name="You" /></Column>;
    case "install:iphoneSafari": return <InstallPreview browser="safari" />;
    case "install:iphoneChrome": return <InstallPreview browser="chrome" />;
    case "install:iphoneFirefox": return <InstallPreview browser="firefox" />;
    case "checkIn:page": return <CheckInPreview />;
    case "guidedNote:page": return <HeldGuidedNote />;

    case "credits:free": return credits();
    case "credits:pack": return credits({ allowance: { pack: 24 } });
    case "credits:plan": return credits({ allowance: { plan: 31 }, subscription: plan({ days: 19 }) });
    case "credits:planEnding": return credits({ allowance: { plan: 12, planExpiresAt: inDays(6), planExpiring: 12 }, subscription: plan({ days: 6, cancelAtPeriodEnd: true }) });
    case "credits:planPastDue": return credits({ allowance: { plan: 12 }, subscription: plan({ days: 6, status: "past_due" }) });
    case "credits:buyingPaused": return credits({ allowance: { pack: 8 }, blocked: true });
    case "credits:cancelled": return credits({ ret: { kind: "cancelled" } });
    case "credits:added": return credits({ allowance: { pack: 25 }, ret: { kind: "done", sessionId: TOKEN, initial: { kind: "added", units: 25 } } });
    case "credits:readFailed": return <CreditsReadFailed />;

    case "crash:inApp": return <HeldCrash boundary="page" />;
    case "crash:wholeApp": return <><CrashWordmark /><HeldCrash boundary="root" /></>;
    case "notFound:inApp": return <NotFound />;
    case "notFound:publicPage": return <PublicNotFound />;
    case "offline:page": return <OfflinePage />;
    case "unsubscribe:done": return <UnsubscribeView outcome="done" />;
    case "unsubscribe:broken": return <UnsubscribeView outcome="broken" />;
  }
}

/** A dialog covers the page and keeps its own presses (it closes, and the check-in form's preview steps through, saving nothing); every other screen is held still. */
export function drawScreen(moment: Moment, open: boolean): ReactNode {
  const drawn = draw(moment, open);
  return moment.startsWith("install:") || moment.startsWith("checkIn:") ? drawn : <PreviewStage>{drawn}</PreviewStage>;
}
