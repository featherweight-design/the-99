// /friends: your name and face, your friends and your open friend links (Social R1 PR C), and your pods (PR E).
//
// Loading is the shell's `LoadingScreen` (a route owns no `loading.tsx` here, `route-loading.test.ts`), and a
// read that throws is the app's error boundary (E16): nothing here catches one into a half-drawn page.
// `?accepted=<publicId>` is the receipt after Accept (E10), resolved through the reader's own friends, so a
// forged or stale id draws nothing.

import { sentRequestTo } from "../../lib/social/friend-requests";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { currentUser } from "@clerk/nextjs/server";
import { requireUserId } from "../../lib/auth";
import { loadFriendDeckPrefs } from "../../lib/social/deck-visibility";
import { loadInviteCount } from "../../lib/invites/read";
import { requestFlags } from "../../lib/flags/request";
import { clearSwitchSnapshot, resolveFlagsStrict } from "../../lib/flags/snapshot";
import { perfRoute } from "../../lib/perf/timing";
import { ensureProfile, friendPublicId, loadFriendsAndLinks, profileAgeMs } from "../../lib/social/friends";
import { spendFlyerOnSignUp } from "../../lib/flyer/spend";
import { pendingReceipt, reservationIdFrom, spendInviteOnSignUp, takeReceipt } from "../../lib/invites/spend";
import { listPods } from "../../lib/social/access";
import { listSharedPods } from "../../lib/social/spares";
import { loadSparableCounts, loadWantedCounts } from "../../lib/social/spare-offers";
import { PodsPane } from "../../components/social/pods-pane";
import { MAX_OPEN_INVITES, profileNeedsClerk } from "../../lib/social/rules";
import { ACCEPTED_PARAM, INVITE_PARAM, originFrom } from "../../lib/social/client-rules";
import { FriendsView } from "../../components/social/friends-view";
import { pageLanding } from "../../lib/discovery/page-landing";
import { TOOL_PARAM } from "../../lib/discovery/tool-param";
import { ToolLandingMount } from "../../components/discovery/tool-landing-mount";
import { openTablesFor } from "../../lib/social/rule-zero";
import { loadWaitingOnYou } from "../../lib/social/waiting";
import { noticeTradeMatches } from "../../lib/social/trade-match";
import { markFriendsSeen } from "../../lib/feed/prefs";
import { WaitingOnYou } from "../../components/social/waiting-on-you";
import { TradeSheetHost } from "../../components/social/trade-sheet-host";
import { loadTradeRows } from "../../lib/social/trade-reads";
import { TradeAskFrame } from "../../components/social/trade-ask";
import { CardDetailProvider } from "../../components/cards/card-detail-provider";
import { loadTradeAsk } from "../../lib/social/trade-ask";
import { readerStoreForPage } from "../../lib/stores/preference";
import { loadYourRequests } from "../../lib/social/your-requests";
import { loadWithdrawnNotices, markWithdrawnSeen, type WithdrawnNotice } from "../../lib/social/withdrawn-notices";
import { YourRequests } from "../../components/social/your-requests";
import { RequestsBox } from "../../components/social/requests-box";
import { hasRequestHistory } from "../../lib/social/request-history";
import { catchUpOwed, readPageTours } from "../../lib/discovery/page-tours";
import { captureServerError } from "../../lib/sentry/capture";
import { FriendsTour } from "../../components/social/friends-tour";
import { reportSurvived } from "../../lib/sentry/survived";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const perf = perfRoute("/friends");
  // The three awaits ahead of the reads are timed too: `total` has always run from the top of this function, and the reads
  // account for ~35 ms of the ~190 it measured warm on staging (2026-10-18), so the rest sits in one of these.
  const userId = await perf.timed("requireUserId", () => requireUserId());
  let env = await perf.timed("switchEnv", () => requestFlags(userId));
  const query = await searchParams;
  const accepted = query[ACCEPTED_PARAM];
  const now = new Date();
  // The name a first visit starts with is the Clerk first name (decision 10); `ensureProfile` keeps a stored one.
  // Asked of Clerk only for a profile that is missing or new (`profileNeedsClerk`): the Backend call was 124 of the page's 180 ms
  // on staging (2026-10-18), and a returning reader's name is stored. Every path that writes a profile has attempted the invite spend by then (the spend itself,
  // this page, and `ensureSenderProfile`), so an old profile has nothing left for this page to recover.
  const needsClerk = profileNeedsClerk(await perf.timed("profileAge", () => profileAgeMs(userId)));
  const user = needsClerk ? await perf.timed("currentUser", () => currentUser()) : null;
  // A newcomer's first arrival (invites plan R8, ruling D). The webhook may have spent their invitation already or
  // not yet; the spend is idempotent, so this runs it when the account's own invitation names a reservation, and the
  // receipt is then drawn once from the edge, whichever of the two ran first. A flyer sign-up's group is written by
  // this spend and can change the reader's switches, so they are read again once it has spent (the proxy's snapshot,
  // and `env` above, predate it).
  const reservationId = reservationIdFrom(user?.publicMetadata);
  if (reservationId !== null) {
    const personal = await spendInviteOnSignUp(userId, reservationId, user?.firstName);
    let recovery: { spent: boolean; reason?: string } = personal;
    // A flyer sign-up's metadata names its claim, which the personal spend does not know: the same recovery for it.
    if (!personal.spent && personal.reason === "unknown") recovery = await spendFlyerOnSignUp(userId, reservationId, user?.firstName);
    // `already` re-reads too: a webhook or a concurrent request may have committed the group between the proxy's snapshot and now.
    if (recovery.spent || recovery.reason === "already") {
      clearSwitchSnapshot();
      env = await resolveFlagsStrict(userId); // strict: a failed read must not fall back to environment defaults and open a gate
    }
    // The root shell reads the proxy's header snapshot, which predates this spend: one redirect to the same URL lets the
    // next request's proxy re-snapshot. It cannot loop, since that request finds the spend `already` done.
    if (recovery.spent) {
      const qs = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : Array.isArray(v) ? v.map((x) => [k, x] as [string, string]) : [[k, v] as [string, string]]))).toString();
      redirect(qs ? `/friends?${qs}` : "/friends");
    }
  }
  // Try it's landing (discovery R2·3): `?tool=friends` haloes Add a friend; anything else is stripped.
  const { landing, request } = pageLanding(query[TOOL_PARAM], env, "friends");
  // The invite count (invites PR 4), read beside the rest.
  // A count that cannot be read (a database the invites migration has not reached) draws the page as shipped,
  // never an error: the count is an extra, and Add a friend's link path works without it.
  const invitesRead = perf.timed("inviteCount", () => loadInviteCount(userId, now)).catch((error: unknown) => {
    reportSurvived("friends.invite-count", error);
    console.warn("[invites] count unreadable; drawing /friends without it", error instanceof Error ? error.message : "");
    return null;
  });
  // The reader's store (store choice) prices the trade ask's cards. Started here, after any re-read of the switches
  // above, and read beside the rest; it never rejects (Mana Pool when unreadable).
  const storeRead = readerStoreForPage(userId);
  // Friends and open links from one snapshot, so a redraw never drops a redeemed link before its friend's row.
  // Rule 0's pod rows (plan decision 6): read fresh beside the pods, since this page caches nothing.
  const [profile, { friends, links }, pods, shared, tables, waiting, deckPrefs, mine, hasHistory, sparable, wantedCounts, trades, notices, toursSeen] = await Promise.all([
    perf.timed("ensureProfile", () => ensureProfile(userId, user?.firstName)),
    perf.timed("friendsAndLinks", () => loadFriendsAndLinks(userId, now)),
    perf.timed("pods", () => listPods(userId)),
    perf.timed("sharedPods", () => listSharedPods(userId)),
    perf.timed("openTables", () => openTablesFor(userId)),
    perf.timed("waitingOnYou", () => loadWaitingOnYou(userId, env, now)),
    // The head's privacy line under friend decks: the reader's own two rules (README 4b).
    perf.timed("friendDeckPrefs", () => loadFriendDeckPrefs(userId)),
    // Your requests (spare requests PR 3d): the reader's own asks, under Waiting on you. Empty with the switch off. Read
    // before `after()` moves the Friends cursor, so an answer this visit shows is still marked new.
    perf.timed("yourRequests", () => loadYourRequests(userId, env, now)),
    // Whether Request history has anything to open: the Requests box's foot link (R1d D2).
    perf.timed("requestHistoryExists", () => hasRequestHistory(userId)),
    // The per-friend chip (You have it): how many of each friend's wanted cards the reader can spare. A count that cannot be read draws no chip.
    perf.timed("sparableCounts", () => loadSparableCounts(userId).catch((error) => {
      reportSurvived("friends.sparable-counts", error);
      return new Map<string, number>();
    })),
    // The other direction (friend trades): how many of each friend's spares the reader wants. Unreadable draws no chip.
    perf.timed("wantedCounts", () => loadWantedCounts(userId).catch((error) => {
      reportSurvived("friends.wanted-counts", error);
      return new Map<string, number>();
    })),
    // The Requests box's Trades tab (friend trades L1): five rows, waiting on you first, and the rest's count.
    perf.timed("tradeRows", () => loadTradeRows(userId, { limit: 5 }, now)),
    // Withdrawn notices (9.12): what the other side took back since the reader last looked. Read before `after()` clears them.
    perf.timed("withdrawnNotices", () => loadWithdrawnNotices(userId, now).catch((error): WithdrawnNotice[] => {
      reportSurvived("friends.withdrawn-notices", error);
      return [];
    })),
    // The Friends tour and its Pods catch-up (walkthroughs plan, PR E). An extra: unreadable, neither runs.
    perf.timed("pageTours", () => readPageTours(userId)).catch((error: unknown) => {
      captureServerError("friends-page.page-tours-read", error);
      return null;
    }),
  ]);
  // After the response, never during the render: record any trade match this reader has not been told about (the next
  // render draws it), then clear the Friends badge up to the instant this page drew. Each writes only when it has
  // something to write (`user_data_touch`: an unconditional write would retire the reader's cached pages).
  after(async () => {
    // The withdrawn cursor goes first and alone: a failure in the writes after it must not leave a notice to draw twice.
    await markWithdrawnSeen(userId, now).catch((error) => {
      reportSurvived("friends.withdrawn-seen", error);
      return false;
    });
    await noticeTradeMatches(userId, env);
    await markFriendsSeen(userId, env, now);
  });
  // The inviter is resolved first and the receipt marked shown LAST, once every read the page needs has succeeded: a
  // read that throws shows the error boundary, and a receipt already marked would never be drawn on the retry.
  const pendingInviter = await perf.timed("pendingReceipt", () => pendingReceipt(userId));
  const inviterPublicId = pendingInviter === null ? null : await friendPublicId(userId, pendingInviter);
  // A newcomer who joined through a friend link is not the owner's friend yet (Q1): their band names the request instead.
  // Read before the receipt is taken, so a failed read leaves it for the retry.
  const requestTo = pendingInviter !== null && inviterPublicId === null ? await sentRequestTo(userId, pendingInviter) : null;
  // Drawn only when THIS request consumed it: two renders can both read the pending inviter, and one update wins.
  const consumed = pendingInviter !== null && (await takeReceipt(userId)) !== null;
  const requestSent = consumed ? requestTo : null;
  const invites = await invitesRead;
  // A trade match's Ask opens its spares sheet over this page (product call 8): the rows' cards and their prices.
  const tradeAsk = await loadTradeAsk(
    waiting.flatMap((r) => (r.kind === "trade-match" && r.askable ? [{ oracleId: r.card.oracleId, name: r.card.name, imageUri: r.card.imageUri }] : [])),
    await storeRead,
  );
  return (
    <>
    <ToolLandingMount landing={landing} request={request} />
    <FriendsTour
      due={toursSeen !== null && toursSeen.friends === null}
      // Owed once the tour is spent without Pods, on the first visit `PodsPane` draws (a friend or a pod, decision 19).
      podsOwed={toursSeen !== null && catchUpOwed(toursSeen, "pods") && (friends.length > 0 || pods.length > 0)}
      empty={{
        requests: waiting.length === 0 && mine.length === 0 && trades.rows.length + trades.rest === 0,
        friends: friends.length === 0,
        pods: pods.length === 0,
      }}
    />
    <TradeSheetHost>
    <FriendsView
      profile={profile}
      waiting={
        <RequestsBox
          waitingCount={waiting.length}
          mineCount={mine.length}
          unseenAnswer={mine.some((r) => r.unseen)}
          history={hasHistory}
          trades={{ ...trades, now }}
          notices={notices}
          // The sheet's name opens card details, so its provider sits around it here, as on a friend's Spares tab. Both
          // stay mounted with no trade match, so a redraw that drops the last one keeps Waiting on you's visit state. A
          // Your requests ✕ moves `asksVersion`, so a trade match's press stops saying Requested for a withdrawn ask.
          waiting={
            <CardDetailProvider>
              <TradeAskFrame payload={tradeAsk} refreshFriends asksVersion={mine.map((r) => `${r.id}:${r.state}:${r.cleared ? 1 : 0}`).join(",")}>
                <WaitingOnYou rows={waiting} now={now} bare />
              </TradeAskFrame>
            </CardDetailProvider>
          }
          mine={<YourRequests rows={mine} now={now} bare />}
        />
      }
      pods={<PodsPane pods={pods} sharedIds={shared.map((s) => s.podId)} friends={friends} ruleZero={{ tables, now }} />}
      friends={friends}
      sparable={Object.fromEntries(sparable)}
      wanted={Object.fromEntries(wantedCounts)}
      links={links}
      openInviteNew={query[INVITE_PARAM] === "new"}
      accepted={
        (typeof accepted === "string" ? friends.find((f) => f.publicId === accepted) : undefined) ??
        (consumed && inviterPublicId !== null ? friends.find((f) => f.publicId === inviterPublicId) : undefined) ??
        null
      }
      origin={originFrom(await headers())}
      nowMs={now.getTime()}
      maxLinks={MAX_OPEN_INVITES}
      invites={invites}
      decksSeen={deckPrefs}
      friendLinks
      requestSent={requestSent}
    />
    </TradeSheetHost>
    </>
  );
}
