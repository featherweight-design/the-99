// A friend's page group (menu and Home PR 7): the head and the strip, mounted once over the three tabs
// (`/friends/[publicId]`, `/wishlist`, `/decks`), so a tab press swaps the page below and never remounts either.
//
// The page exists only for a current friend: a
// stranger, a former friend, the reader's own id or a malformed one is the app's normal not-found page (decision 10).
// Each tab answers the friendship itself on top.
// The layout reads each drawn tab's figure for the strip through the request-cached reads the tab's own page shares,
// so no read runs twice.
//
// A friend's page tour (walkthroughs plan, PR F) mounts here too, keyed on the friend, so each friend's page is a new
// open: its stops follow the figures read below, and at most one catch-up (Decks, else Spares) is owed per open.

import { notFound } from "next/navigation";
import { requireUserId } from "../../../../lib/auth";
import { loadFriend } from "../../../../lib/social/access";
import { friendDecks, friendShareBox, friendSpareList, friendWishlist } from "../../../../lib/social/friend-page-data";
import { captureServerError } from "../../../../lib/sentry/capture";
import { tradesWaitingWith } from "../../../../lib/social/trade-reads";
import { RefreshOnReturn } from "../../../../components/shell/refresh-on-return";
import { FriendHead } from "../../../../components/social/friend-head";
import { FriendStrip, FriendTabsScope } from "../../../../components/social/friend-strip";
import { FriendBackProvider } from "../../../../components/social/friend-back";
import { FriendShareBox } from "../../../../components/social/friend-share-box";
import { FriendPageTour, type FriendPageCatchUp } from "../../../../components/social/friend-page-tour";
import { catchUpOwed, readPageTours } from "../../../../lib/discovery/page-tours";
import { reportSurvived } from "../../../../lib/sentry/survived";

export default async function FriendPageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ publicId: string }>;
}) {
  const userId = await requireUserId();
  const { publicId } = await params;
  const now = new Date();
  const [friend, spares, wishlist, decks, waiting, box, toursSeen] = await Promise.all([
    loadFriend(userId, publicId),
    friendSpareList(userId, publicId, true),
    friendWishlist(userId, publicId),
    friendDecks(userId, publicId),
    // The Spares tab's diamond (friend trades): a failed read draws none rather than failing the page.
    tradesWaitingWith(userId, now).catch((error) => {
      reportSurvived("friend.trades-waiting", error);
      return new Set<string>();
    }),
    // Share my spares with this friend (Social R3 addendum). A failed read draws no box rather than failing the page,
    // and is reported.
    friendShareBox(userId, publicId).catch((e: unknown) => { captureServerError("friend.share-box", e); return null; }),
    // Which page tours are spent: a failed read plays no tour and no catch-up rather than failing the page.
    readPageTours(userId).catch((e: unknown) => { captureServerError("friend-page.page-tours-read", e); return null; }),
  ]);
  if (!friend) notFound();
  const deckCount = decks?.length ?? 0;
  const spareCount = spares === null ? 0 : spares.lines.length;
  // One catch-up per open, in strip order (decision 24): Decks first, so Spares waits for a later open.
  const catchUp: FriendPageCatchUp | null =
    toursSeen === null
      ? null
      : catchUpOwed(toursSeen, "friendDecks") && deckCount > 0
        ? "friendDecks"
        : catchUpOwed(toursSeen, "friendSpares") && spareCount > 0
          ? "friendSpares"
          : null;
  return (
    <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
      <RefreshOnReturn deploymentId={process.env.VERCEL_DEPLOYMENT_ID ?? null} />
      <FriendBackProvider>
        <FriendHead friend={friend} nowMs={now.getTime()} />
        {box ? <FriendShareBox publicId={friend.publicId} name={friend.displayName} box={box} nowMs={now.getTime()} /> : null}
        <FriendStrip
          publicId={friend.publicId}
          tradeWaits={waiting.has(friend.publicId)}
          sparesUncounted={spares === null}
          counts={{
            // A friend not sharing draws no Spares figure: a 0 would say they have none (E1).
            ...(spares === null ? {} : { spares: spares.lines.length }),
            ...(wishlist ? { wishlist: wishlist.length } : {}),
            decks: deckCount,
          }}
        />
        {toursSeen !== null && (
          <FriendPageTour
            key={friend.publicId}
            due={toursSeen.friendPage === null}
            name={friend.displayName}
            has={{ decks: deckCount > 0, spares: spareCount > 0, wishlistEmpty: (wishlist?.length ?? 0) === 0 }}
            catchUp={catchUp}
          />
        )}
        <FriendTabsScope key={friend.publicId} publicId={friend.publicId}>{children}</FriendTabsScope>
      </FriendBackProvider>
    </div>
  );
}
