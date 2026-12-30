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
import { FEED_KINDS } from "../../lib/feed/kinds";
import { historyReachesBack } from "../../lib/collection/history-view";
import { historyShipDate } from "../../lib/collection/history-ship";
import { writtenForYou } from "../../lib/discovery/showcase";
import { buildCreditsModel, type AllowanceFacts } from "../../lib/payments/page-model";
import type { PlanSubscriptionFacts } from "../../lib/payments/plan-card-rule";
import { welcomeSheet, type WelcomeFacts } from "../../lib/payments/welcome-sheet";
import { WEEKLY_FREE_CREDITS } from "../../lib/model/allowance-rule";
import type { NewsPostId } from "../../lib/copy/news-posts";
import { ALL_POSTS, newsHref } from "../../lib/news/posts";
import type { Yours } from "../../lib/news/yours";
import type { RewardsState } from "../../lib/rewards/rule";
import type { DrawnScreen, Moment, StateOf } from "../../lib/preview/screens";
import { PREVIEW_DECK, PREVIEW_FRIEND, PREVIEW_POD, previewClosedTable, previewGamesToLog, previewOpenTable, previewTrades } from "../../lib/social/preview-people";
import { CollectionZero } from "../collection/collection-zero";
import { HistoryList } from "../collection/history-list";
import { AllHiddenEmpty } from "../commanders/all-hidden-empty";
import { DegradedBanner } from "../commanders/degraded-banner";
import { NoDecksBanner } from "../commanders/discovery-empty";
import { HiddenList } from "../commanders/hidden-list";
import { NoCardsEmpty } from "../commanders/no-cards-empty";
import { CreditsView, type ReturnProp } from "../credits/credits-view";
import { CreditsReadFailed } from "../credits/read-failed";
import type { BandTiming } from "../credits/return-band";
import { CartView } from "../decks/cart/cart-view";
import { DecksZero } from "../decks/decks-zero";
import { PreconsDown } from "../decks/precons/precons-down";
import { CrashWordmark } from "../feedback/crash-wordmark";
import { FeatureLead } from "../home/feature-lead";
import { FirstRunChecklist } from "../home/first-run";
import { HomeDecksZero } from "../home/home-decks-zero";
import { HomeTrackerCard } from "../home/home-tracker-card";
import { SignatureRow, SignatureStrip } from "../home/signature-ask";
import { JoinFlow, type JoinPreview, type JoinStart } from "../join/join-flow";
import { FLYER_MAIN } from "../join/newcomer-column";
import { NewsLog } from "../news/news-log";
import { NewsPostPage } from "../news/news-page";
import { NewsRow } from "../news/news-row";
import { PublicNotFound } from "../public/not-found";
import { HomeRewards } from "../rewards/home-rewards";
import { HomeLogCard } from "../rule-zero/home-log-card";
import { HomeTableCard } from "../rule-zero/home-table-card";
import { TableClosed } from "../rule-zero/table-closed";
import { SignedOutBlock } from "../public/signed-out-block";
import { SignInFlow, type SignInPreview } from "../sign-in/sign-in-flow";
import { InviteOnly } from "../sign-up/invite-only";
import { SignUpFlow, type SignUpPreview } from "../sign-up/sign-up-flow";
import { LinkEnded, LinkLanding, LinkLandingSignedOut, type LinkLandingState } from "../social/link-landing";
import { UnsubscribeView } from "../unsubscribe/unsubscribe-view";
import { WelcomeStrip } from "../welcome/welcome-strip";
import { WishlistView } from "../wishlist/wishlist-view";
import {
  CheckInPreview, HeldByFriend, HeldFloor, HeldCrash, HeldDiscoverSearch, HeldFilters, HeldFolder, HeldFree, HeldFriends, HeldGuidedNote, HeldNoCards, HeldSearch, HeldSets,
  HeldUnfiled, InstallPreview,
} from "./held-screens";
import { CodeEmail, InviteEmail, LaunchEmail, ReportEmail } from "./draw-emails";
import { HeldInvite, HeldSetup, HeldResult, HeldShares, HeldTrades } from "./held-friends";
import { HeldImportDeck, HeldImportFile, HeldScanner } from "./held-importing";
import { HeldCreditLines, HeldCreditRefusals, HeldDelete, HeldPushSteps, HeldReport, HeldRewardToast, HeldTips } from "./held-notices";
import { HeldFindDeck } from "./held-find-deck";
import { HeldChoose, HeldDeckTools, HeldGuided, HeldPreconUpgrade, HeldSuggested } from "./held-tools";
import { HeldStackGuide } from "./held-stack-guide";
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

const strip = (lot: WelcomeFacts["lot"], left: number, days: number, place: "dashboard" | "first-run", teaser = false, weekly = false) => {
  const sheet = welcomeSheet({ written: writtenForYou(true).rows, cards: 1840, decks: 4, groups: [] });
  return <WelcomeStrip facts={{ lot, units: 10, left, days, expiresAtMs: inDays(days).getTime(), teaser, free: weekly ? WEEKLY_FREE_CREDITS : 1, weekly }} sheet={sheet} place={place} preview />;
};
const welcome = (lot: WelcomeFacts["lot"], left: number, days: number, teaser = false, weekly = false) => <Column>{strip(lot, left, days, "dashboard", teaser, weekly)}</Column>;

/** A day between reads, so a band that waits on checkout stays as it is drawn and never asks the server. */
const STILL: BandTiming = { fastMs: DAY, slowMs: DAY, slowAfterMs: DAY };
const FREE: AllowanceFacts = { used: 0, limit: 1, nextAt: null };
const plan = (state: Partial<PlanSubscriptionFacts> & { days: number }): PlanSubscriptionFacts => ({ status: state.status ?? "active", cancelAtPeriodEnd: state.cancelAtPeriodEnd ?? false, currentPeriodEnd: inDays(state.days) });
const credits = (input: { allowance?: Partial<AllowanceFacts>; subscription?: PlanSubscriptionFacts; blocked?: boolean; ret?: ReturnProp; timing?: BandTiming; rewards?: RewardsState } = {}) => {
  const built = buildCreditsModel({ switchOn: true, allowance: { ...FREE, ...input.allowance }, history: [], offers: packOffers(), subscription: input.subscription ?? null, blocked: input.blocked });
  return built.sees ? <CreditsView model={built.model} ret={input.ret ?? null} timing={input.timing} rewards={input.rewards} /> : null;
};

const REWARDS: Record<StateOf<"rewards">, RewardsState> = {
  started: { done: ["friend", "feedback"], toolsTried: 1, weekDone: false },
  almost: { done: ["scan", "tracker", "feedback", "friend", "tools"], toolsTried: 3, weekDone: true },
};

const NEWEST = ALL_POSTS[0];
const POST_OF: Record<StateOf<"newPosts">, NewsPostId> = {
  postRules: "rules", postStrategies: "strategies", postYours: "strategies", postLore: "lore", postWins: "wins", postGuided: "guided",
  postTrades: "trades", postTracker: "tracker", postChanges: "changes", postScan: "scan",
};
const SAMPLE_YOURS: Yours = { deckId: TOKEN, deck: PREVIEW_DECK, commander: "Muldrotha, the Gravetide", art: NEWEST.art, count: 3, href: "/commanders" };

type AreaProps<S extends DrawnScreen> = { state: StateOf<S>; nowMs: number };
/** The screens one component draws every state of, so a state is a prop to it. */
const AREAS = {
  inviteEmail: ({ state }: AreaProps<"inviteEmail">) => <InviteEmail state={state} />,
  codeEmail: () => <CodeEmail />,
  launchEmail: ({ state }: AreaProps<"launchEmail">) => <LaunchEmail state={state} />,
  reportEmail: () => <ReportEmail />,
  importFile: ({ state }: AreaProps<"importFile">) => <HeldImportFile state={state} />,
  importDeck: ({ state }: AreaProps<"importDeck">) => <HeldImportDeck state={state} />,
  scanner: ({ state }: AreaProps<"scanner">) => <HeldScanner state={state} />,
  helpMeChoose: (p: AreaProps<"helpMeChoose">) => <HeldChoose {...p} />,
  guidedBuild: (p: AreaProps<"guidedBuild">) => <HeldGuided {...p} />,
  preconUpgrade: (p: AreaProps<"preconUpgrade">) => <HeldPreconUpgrade {...p} />,
  suggestedChanges: ({ state }: AreaProps<"suggestedChanges">) => <HeldSuggested state={state} />,
  deckTools: ({ state }: AreaProps<"deckTools">) => <HeldDeckTools state={state} />,
  findADeck: ({ state }: AreaProps<"findADeck">) => <HeldFindDeck state={state} />,
  friendSpares: (p: AreaProps<"friendSpares">) => <HeldShares {...p} friend={PREVIEW_FRIEND} />,
  trades: (p: AreaProps<"trades">) => <HeldTrades {...p} rows={previewTrades(p.nowMs)} />,
  inviteSomeone: ({ state }: AreaProps<"inviteSomeone">) => <HeldInvite state={state} />,
  ruleZeroSetup: ({ state }: AreaProps<"ruleZeroSetup">) => <HeldSetup state={state} podName={PREVIEW_POD} />,
  tableClosed: ({ state, nowMs }: AreaProps<"tableClosed">) => <TableClosed closed={previewClosedTable(state, nowMs)} />,
  homeGameNight: ({ state, nowMs }: AreaProps<"homeGameNight">) => (
    <Column>{state === "gamesToLog" ? <HomeLogCard games={previewGamesToLog(nowMs)} now={new Date(nowMs)} /> : <HomeTableCard table={previewOpenTable(state, nowMs)} now={new Date(nowMs)} />}</Column>
  ),
  stackGuide: (p: AreaProps<"stackGuide">) => <HeldStackGuide {...p} />,
  gameOver: (p: AreaProps<"gameOver">) => <HeldResult {...p} friend={PREVIEW_FRIEND} />,
  tips: () => <HeldTips />,
  pushSteps: ({ state }: AreaProps<"pushSteps">) => <HeldPushSteps state={state} />,
  rewards: ({ state }: AreaProps<"rewards">) => <Column><HomeRewards state={REWARDS[state]} preview /></Column>,
  rewardToast: ({ state }: AreaProps<"rewardToast">) => <HeldRewardToast key={state} state={state} />,
  creditLines: ({ nowMs }: AreaProps<"creditLines">) => <HeldCreditLines nowMs={nowMs} />,
  newPosts: ({ state }: AreaProps<"newPosts">) => <NewsPostPage post={ALL_POSTS.find((p) => p.id === POST_OF[state])!} yours={state === "postYours" ? [SAMPLE_YOURS] : []} />,
  newAround: ({ state }: AreaProps<"newAround">) => (
    state === "postList" ? <NewsLog posts={ALL_POSTS} />
      : state === "postHome" ? <FeatureLead post={{ slug: NEWEST.slug, title: NEWEST.copy.title, line: NEWEST.copy.line, href: newsHref(NEWEST), art: NEWEST.art, cards: NEWEST.cards }} preview />
        : <NewsRow latest={NEWEST.copy.title} />
  ),
  creditRefusals: () => <HeldCreditRefusals />,
  dataDown: ({ state }: AreaProps<"dataDown">) => (state === "precons" ? <PreconsDown /> : <Column><DegradedBanner variant={state === "allDown" ? "both" : state} held /></Column>),
  report: ({ state }: AreaProps<"report">) => <HeldReport state={state} />,
  deleteAccount: ({ state }: AreaProps<"deleteAccount">) => <HeldDelete state={state} />,
} satisfies { [S in DrawnScreen]?: (p: AreaProps<S>) => ReactNode };
type AreaScreen = keyof typeof AREAS;

function draw(moment: Exclude<Moment, `${AreaScreen}:${string}`>, open: boolean): ReactNode {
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
    case "signIn:commonPassword": return signIn(open, { screen: "newPassword", email: EMAIL, line: signInCopy.tooWeak });
    case "signIn:leakedPassword": return signIn(open, { screen: "newPassword", email: EMAIL, line: signInCopy.breached });
    case "signIn:emailInPassword": return signIn(open, { screen: "newPassword", email: EMAIL, line: signInCopy.hasEmail });
    case "signIn:longPassword": return signIn(open, { screen: "newPassword", email: EMAIL, line: signInCopy.tooLong });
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
    case "friendLinkIn:ended": return <LinkEnded />;
    case "publicBox:page": return <Column><SignedOutBlock launchAction={previewLaunchEmailAction} open={open ? { welcome: 10 } : null} /></Column>;

    case "homeNew:page": {
      const now = new Date();
      return (
        <FirstRunChecklist
          store="manapool" news newsOffer={[...FEED_KINDS]} commandersPlace
          welcome={strip("held", 10, 21, "first-run")}
          friends={{ friends: [], links: [], now: now.toISOString(), invites: { left: 4, waiting: 0, liveQr: false, qrUntil: null, out: false }, friendLinks: true }}
          signature={<SignatureRow face={null} name="You" />}
          tracker={<HomeTrackerCard marker={TOKEN} show="idle" />}
        />
      );
    }
    case "homeNoDecks:page": return <Column><HomeDecksZero /></Column>;
    case "collectionEmpty:page": return <CollectionZero />;
    case "commandersEmpty:ranked": return <NoCardsEmpty copy={commandersCopy.noCards} />;
    case "commandersEmpty:discover": return <NoCardsEmpty copy={discoveryCopy.noCards} />;
    case "commandersEmpty:hidden": return <HiddenList rows={[]} />;
    case "commandersEmpty:discoverNoDecks": return <Column><NoDecksBanner /></Column>;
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
    case "commandersNoMatch:belowFit": return <HeldFloor />;
    case "commandersNoMatch:freeOnly": return <HeldFree />;
    case "commandersNoMatch:allHidden": return <AllHiddenEmpty lane="owned" hidden={6} hiddenHref="/commanders/hidden" />;
    case "collectionNoMatch:search": return <HeldNoCards />;
    case "shoppingByFriend:withFriends": return <HeldByFriend kind="none" />;
    case "shoppingByFriend:noFriends": return <HeldByFriend kind="noFriends" />;
    case "shoppingByFriend:failed": return <HeldByFriend kind="failed" />;

    case "welcome:held": return welcome("held", 10, 21);
    case "welcome:partly": return welcome("partly", 6, 14);
    case "welcome:twoLeft": return welcome("partly", 2, 14);
    case "welcome:expiring": return welcome("expiring", 4, 2);
    case "welcome:usedUp": return welcome("usedUp", 0, 14);
    case "welcome:usedUpBuy": return welcome("usedUp", 0, 14, true);
    case "welcome:usedUpWeekly": return welcome("usedUp", 0, 14, false, true);
    case "signature:page": return <Column><SignatureStrip name="You" /></Column>;
    case "install:iphoneSafari": return <InstallPreview browser="safari" />;
    case "install:iphoneChrome": return <InstallPreview browser="chrome" />;
    case "install:iphoneFirefox": return <InstallPreview browser="firefox" />;
    case "checkIn:page": return <CheckInPreview />;
    case "guidedNote:page": return <HeldGuidedNote />;

    case "credits:free": return credits();
    case "credits:pack": return credits({ allowance: { pack: 24 } });
    case "credits:plan": return credits({ allowance: { plan: 31 }, subscription: plan({ days: 19 }) });
    case "credits:nearLimit": return credits({ allowance: { pack: 24, paidUsedToday: 17, paidLimit: 20, paidNextAt: inDays(0.2) } });
    case "credits:atLimit": return credits({ allowance: { pack: 24, paidUsedToday: 20, paidLimit: 20, paidBackAt: inDays(0.2) } });
    case "credits:planCancelled": return credits({ allowance: { plan: 12, planExpiresAt: inDays(12) }, subscription: plan({ days: 12, cancelAtPeriodEnd: true }) });
    case "credits:planEnding": return credits({ allowance: { plan: 12, planExpiresAt: inDays(2), planExpiring: 12 }, subscription: plan({ days: 2, cancelAtPeriodEnd: true }) });
    case "credits:planPastDue": return credits({ allowance: { plan: 12 }, subscription: plan({ days: 6, status: "past_due" }) });
    case "credits:buyingPaused": return credits({ allowance: { pack: 8 }, blocked: true });
    case "credits:cancelled": return credits({ ret: { kind: "cancelled" } });
    case "credits:added": return credits({ allowance: { pack: 40 }, ret: { kind: "done", sessionId: TOKEN, initial: { kind: "added", units: 40 } } });
    case "credits:adding": return credits({ ret: { kind: "done", sessionId: TOKEN, initial: { kind: "processing", units: 40 } }, timing: STILL });
    case "credits:addingSlow": return credits({ ret: { kind: "done", sessionId: TOKEN, initial: { kind: "processing", units: 40 } }, timing: { ...STILL, slowAfterMs: 0 } });
    case "credits:planStarted": return credits({ allowance: { plan: 50 }, subscription: plan({ days: 30 }), ret: { kind: "done", sessionId: TOKEN, initial: { kind: "added", units: 50, plan: true } } });
    case "credits:weekly": return credits({ allowance: { weekly: true, used: 1, limit: WEEKLY_FREE_CREDITS, nextAt: inDays(4), earned: 2, gift: 9 }, rewards: REWARDS.started });
    case "credits:weeklyWaits": return credits({ allowance: { weekly: true, limit: 0, welcome: 7, welcomeExpiresAt: inDays(19) }, rewards: REWARDS.started });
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

const isArea = (screen: string): screen is AreaScreen => Object.hasOwn(AREAS, screen);
/** The screens that are a dialog over the page. Each keeps its own presses, which close it or step through it, and save and send nothing. */
const DIALOGS: ReadonlySet<string> = new Set(["install", "checkIn", "pushSteps", "deleteAccount"] satisfies DrawnScreen[]);

/** One screen in one state. All but the dialogs are held still. */
export function drawScreen(moment: Moment, open: boolean): ReactNode {
  const [screen, state] = moment.split(":");
  // The pair came from `Moment`, so the state is one of this screen's own; the split is what loses that.
  const drawn = isArea(screen)
    ? (AREAS[screen] as (p: { state: string; nowMs: number }) => ReactNode)({ state, nowMs: Date.now() })
    : draw(moment as Exclude<Moment, `${AreaScreen}:${string}`>, open);
  return DIALOGS.has(screen) ? drawn : <PreviewStage>{drawn}</PreviewStage>;
}
