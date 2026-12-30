// /play: the life tracker with no Rule 0 table (life tracker entry addendum, C1 and C6). Signed out, the proxy sends
// the reader to sign in (Q2 A). Who's playing seats the game from the viewer's own decks, their friends and the decks
// they share (`friendsSetup`, entry B2), and guests typed by name. The game is kept on this device under the account's
// own marker; with a friend seated its result saves to their friends table, and a guest never reaches the server.
//
// Full screen, as the table's play surface is: `data-full-screen` sets the shell's nav aside (globals.css).

import { TRACKER_START_FROM } from "../../lib/analytics/engagement-events";
import { requireUserId } from "../../lib/auth";
import { closeHref, loadPlaySetup, playMarker, preselectStart } from "../../lib/tracker/play-setup";
import { ownHeaderFace } from "../../lib/social/friends";
import { friendsSetup } from "../../lib/social/rule-zero";
import { playPods } from "../../lib/social/play-pods";
import { requestFlags } from "../../lib/flags/request";
import { stackGuideEnabled } from "../../lib/rules/stack-flag";
import { searchStackCards } from "./stack-actions";
import { QuickPlay } from "../../components/tracker/quick-play";

export default async function QuickPlayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  // The signature card, as the shell's header face reads it.
  const [{ decks }, friends, pods, ownFace, query, flags] = await Promise.all([loadPlaySetup(userId), friendsSetup(userId), playPods(userId), ownHeaderFace(userId), searchParams, requestFlags(userId)]);
  // `?from=` is a closed set: a value outside it (or none) is a direct open.
  const from = TRACKER_START_FROM.find((f) => f === query.from) ?? "direct";
  // A deck only when one was chosen (Track a game on a deck); else the seat draws the viewer's signature card (#3564).
  const start = preselectStart(decks, query.deck);
  return (
    <div data-full-screen="" className="flex w-full flex-1 flex-col">
      <QuickPlay
        marker={playMarker(userId)}
        decks={decks}
        friends={friends}
        pods={pods}
        start={start}
        ownArt={ownFace?.art ?? null}
        closeHref={closeHref(start)}
        undoNow={query.undo === "1"}
        from={from}
        stackSearch={stackGuideEnabled(flags) ? searchStackCards : undefined}
      />
    </div>
  );
}
