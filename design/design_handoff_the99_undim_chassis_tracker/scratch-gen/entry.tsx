if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import type { BrowseListCard } from "@/lib/collection/browse";
import { PlaySurface } from "@/components/tracker/play-surface";
import { WhoSheet } from "@/components/tracker/who-sheet";
import { named } from "@/lib/person-name/mint";

const FIX: any = (window as any).FIX;
const K: string = FIX.kind ?? "cards";
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const realFetch = window.fetch;
(window as any).fetch = (u: any, i: any) => {
  // The rows a filter reached are still arriving: held, so the list stays busy.
  if (String(u).includes("/api/collection-fields")) return new Promise(() => {});
  return realFetch(u, i);
};
(globalThis as any).__act = {
  refreshCollectionHeader: async () => ({ stats: { totalCards: 18, uniqueCards: 13, tokens: 10 }, lastUpdatedLabel: "today", historyHasEntries: true }),
  ...(FIX.hangSave ? { saveTableResultAction: () => new Promise(() => {}) } : {}),
};

const withheld = new Set<string>(FIX.withheld ?? []);
const C = (name: string, typeLine: string, ci: string[], img: string | null, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare"): BrowseListCard => {
  const row: any = { oracleId: "c-" + name.toLowerCase().replace(/\W+/g, "-"), name, typeLine, manaCost: null, rarity, colorIdentity: ci, imageUri: img ? art(img) : null, printedName: null, quantity: q, setCounts: [[set, q]], primarySetCode: set };
  return withheld.has(name) ? { ...row, withheld: true } : row;
};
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
  const rows = [...CARDS, ...TOKS].sort((a, b) => a.name.localeCompare(b.name));
  const fetchCard = React.useCallback(async (id: string) => ({ ...rows.find((x) => x.oracleId === id)!, oracleText: null, keywords: [], cmc: 0, printings: [], setCodes: [], preferredPrinting: null, availability: null } as any), []);
  const stats = { totalCards: 18, uniqueCards: 13, tokens: 10 };
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={stats as any} lastUpdatedLabel="today" editEnabled historyHasEntries preconPick scan wishlistEnabled />
          <ZoneProvider zone="America/Denver">
            <CardDetailProvider fetchCard={fetchCard} collectionEdit>
              <section className="flex flex-col">
                <CollectionBrowser cards={rows as any} ownedSets={[]} availabilityOk={FIX.availabilityOk ?? true} viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
              </section>
            </CardDetailProvider>
          </ZoneProvider>
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}

function Track() {
  const seats = FIX.seats;
  const game = { config: { tableId: "t1", startingLife: 40, seats: seats.map((s: any) => ({ seat: s.seat, commanders: s.partner ? 2 : 1 })), first: 1, layout: FIX.layout, startedAt: Date.now() - 41 * 60000, snapshot: { players: seats, roster: "r" } }, log: FIX.log };
  localStorage.setItem("the99.tracker.t1", JSON.stringify({ v: 1, game, expiresAt: Date.now() + 3_600_000 }));
  return (
    <div data-full-screen="" className="flex w-full flex-1 flex-col" style={{ height: "100dvh" }}>
      <PlaySurface tableId="t1" roster="r" expiresAt={Date.now() + 3_600_000} seats={seats} backHref="/friends/table/t1" logHref={null} podName="Thursday night" />
    </div>
  );
}

const FRIENDS = [
  ["Colin", "ghalta", "Ghalta Stompy", "Ghalta, Primal Hunger"], ["Peter", "zimone", "Zimone Lands", "Zimone, Mystery Unraveler"], ["Max", "giada", "Giada Angels", "Giada, Font of Hope"],
  ["Dee", "dina", "Dina Drain", "Dina, Soul Steeper"], ["Sam", "rootha", "Rootha Spells", "Rootha, Mercurial Artist"], ["Avery", "lathliss", "Lathliss Dragons", "Lathliss, Dragon Queen"], ["Jo", "gisa", "Gisa Zombies", "Gisa, the Hellraiser"],
].map(([n, a, d, c], i) => ({ publicId: "p" + i, displayName: named(n), art: art(a), start: "d" + i, decks: [{ deckId: "d" + i, name: named(d), commanderName: c, artCropUri: art(a) }] }));
function Who() {
  const seated = FIX.seated ?? 5;
  const initial = [{ kind: "you", deck: "mine" }, ...FRIENDS.slice(0, seated).map((f) => ({ kind: "friend", publicId: f.publicId, deck: f.start }))] as any;
  return (
    <div className="flex min-h-dvh flex-1 bg-[color:var(--bg)]">
      <WhoSheet decks={[{ deckId: "mine", name: "Sai Thopters", commanderName: "Sai, Master Thopterist", artCropUri: art("sai") }] as any} start="mine" ownArt={art("sai")} friends={FRIENDS as any} initial={initial} onClose={() => {}} onDone={async () => "done"} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(K === "track" ? <Track /> : K === "who" ? <Who /> : <CardsPage />);
