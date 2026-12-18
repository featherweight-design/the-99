if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { WishlistView } from "@/components/wishlist/wishlist-view";
const FIX: any = (window as any).FIX;
const PROP = FIX.tree === "prop";
const NOW = new Date("2026-12-18T03:00:00Z");
let seq = 0;
const T = (name: string, f: string, want: number, have: number, cents: number, source: "hand" | "deck" = "hand", deckIds: string[] = [], notLegal = false) => ({
  oracleId: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, name, imageUri: `http://app.local/art/${f}.jpg`, want, have,
  addedAt: new Date(NOW.getTime() - seq * 3600_000).toISOString(), line: { price: `$${(cents / 100).toFixed(2)}`, printing: null }, price: null, source, deckIds,
  ...(PROP && notLegal ? { notLegal: true } : {}),
});
const DECKS = [{ id: "d1", name: "Saltmarsh Reclamation" }, { id: "d2", name: "Lanternlight Tinkers" }];
const ALL = [
  T("Lathliss, Dragon Queen", "lathliss", 1, 0, 1299), T("Mana Crypt", "crypt", 1, 0, 2350, "hand", [], true), T("Giada, Font of Hope", "giada", 2, 1, 350),
  T("Zimone, Infinite Analyst", "zimone", 1, 0, 499),
  T("Ghoulcaller Gisa", "gisa", 1, 0, 299, "deck", ["d1"]), T("Primeval Titan", "astral", 1, 0, 1899, "deck", ["d1"], true), T("Dina, Essence Brewer", "dina", 1, 0, 59, "deck", ["d1"]),
  T("Sai, Master Thopterist", "sai", 2, 0, 249, "deck", ["d1", "d2"]), T("Quintorius, History Chaser", "quintorius", 1, 0, 189, "deck", ["d2"]), T("Zada, Hedron Grinder", "zada", 1, 0, 99, "deck", ["d2"]),
];
function Page() {
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} badges={undefined} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} friendsMoment={false} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={{ totalCards: 4004, uniqueCards: 3003 }} lastUpdatedLabel="Dec 16" editEnabled historyHasEntries wishlistEnabled />
          <WishlistView tiles={ALL as any} notices={[]} hasFriend decks={DECKS} />
        </main>
      </div>
      <TabBar locked={false} badges={undefined} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
