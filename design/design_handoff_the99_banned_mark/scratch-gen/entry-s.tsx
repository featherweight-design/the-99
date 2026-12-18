if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { StoreProvider } from "@/components/stores/store-provider";
import { SetGridClient } from "@/components/sets/set-grid-client";
import { SocialToast } from "@/components/social/social-toast";
import { placeCells } from "@/lib/sets/completion";
import { setPageCopy } from "@/lib/copy/set-collections";

const FIX: any = (window as any).FIX;
import CARDSJ from "./cards.json";
const CARDS = CARDSJ as [string, string][];
const STORE = FIX.store as "manapool" | "tcgplayer" | "cardkingdom";
const NOW = "2026-12-07T15:00:00Z";
const COLORS = [["W"], ["U"], ["B"], ["R"], ["G"], ["W", "U"], ["B", "G"], ["R", "W"]];
const RAR = ["common", "uncommon", "rare", "mythic"];
// Mana Pool's figure per card; TCGplayer ~9% under, Card Kingdom ~18% over (placeholders, as the store choice handoff).
const BASE = [129, 412, 89, 2350, 35, 640, 199, 58, 1475, 24, 310, 75, 999, 42, 185, 27, 530, 66, 1190, 49, 260, 33, 720, 91, 150, 38, 880, 54, 220, 29, 405, 61, 1640, 45, 170, 36, 99, 260, 72];
const MULT = { manapool: 1, tcgplayer: 0.91, cardkingdom: 1.18 } as const;
const OWNED = new Set([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 25, 27, 28, 30, 32, 34, 36]);
const owned = FIX.owned === "few" ? new Set([0, 2, 4, 7]) : OWNED;
// Not sold by the chosen store: these printings have no row from it.
const NOSALE: number[] = FIX.nosale ?? [];

const printings = CARDS.map(([k, name], i) => ({
  scryfallId: "p-" + k, oracleId: "o-" + k, collectorNumber: String(i + 1), name,
  imageUriSmall: `http://app.local/art/${k}.jpg`, imageUri: `http://app.local/art/${k}.jpg`, backImageUri: null,
  colorIdentity: COLORS[i % COLORS.length], rarity: RAR[(i * 7) % 4], booster: true, isVariant: false,
}));
const holdings = printings.filter((_, i) => owned.has(i)).map((p) => ({ oracleId: p.oracleId, collectorNumber: p.collectorNumber, finish: "nonfoil" as const }));
const prices = printings.flatMap((p, i) => {
  if (FIX.none || NOSALE.includes(i)) return [];
  return [{ scryfallId: p.scryfallId, cents: Math.round(BASE[i % BASE.length] * MULT[STORE]), foilCents: null, etchedCents: null, asOf: NOW }];
});

function Page() {
  const [toast, setToast] = React.useState<any>(FIX.toast ? { id: 1, text: FIX.toast } : null);
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} badges={undefined} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} friendsMoment={false} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={{ totalCards: 4493, uniqueCards: 2790 }} lastUpdatedLabel="today" editEnabled historyHasEntries scan wishlistEnabled />
          <div className="mx-auto w-full max-w-[1180px] px-[16px] pb-[40px] md:px-[34px]">
            <p className="pt-[16px] font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
              <a href="/collection/sets">{setPageCopy.breadcrumb("cmm")}</a>
            </p>
            <StoreProvider store={STORE} canChange>
              <SetGridClient code="cmm" name="Commander Masters" iconSvgUri={null} releasedAt="2023-08-04"
                cells={placeCells(printings as any, holdings).map((c: any) => (c.name === "Mana Crypt" && FIX.tree === "prop" ? { ...c, notLegal: true } : c))} prices={prices as any} newestAsOf={NOW}
                baseSetSize={printings.length} ownedFingerprint="" staleAsOf={null} />
            </StoreProvider>
          </div>
        </main>
      </div>
      <TabBar locked={false} badges={undefined} />
      <SocialToast toast={toast} onDone={() => {}} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
