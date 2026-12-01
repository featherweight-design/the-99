// /play: the life tracker with no Rule 0 table (life tracker entry addendum, C1 and C6). Signed out, the proxy sends
// the reader to sign in (Q2 A). Who's playing seats the game from the viewer's own decks, and guests typed by name;
// the game is kept on this device under the account's own marker, and nothing about it reaches the server.
//
// Full screen, as the table's play surface is: `data-full-screen` sets the shell's nav aside (globals.css).

import { TRACKER_START_FROM } from "../../lib/analytics/engagement-events";
import { requireUserId } from "../../lib/auth";
import { loadPlaySetup, playMarker, preselectStart } from "../../lib/tracker/play-setup";
import { QuickPlay } from "../../components/tracker/quick-play";

export default async function QuickPlayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const [{ decks, start }, query] = await Promise.all([loadPlaySetup(userId), searchParams]);
  // `?from=` is a closed set: a value outside it (or none) is a direct open.
  const from = TRACKER_START_FROM.find((f) => f === query.from) ?? "direct";
  return (
    <div data-full-screen="" className="flex w-full flex-1 flex-col">
      <QuickPlay marker={playMarker(userId)} decks={decks} start={preselectStart(decks, start, query.deck)} undoNow={query.undo === "1"} from={from} />
    </div>
  );
}
