// /friends/requests: Request history (#2984, R1d). A static segment beside the friend routes (a friend's id is a uuid, so the
// two cannot collide). The two first pages and the ex-friend count are read together; "Show older requests" pages from there.
// A read that throws is the app's error boundary, as on /friends.
import { ZoneProvider } from "../../../components/zone-context";
import { resolveZone } from "../../../lib/zone/server";
import type { Metadata } from "next";
import { requireUserId } from "../../../lib/auth";
import { CardDetailProvider } from "../../../components/cards/card-detail-provider";
import { RequestHistory } from "../../../components/social/request-history";
import { historyCopy } from "../../../lib/copy/request-history";
import { hiddenHistoryCount, loadRequestHistory } from "../../../lib/social/request-history";
import { TradeSheetHost } from "../../../components/social/trade-sheet-host";
import { loadTradeHistory } from "../../../lib/social/trade-reads";

export const metadata: Metadata = { title: historyCopy.title };

export default async function RequestHistoryPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const userId = await requireUserId();
  // A trade sheet's promise popover links here with `?tab=ofYou`; anything else opens on Asked, as before.
  const initialTab = (await searchParams).tab === "ofYou" ? "ofYou" : "asked";
  const now = new Date();
  const [asked, ofYou, hidden, trades] = await Promise.all([
    loadRequestHistory(userId, "asked", null, now),
    loadRequestHistory(userId, "received", null, now),
    hiddenHistoryCount(userId),
    loadTradeHistory(userId, null, now),
  ]);
  return (
    <CardDetailProvider>
      <ZoneProvider zone={await resolveZone()}><TradeSheetHost><RequestHistory key={initialTab} initialTab={initialTab} asked={asked} ofYou={ofYou} trades={trades} hiddenCount={hidden} nowMs={now.getTime()} /></TradeSheetHost></ZoneProvider>
    </CardDetailProvider>
  );
}
