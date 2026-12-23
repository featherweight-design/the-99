if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
import * as React from "react";
import { TargetsProvider } from "@/components/discovery/targets-provider";
import { FirstRunTour } from "@/components/discovery/first-run-tour";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import type { BrowseListCard } from "@/lib/collection/browse";
import { DecksView } from "@/components/decks/decks-view";
import { CardFan } from "@/components/marks";
import { CollectionEmptyDoors } from "@/components/collection/collection-empty-doors";
import { EmptyState, EmptyStateBody, EmptyStateTitle } from "@/components/ui/empty-state";
import { collectionPlaceCopy } from "@/lib/copy/collection-browse";
import { collectionEditCopy } from "@/lib/copy/collection-edit";


const FIX: any = (window as any).FIX;
const S: string = FIX.state ?? "rest";
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
HTMLAnchorElement.prototype.click = function () {};

const C = (name: string, typeLine: string, ci: string[], img: string | null, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare"): BrowseListCard => ({
  oracleId: "c-" + name.toLowerCase().replace(/\W+/g, "-"), name, typeLine, manaCost: null, rarity, colorIdentity: ci, imageUri: img ? art(img) : null, printedName: null, quantity: q, setCounts: [[set, q]], primarySetCode: set,
} as any);
const TK = (name: string, typeLine: string, colors: string[], img: string | null, set: string, q: number): BrowseListCard => ({ ...C(name, typeLine, colors, img, set, q, "common"), oracleId: "t-" + name.toLowerCase(), kind: "token" } as any);
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic"),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon"),
  C("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", ["G"], "ghalta", "RIX", 2),
  C("Giada, Font of Hope", "Legendary Creature — Angel", ["W"], "giada", "SNC", 1),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic"),
  C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic"),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon"),
  C("Lathliss, Dragon Queen", "Legendary Creature — Dragon", ["R"], "lathliss", "M19", 1),
  C("Quintorius, Field Historian", "Legendary Creature — Elephant Cleric", ["R", "W"], "quintorius", "STX", 1, "uncommon"),
  C("Rootha, Mercurial Artist", "Legendary Creature — Human Shaman", ["U", "R"], "rootha", "STX", 1, "uncommon"),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1),
  C("Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", ["G", "U"], "zimone", "DSK", 1, "mythic"),
];
const TOKS = [
  TK("Elemental", "Token Creature — Elemental", ["R"], "t-elemental", "SLD", 2),
  TK("Goblin", "Token Creature — Goblin", ["R"], "t-goblin", "FRC", 1),
  TK("Thopter", "Token Artifact Creature — Thopter", [], "t-thopter", "FRA", 4),
  TK("Treasure", "Token Artifact — Treasure", [], "t-treasure", "SLD", 3),
];

function CardsPage() {
  const empty = S === "empty";
  const rows = empty ? [] : [...CARDS, ...TOKS].sort((a, b) => a.name.localeCompare(b.name));
  React.useEffect(() => {
    (globalThis as any).__act = {
      refreshCollectionHeader: async () => (S === "empty" ? { stats: { totalCards: 0, uniqueCards: 0, tokens: 0 }, lastUpdatedLabel: null, historyHasEntries: false } : { stats: { totalCards: 14, uniqueCards: 13, tokens: 10 }, lastUpdatedLabel: "today", historyHasEntries: true }),
    };
  }, []);
  const fetchCard = React.useCallback(async (id: string) => ({ ...rows.find((x) => x.oracleId === id)!, oracleText: null, keywords: [], cmc: 0, printings: [], setCodes: [], preferredPrinting: null, availability: null } as any), []);
  const stats = empty ? { totalCards: 0, uniqueCards: 0, tokens: 0 } : { totalCards: 14, uniqueCards: 13, tokens: 10 };
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={stats as any} lastUpdatedLabel={empty ? null : "today"} editEnabled historyHasEntries={!empty} preconPick scan wishlistEnabled />
          {empty ? (
            <section className="flex flex-col">
              <EmptyState className="md:p-[48px]">
                <CardFan variant="mobile" className="mb-[22px] md:hidden" />
                <CardFan variant="desktop" className="mb-[26px] hidden md:block" />
                <EmptyStateTitle level={2} className="text-[28px]">{collectionPlaceCopy.emptyTitle}</EmptyStateTitle>
                <EmptyStateBody className="mt-3 max-w-[420px] text-[16px]">{collectionEditCopy.ways.emptyBody}</EmptyStateBody>
                <CollectionEmptyDoors ways={{ precons: true }} scan />
              </EmptyState>
            </section>
          ) : (
          <ZoneProvider zone="America/Denver">
            <CardDetailProvider fetchCard={fetchCard} collectionEdit>
              <section className="flex flex-col">
                <CollectionBrowser cards={rows} ownedSets={[]} availabilityOk viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
              </section>
            </CardDetailProvider>
          </ZoneProvider>
          )}
          <CollectionEditToast />
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}




const NOW = "2026-12-07T12:00:00.000Z";
const DK = (id: string, name: string, cmd: string, ci: string[], a: string, over: any = {}): any => ({ id, name, commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: null, commanderArtCropUri: art("crop-" + a),
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: "Draft", bracket: null, built: 99, ownedCount: 99, toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null,
  createdAt: new Date("2026-08-01"), lastPlayedAt: null, lastEditedAt: new Date("2026-11-10"), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, notice: null, hiddenFromFriends: false, ...over });
(globalThis as any).__act = { ...((globalThis as any).__act ?? {}), chipAction: async () => ({ kind: "credits", label: "12 credits", line: null, hollow: false }) };
function DecksPage() {
  const list = [
    DK("d1", "Ashen Banner Parade", "Ashling, the Limitless", ["R"], "ashling", { statusPill: "Complete" }),
    DK("d2", "Primal Stampede", "Ghalta, Primal Hunger", ["G"], "ghalta", { statusPill: "To buy", ownedCount: 91, toBuyCount: 8 }),
    DK("d3", "Hellraiser Wakes", "Ghoulcaller Gisa", ["B"], "gisa", { statusPill: "Building", built: 84, ownedCount: 84 }),
    DK("d4", "Mystery Garden", "Zimone, Infinite Analyst", ["G", "U"], "zimone", { statusPill: "Draft", built: 41, ownedCount: 41 }),
    DK("d5", "Thopter Assembly", "Sai, Master Thopterist", ["U"], "sai", { statusPill: "Complete" }),
    DK("d6", "Dragon Court", "Lathliss, Dragon Queen", ["R"], "lathliss", { statusPill: "To buy", ownedCount: 95, toBuyCount: 4 }),
  ];
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <DecksView decks={list} folders={[]} shopping={{ byDeck: new Map(), total: { copies: 0, cents: 0, pricedCopies: 0 } } as any} buildable={9} cards={1284} now={NOW} friendPrefs={{ seeDecks: true, seeUnfinished: false } as any} lineup={{} as any} games={{} as any} />
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}
function TourPage() {
  return <TargetsProvider navLocked={false}><DecksPage /><FirstRunTour precons={false} credits={null} mode="dashboard" again /></TargetsProvider>;
}
createRoot(document.getElementById("root")!).render(FIX.kind === "tour" ? <TourPage /> : FIX.kind === "decks" ? <DecksPage /> : <CardsPage />);
