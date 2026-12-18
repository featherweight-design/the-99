import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { NavigationPendingProvider, ShellMain } from "@/components/shell/navigation-pending";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DecksView } from "@/components/decks/decks-view";
import type { DeckListItem } from "@/lib/decks/read";
import { DATA, DECKS, NOW } from "./fx";
import CMD from "./cmd.json";

const FIX: any = (window as any).FIX;
if (FIX.sort) localStorage.setItem("the99:decks:sort", JSON.stringify(FIX.sort));
if (FIX.open !== undefined) { const v = FIX.open; document.cookie = `decks_stats_open=${encodeURIComponent(v)}; path=/`; localStorage.setItem("the99:decks:stats:open", JSON.stringify(v)); }
const items = DECKS.map((d, i) => ({
  id: d.id, name: d.name, commanderName: (CMD as any)[d.id].name, commanderColorIdentity: d.identity, commanderImageUri: (CMD as any)[d.id].imgLocal, commanderArtCropUri: (CMD as any)[d.id].artLocal,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: d.brew ? "Brew" : "Complete", bracket: d.bracket, built: 99, ownedCount: 99,
  toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null, lastPlayedAt: d.games[0] ? new Date(d.games[0].playedAt) : null,
  lastEditedAt: new Date(NOW), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, createdAt: new Date(Date.parse(NOW) - i * 86400000),
})) as unknown as DeckListItem[];
const SHOPPING = { total: { copies: 0, cents: 0, pricedCopies: 0 }, byDeck: new Map() } as never;

function App() {
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  return (
    <NavigationPendingProvider stall={null}>
      <CardDetailProvider fetchCard={async () => null}>
        <div className="flex min-h-dvh flex-1">
          <NavRail locked={false} openLock={null as any} theme={"amonkhet" as any} credits={null} face={null as any} friendsMoment={false} badges={badges} />
          <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
            <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
            <ShellMain className="flex min-w-0 flex-1 flex-col">
              <DecksView decks={items} folders={[]} shopping={SHOPPING} buildable={0} cards={4218} now={NOW}
                lineup={null} games={null} />
            </ShellMain>
          </div>
          <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
        </div>
      </CardDetailProvider>
    </NavigationPendingProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
