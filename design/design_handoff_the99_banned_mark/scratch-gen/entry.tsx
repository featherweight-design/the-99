import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { ZoneProvider } from "@/components/zone-context";
import type { BrowseListCard, BrowseCard } from "@/lib/collection/browse";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
type X = { oracle?: string; cost?: string | null; facts?: string[]; printed?: string | null; legal?: boolean; set?: string; cn?: string; setName?: string };
const D: Record<string, X> = {};
const C = (name: string, typeLine: string, ci: string[], img: string, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare", x: X = {}): BrowseListCard => {
  const id = "c-" + name.toLowerCase().replace(/\W+/g, "-");
  D[id] = x;
  return { oracleId: id, name, typeLine, manaCost: x.cost ?? null, rarity, colorIdentity: ci, imageUri: art(img), printedName: x.printed ?? null, quantity: q, setCounts: [[set, q]], primarySetCode: set, ...(x.facts ? { facts: x.facts as any } : {}), ...(x.legal === false ? { notLegal: true } : {}) } as any;
};
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic", { cost: "{2}{R}{R}" }),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon", { cost: "{B}{G}" }),
  C("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", ["G"], "ghalta", "RIX", 2, "rare", { cost: "{10}{G}{G}" }),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic", { cost: "{3}{B}{B}" }),
  C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic", { cost: "{2}{U}{U}", facts: ["gameChanger"] }),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon", { cost: "{W}{B}" }),
  C("Mana Crypt", "Artifact", [], "crypt", "2XM", 1, "mythic", { cost: "{0}", legal: false, oracle: "At the beginning of your upkeep, flip a coin. If you lose the flip, this artifact deals 3 damage to you.\n{T}: Add {C}{C}.", set: "2XM", cn: "270", setName: "Double Masters" }),
  C("Primeval Titan", "Creature — Giant", ["G"], "astral", "FCA", 1, "mythic", { cost: "{4}{G}{G}", printed: "Astral Titan", legal: false, oracle: "Trample\nWhenever this creature enters or attacks, you may search your library for up to two land cards, put them onto the battlefield tapped, then shuffle.", set: "FCA", cn: "48", setName: "Final Fantasy: Through the Ages" }),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1, "rare", { cost: "{2}{U}" }),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1, "rare", { cost: "{3}{R}" }),
];
const ILLEGAL = CARDS.filter((c) => D[c.oracleId].legal === false).map((c) => c.oracleId);

function CardsPage() {
  React.useEffect(() => {
    (globalThis as any).__act = {
      settleCollectionWrite: async () => ({ ok: true }),
      refreshCollectionHeader: async () => ({ stats: { totalCards: 2790, uniqueCards: 1984 }, lastUpdatedLabel: "today", historyHasEntries: true }),
    };
  }, []);
  const fetchCard = React.useCallback(async (id: string) => {
    const c = CARDS.find((x) => x.oracleId === id)!;
    const x = D[id];
    const set = x.set ?? c.primarySetCode;
    return ({
      ...c, oracleText: x.oracle ?? null, keywords: x.oracle?.startsWith("Trample") ? ["Trample"] : [], cmc: 6, layout: "normal", backImageUri: null,
      availability: null, commanderLegal: x.legal !== false, hasDecks: true, fitsRead: true, prices: null,
      printings: [{ scryfallId: "p-" + id, setCode: set, setName: x.setName ?? "Set", collectorNumber: x.cn ?? "1", releasedAt: "2025-12-05", quantity: c.quantity, finishes: { nonfoil: c.quantity }, imageUri: c.imageUri, hasOwnArt: true, printedName: x.printed ?? null }],
      setCodes: [set], preferredPrinting: null,
    } as any) as BrowseCard;
  }, []);
  const stats = { totalCards: 2790, uniqueCards: 1984 };
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg)" }}>
      {phone && <TopBar />}
      <CollectionPlaceHead stats={stats} lastUpdatedLabel="today" editEnabled historyHasEntries preconPick scan wishlistEnabled />
      <ZoneProvider zone="America/Denver">
        <CardDetailProvider fetchCard={fetchCard} collectionEdit>
          <section className="flex flex-col">
            <CollectionBrowser cards={CARDS} ownedSets={[]} availabilityOk={true} findADeck={{ hasDeck: true, illegal: ILLEGAL }} viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
          </section>
        </CardDetailProvider>
      </ZoneProvider>
    </div>
  );
}

function TopBar() {
  return (
    <header className="flex items-center justify-between bg-[color:var(--bg)] px-5 pt-5 pb-[14px]" style={{ borderBottom: "1px solid var(--border)" }}>
      <div className="flex items-end gap-[3px]">
        <span className="pb-1" style={{ fontFamily: "var(--font-mono)", fontSize: 9, letterSpacing: "0.4em", color: "var(--accent-text)" }}>THE</span>
        <span className="font-display text-[24px] font-bold leading-none text-[color:var(--fg)]">99</span>
      </div>
      <div className="flex items-center gap-[6px]">
        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[color:var(--border-strong)] text-[13px] text-[color:var(--fg-muted)]">?</span>
        <span className="h-[38px] w-[38px] rounded-[12px] border-[1.5px] border-[color:var(--accent)] bg-[color:var(--elevated)]" />
      </div>
    </header>
  );
}
createRoot(document.getElementById("root")!).render(<CardsPage />);
