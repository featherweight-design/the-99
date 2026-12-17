import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { NavigationPendingProvider, ShellMain } from "@/components/shell/navigation-pending";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DecksView } from "@/components/decks/decks-view";
import type { DeckListItem } from "@/lib/decks/read";

const FIX: any = (window as any).FIX;
const G = globalThis as any; G.__WIDE = (FIX.w ?? 390) >= 768; G.__PATH = "/decks";
const NOW = "2026-12-17T14:00:00Z";
const D = [
  ["d1", "Prime Time", "Zimone, Infinite Analyst", ["G", "U"], "zimone", "Complete", false, true],
  ["d2", "Big Dinos", "Ghalta, Primal Hunger", ["G"], "ghalta", "Complete", false, false],
  ["d3", "Zombie Party", "Gisa, the Hellraiser", ["B"], "gisa", "Complete", true, true],
  ["d4", "Elf Weirdness", "Ashling, Flame Dancer", ["R"], "ashling", "Complete", false, false],
  ["d5", "Angel Counters", "Giada, Font of Hope", ["W"], "giada", "Complete", false, false],
  ["d6", "Dragon Hoard", "Lathliss, Dragon Queen", ["R"], "lathliss", "Building", false, false],
] as const;
const items = D.map(([id, name, cmd, ci, art, pill, hidden, link], i) => ({
  id, name, commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: null, commanderArtCropUri: `http://app.local/art/crop-${art}.jpg`,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: pill, bracket: null, built: pill === "Building" ? 71 : 99, ownedCount: 99,
  toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: 1, lastPlayedAt: null, lastEditedAt: new Date(NOW), lastCommittedAt: null,
  inUseElsewhere: 0, proxiedCount: 0, createdAt: new Date(Date.parse(NOW) - i * 86400000), hiddenFromFriends: hidden,
  ...(FIX.prop && link ? { publicToken: "k7Qx2mPa9vRt" } : {}),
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
              <DecksView decks={items} folders={[]} shopping={SHOPPING} buildable={0} cards={4218} now={NOW} friendPrefs={{ seeDecks: true, seeUnfinished: false }} games={null} />
            </ShellMain>
          </div>
          <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
        </div>
      </CardDetailProvider>
    </NavigationPendingProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
