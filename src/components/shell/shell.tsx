import { cookies } from "next/headers";
import { shellUserId } from "./shell-session";
import { OpenSeedProvider } from "../decks/deck-open-seed";
import { OPEN_COOKIE } from "../../lib/decks/open-entry";
import { DeckToastStackHost } from "../decks/deck-toast-stack";
import { CartToastStackHost } from "../decks/cart/cart-toast-stack";
import { CollectionEditToast } from "../collection/edit-toast";
import { RewardHost } from "../rewards/reward-host";
import { rewardCreditsEnabled } from "../../lib/rewards/flag";
import { CollectionEditScope } from "../cards/collection-edit-scope";
import { COVERED_WITH_MAIN } from "./covered-layer";
import { inertExemptProps } from "../../lib/a11y/inert-exempt";
import { after } from "next/server";
import { NavRail, TabBar, MobileHeader, type NavBadges } from "./nav";
import { getCollectionStats, hasAnyDeck } from "../../lib/home/summary";
import { perfRead } from "../../lib/perf/timing";
import { readChipAndTier } from "../../lib/payments/chip";
import { hashedUserTag } from "../../lib/sentry/user-tag";
import { GhostSession } from "./ghost-session";
import { SessionReader } from "./session-reader";
import { SourceLinkMark } from "./source-link-mark";
import { SentryReaderTags } from "./sentry-reader-tags";
import type { ThemeKey } from "../../lib/theme/themes";
import { NavigationPendingProvider, ShellMain } from "./navigation-pending";
import { FanContentNotice } from "./fan-content-notice";
import { LaunchLoader } from "./launch-loader";
import { LandingCredit } from "../landing/landing-credit";
import { isAdmin } from "../../lib/admin/access";
import { adminEnvironment } from "../../lib/admin/environment";
import { copyEditorOpen } from "../../lib/copy-editor/gate";
import { CopyEditorProvider } from "../copy-editor/provider";
import { requestFlags } from "../../lib/flags/request";
import { FeedbackProvider } from "../feedback/feedback-provider";
import { feedbackEnabled } from "../../lib/feedback/flag";
import { PlacePathsProvider } from "../commanders/place-paths";
import { unseenFriendsCount } from "../../lib/feed/read";
import { waitingAsksCount } from "../../lib/social/spare-requests";
import { waitingOffersCount } from "../../lib/social/spare-offers";
import { waitingFriendRequestsCount } from "../../lib/social/friend-requests";
import { ownHeaderFace } from "../../lib/social/friends";
import { noticeTradeMatches } from "../../lib/social/trade-match";
import { liveMoments } from "../../lib/moments/live";
import { readShellPrefs } from "../../lib/shell/prefs";
import { storeOf } from "../../lib/stores/preference";
import { friendsAfterGameDue } from "../../lib/social/after-game";
import { MomentsProvider } from "../moments/moments-provider";
import { TargetsProvider } from "../discovery/targets-provider";
import { CardSearchRoot } from "../card-search/card-search";
import { AddCardsHost } from "../collection/add-cards-host";
import { ScannerReleaseScope } from "../collection/scanner-release-scope";
import { scannerReleaseEnabled } from "../../lib/scan/release-flag";
import { NewCardsScope } from "../new-cards/new-cards-scope";
import { newCardsEnabled } from "../../lib/new-cards/flag";
import { SameInfoScope } from "../collection/same-info-scope";
import { sameInfoEnabled } from "../../lib/collection/same-info-flag";
import { UnsavedCardsScope } from "../collection/unsaved-cards-scope";
import { CreditUsesProvider } from "../credits/credit-uses-provider";
import { HelpRoot } from "../help/help-root";
import { unseenCount } from "../../lib/feed/read";
import { pushEnabled } from "../../lib/push/flag";
import { AppBadge } from "../push/app-badge";
import { PushHeartbeat } from "../push/push-heartbeat";
import { SeatNoticeHost } from "../rule-zero/seat-notice-host";
import { ReleaseTakeoverHost } from "../release/release-takeover-host";
import { releaseEnabled } from "../../lib/releases/flag";
import { reportSurvived } from "../../lib/sentry/survived";

/**
 * Server component. Signed-out users get the bare page (Task 8 renders the
 * hero landing at "/"); signed-in users get the full shell with rail (≥ md),
 * mobile header + bottom tabs (< md), and a scrollable main column.
 *
 * `locked` = no cards uploaded yet (uniqueCards === 0). NavRail and TabBar use
 * this to draw Collection, Commanders, Discover and Decks (Discover leaves with the Commanders place) as locked slots, each
 * opening a note that says why, until the collection is read
 * (docs/superpowers/design-tables/first-run-locked-nav.md).
 *
 * Collection opens at zero cards (no-collection entry, call 6) and the other three
 * stay locked: `openLock` carries whether the account has a deck, which decides the note's button (first run's
 * `Go to step 1`, or `Add your cards` outside it) and its `Your decks are on Home until then.`
 */
export default async function Shell({
  children,
  theme,
}: {
  children: React.ReactNode;
  // Resolved once in the root layout, which needs it for `<html data-theme>`
  // anyway. Passing it down keeps the theme resolved once per request.
  theme: ThemeKey;
}) {
  const userId = await shellUserId();

  if (!userId) {
    // The Fan Content notice follows every signed-out page, centered on the pages' own axis; none of them mounts it
    // (launch epic A1). The wrapper gives a short page (the error fallback, which has no minimum of its own) a full-viewport minimum, so the notice waits one scroll below the fold.
    return (
      <>
        <SentryReaderTags user={null} tier="anon" />
        <SourceLinkMark signedIn={false} />
        <div className="flex min-h-dvh flex-col">{children}</div>
        <FanContentNotice align="center" lead={<LandingCredit />} />
      </>
    );
  }

  const stats = await perfRead("shell.collectionStats", () => getCollectionStats(userId));
  const locked = stats.uniqueCards === 0;
  // The reader's resolved switches, once for the shell.
  const env = await requestFlags(userId);
  // The deck probe runs only while locked; every other render keeps the shipped reads.
  const openLock = locked ? { hasDecks: await perfRead("shell.hasAnyDeck", () => hasAnyDeck(userId)) } : null;
  // The menu's credit chip (M1b), read PER REQUEST here and never inside a cached page payload (plan E10), with the tier
  // error monitoring tags the reader with, decided by the same reads.
  // The account button's face (friends link G9): the display name and signature card Home and Friends draw, read beside
  // the chip. On a failed read, the menu keeps Clerk's name.
  // The reader's one `user_prefs` row (moments spent, install stamp), read beside the chip. A failed read degrades: no
  // moment is handed out (a spent one could not be told from a live one) and the Install slot asks as before.
  const [chipAndTier, face, prefs] = await Promise.all([
    perfRead("shell.creditChip", () => readChipAndTier(userId, env)),
    perfRead("shell.headerFace", () => ownHeaderFace(userId)).catch((error: unknown) => {
      reportSurvived("shell.header-face", error);
      console.error("shell: header face read failed", error);
      return null;
    }),
    perfRead("shell.prefs", () => readShellPrefs(userId)).catch((error: unknown) => {
      reportSurvived("shell.user-prefs", error);
      console.error("shell: user_prefs read failed", error instanceof Error ? error.message : "");
      return null;
    }),
  ]);
  // The admin door: only the verdict leaves the server, never the list (admin locked rule 10).
  const door = {
    ...(isAdmin(userId) ? { adminDoor: true, adminEnv: adminEnvironment() ?? undefined } : {}),
    credits: chipAndTier.chip,
    face,
  };
  // The reader's tags go to the BROWSER's events only: a server isolation scope is not reliably one request's (a shared
  // scope on a warm instance would hand one reader's tags to another's error), and a soft navigation never renders the shell.
  const sentryUser = hashedUserTag(userId);
  // The stuck-loader diagnostic (plumbing). The deployment rides along so the server can tell a page
  // that outlived a deploy from one that did not; it is already in every page's HTML.
  // The moments live for this reader and the ones already spent (discovery R1). With none live, or the spent set
  // unreadable, the provider is handed nothing, so no anchor registers.
  const moments = prefs ? liveMoments(env) : [];
  const spentMoments = moments.length > 0 && prefs ? prefs.spentMoments : [];
  // M11's condition (a game logged, no friend yet) is read only while that moment is live and unspent.
  const friendsMoment =
    moments.includes("friends-after-game") && !spentMoments.includes("friends-after-game")
      ? await perfRead("shell.friendsAfterGame", () => friendsAfterGameDue(userId))
      : false;
  // The bar's unseen counts (menu and Home handoff, R1 Menu 8): Home's from the feed, Friends' from what waits on the
  // reader. An absent count draws no badge. Home's is one statement over the feed's union; a failed read of either count draws no badge rather than breaking every page. Friends' is the unseen trade
  // matches (product call 2) and unseen answers to the reader's spare requests, cleared by a /friends visit, plus the
  // spare requests waiting on the reader's answer, cleared only by answering (plan `2026-10-22-spare-requests.md`). A trade
  // match is noticed after the response (`noticeTradeMatches`, after() only), so one that appears is counted on the next
  // render.
  const badges: NavBadges = {};
  const homeUnseen = await perfRead("shell.feedUnseen", () => unseenCount(userId, env)).catch((error: unknown) => {
    reportSurvived("shell.feed-unseen", error);
    console.error("shell: the feed's unseen count could not be read", error instanceof Error ? error.message : "");
    return 0;
  });
  if (homeUnseen > 0) badges.home = homeUnseen;
  // Taken BEFORE the read, so an answer that lands during it is never taken off a count that may not hold it.
  badges.friendsAt = new Date().toISOString();
  const [seenHalf, waiting, requests] = await Promise.all([
    perfRead("shell.friendsBadge", () => unseenFriendsCount(userId, env)).catch((error: unknown) => {
      reportSurvived("shell.friends-unseen", error);
      console.error("shell: the Friends unseen count could not be read", error instanceof Error ? error.message : "");
      return 0;
    }),
    perfRead("shell.friendsWaiting", async () => (await waitingAsksCount(userId, env)) + (await waitingOffersCount(userId))).catch((error: unknown) => {
      reportSurvived("shell.friends-waiting", error);
      console.error("shell: the Friends waiting count could not be read", error instanceof Error ? error.message : "");
      return 0;
    }),
    // Friend requests wait on this reader's answer too (friend links G8), read on their own so one failing keeps the other.
    perfRead("shell.friendRequests", () => waitingFriendRequestsCount(userId)).catch((error: unknown) => {
      reportSurvived("shell.friend-requests", error);
      console.error("shell: the friend requests count could not be read", error instanceof Error ? error.message : "");
      return 0;
    }),
  ]);
  badges.friends = seenHalf;
  if (waiting + requests > 0) badges.friendsWaiting = waiting + requests;
  after(() => noticeTradeMatches(userId, env));
  // An installed app carries the Home slot's count on its icon (push PR 5, G6), only with this reader's
  // PUSH_ENABLED on (`pushEnabled`, never `pushAvailable`: the key parsing stays off the pages' switch path, `flag.ts`).
  const pushOn = pushEnabled(env);
  // The deck press this document answers, when a release turned it into a full load: the loading screen's first paint draws it.
  const openSeed = (await cookies()).get(OPEN_COOKIE)?.value ?? null;
  // The stuck-loader diagnostic always watches (its switch retired): it changes nothing a reader sees.
  const stall = { deployment: process.env.VERCEL_DEPLOYMENT_ID ?? null };

  return (
    // While locked the phone's tab bar carries the lock's bracket over its tabs and grows to
    // 88px (first-run-locked-nav 4.1). Set on a `display: contents` wrapper OUTSIDE the pending
    // provider, so the bar and every surface reserving its height read the same figure: the
    // main column's padding, the sheets and docks that sit clear of it, and the provider's own
    // loading overlay, which renders beside the shell rather than inside it. Unlocked it is the
    // global 74px from globals.css.
    <div className="contents" data-shell-vars="" style={locked ? ({ "--tabbar-h": "88px" } as React.CSSProperties) : undefined}>
    {/* The cold-start launch animation: signed-in shell only, so the "seen" flag is written here and nowhere else
        (`launch-detect.ts`). Hidden by the stylesheet unless the head script marked this launch. */}
    <LaunchLoader />
    <PlacePathsProvider place>
    {/* Whether Report a problem is on for this reader: the error screen, a client boundary, draws its link from it. */}
    <FeedbackProvider on={feedbackEnabled(env)}>
    <CreditUsesProvider>
    <NavigationPendingProvider stall={stall}>
      {/* The halo targets (discovery R2), on whatever the switches say: every moment's control registers here. */}
      {/* `navLocked`: the shell's own lock, which the tour taken again (R3·2) reads for its captions. */}
      <TargetsProvider navLocked={locked}>
      <MomentsProvider live={moments} spent={spentMoments}>
      {/* Card details adds to the collection on every surface inside the shell, the search layer's own included
          (add a card from anywhere D, READINESS O3). Around the search root, which mounts that layer. */}
      <CollectionEditScope>
      {/* The Add cards sheet from any page (add a card from anywhere, READINESS O5): around the search root, whose Add
          several cards opens it. `totalCards` is the receipt's `4,492 → 4,493 cards`. */}
      <ScannerReleaseScope on={scannerReleaseEnabled(env)}>
      <NewCardsScope on={newCardsEnabled(env)}>
      <SameInfoScope on={sameInfoEnabled(env)}>
      <UnsavedCardsScope userId={userId}>
      <AddCardsHost totalCards={stats.totalCards}>
      <CardSearchRoot userId={userId}>
      <HelpRoot>
      <SentryReaderTags user={sentryUser} tier={chipAndTier.tier} />
      <GhostSession />
      {/* What this reader has already opened this session (`session-reads.ts`), named before the page below can read it. */}
      <SessionReader userId={userId} />
      <SourceLinkMark signedIn />
      {pushOn && <PushHeartbeat />}
      <MaybeCopyEditor on={copyEditorOpen(userId)}>
      <div className="flex min-h-dvh flex-1">
        <NavRail locked={locked} openLock={openLock} theme={theme} {...door} friendsMoment={friendsMoment} badges={badges} />
        {/* The tab-bar reserve is on this column, not on <main>, so the Fan Content notice (a sibling of <main>, a
            `contentinfo` landmark) sits above it and clears the bar and the sheets by the same figure (launch epic A1). */}
        <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
          <MobileHeader theme={theme} installed={prefs?.installed ?? false} {...door} />
          {/* The bottom padding on mobile leaves room for the fixed tab bar, which
              is held to exactly --tabbar-h so this reservation is not an estimate. */}
          {/* `flex flex-col` continues the stretch chain the rail already starts,
              so a route child can claim the leftover height with flex-1 instead
              of guessing at the header/tab-bar offsets in a calc(). */}
          {/* `min-h` makes the page at least one screen tall (the viewport less the phone header and the tab bar, or the
              window from `md`), so the notice always starts at or below the fold: present on every page, never in the
              way (R2). `--header-h` is the measured phone header, 0 on desktop where `md:` ignores it. */}
          {/* Around <main>, whose own page-load fallback is the first thing that draws it. */}
          <OpenSeedProvider raw={openSeed}>
          <ShellMain className="flex min-w-0 flex-1 flex-col min-h-[calc(100dvh-var(--header-h,79px)-var(--tabbar-h))] md:min-h-dvh">
            {children}
          </ShellMain>
          </OpenSeedProvider>
          {/* The notice credits the reader's price store; a failed prefs read leaves Mana Pool. */}
          <FanContentNotice store={storeOf(prefs?.preferredStore)} />
        </div>
        <TabBar
          locked={locked}
          openLock={openLock}
          friendsMoment={friendsMoment}
          badges={badges}
        />
        {pushOn && <AppBadge badges={badges} />}
        {/* The deck page's toast stack (small items 3, item 8): empty until a deck toast portals in. Here, inside the
            lock's `--tabbar-h`, and outside every page's own stacking context. */}
        <DeckToastStackHost />
        {/* The all-decks cart's phone stack (small items 7, item 3): empty until a cart toast portals in. */}
        <CartToastStackHost />
        {/* Rule 0's "seated you" toast (revisions item 6): reads the reader's unseen seat notices; none on Home or on its own table. */}
        <SeatNoticeHost />
        {/* The release-day takeover (Set release R13): once per release, on the first app open of its day. Never while locked. */}
        <ReleaseTakeoverHost on={releaseEnabled(env) && !locked} />
        {/* The Edit copies toast with its Undo (collection edit R2 §D), drawn once for every page: card details adds from
            anywhere in the shell, so the save's toast cannot live in /collection's head (READINESS O1). It belongs to
            the page, so a navigation's screen makes it inert with <main> and its clock stops. */}
        <div {...{ [COVERED_WITH_MAIN]: "" }} {...inertExemptProps} className="contents">
          <CollectionEditToast />
          {/* A reward credit's message (reward credits), on whatever page is open when it lands; the launch bonus lands here too. */}
          {rewardCreditsEnabled(env) && <RewardHost />}
        </div>
      </div>
      </MaybeCopyEditor>
      </HelpRoot>
      </CardSearchRoot>
      </AddCardsHost>
      </UnsavedCardsScope>
      </SameInfoScope>
      </NewCardsScope>
      </ScannerReleaseScope>
      </CollectionEditScope>
      </MomentsProvider>
      </TargetsProvider>
    </NavigationPendingProvider>
    </CreditUsesProvider>
    </FeedbackProvider>
    </PlacePathsProvider>
    </div>
  );
}

/** The copy editor's mode and door, for an admin on staging only (`copyEditorOpen`); every other reader's tree is untouched. */
function MaybeCopyEditor({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <CopyEditorProvider>{children}</CopyEditorProvider> : children;
}
