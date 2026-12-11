import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import type { BrowseListCard, BrowseCard } from "@/lib/collection/browse";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const copy = collectionEditCopy.add;

// Cards, with the reader's tokens among them (R2): plain cards with art, tokens with the four token arts and colour grounds.
const C = (name: string, typeLine: string, ci: string[], img: string | null, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare"): BrowseListCard => ({
  oracleId: "c-" + name.toLowerCase().replace(/\W+/g, "-"), name, typeLine, manaCost: null, rarity, colorIdentity: ci, imageUri: img ? art(img) : null, printedName: null, quantity: q, setCounts: [[set, q]], primarySetCode: set,
});
const TK = (name: string, typeLine: string, colors: string[], img: string | null, set: string, q: number): BrowseListCard => ({
  ...C(name, typeLine, colors, img, set, q, "common"), oracleId: "t-" + name.toLowerCase().replace(/\W+/g, "-"), kind: "token",
});
// F(card, foil copies, etched?, other?): `foil` is the drawn printing's film, worked out by the rule under test.
// FIX.rule "sole" = main (every copy of the drawn printing foil), "held" = proposed (any copy of the drawn printing foil).
// `other` puts the foil copies in a printing the tile does not draw: no film under either rule.
const F = (c: BrowseListCard, copies: number, etched?: boolean, other?: boolean): BrowseListCard => {
  const all = copies >= c.quantity;
  const film = other ? undefined : all || FIX.rule === "held" ? (etched ? "etched" : "foil") : undefined;
  return { ...c, foilCopies: copies, ...(etched ? { foilEtched: copies } : {}), ...(film ? { foil: film } : {}) } as any;
};
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic"),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon"),
  F(C("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", ["G"], "ghalta", "RIX", 3), 1),
  F({ ...C("Giada, Font of Hope", "Legendary Creature — Angel", ["W"], "giada", "SNC", 2), availability: { owned: 2, hard: 2, soft: 0, free: 0, claims: [] } as any }, 1, false, true),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic"),
  F(C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic"), 1),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon"),
  F(C("Lathliss, Dragon Queen", "Legendary Creature — Dragon", ["R"], "lathliss", "M19", 1), 1, true),
  F(C("Miku", "Legendary Creature", ["U"], "miku", "SLD", 3), 2, true),
  C("Quintorius, Field Historian", "Legendary Creature — Elephant Cleric", ["R", "W"], "quintorius", "STX", 1, "uncommon"),
  C("Rootha, Mercurial Artist", "Legendary Creature — Human Shaman", ["U", "R"], "rootha", "STX", 1, "uncommon"),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1),
  F(C("Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", ["G", "U"], "zimone", "DSK", 12, "mythic"), 3),
];
const TOK_FEW = [
  TK("Elemental", "Token Creature — Elemental", ["R"], "t-elemental", "SLD", 2),
  TK("Goblin", "Token Creature — Goblin", ["R"], "t-goblin", "FRC", 1),
  TK("Thopter", "Token Artifact Creature — Thopter", [], "t-thopter", "FRA", 4),
  F(TK("Treasure", "Token Artifact — Treasure", [], "t-treasure", "SLD", 3), 1),
];
const TOK_MANY = [
  ...TOK_FEW,
  TK("Angel", "Token Creature — Angel", ["W"], null, "TC16", 1),
  TK("Beast", "Token Creature — Beast", ["G"], null, "TC21", 2),
  TK("Blood", "Token Artifact — Blood", [], null, "TVOW", 2),
  TK("Clue", "Token Artifact — Clue", [], null, "TMKM", 3),
  TK("Dragon", "Token Creature — Dragon", ["R"], null, "TCMM", 1),
  TK("Food", "Token Artifact — Food", [], null, "TWOE", 2),
  TK("Human Soldier", "Token Creature — Human Soldier", ["W"], null, "TIKO", 6),
  TK("Insect", "Token Creature — Insect", ["G"], null, "TMH3", 3),
  TK("Saproling", "Token Creature — Saproling", ["G"], null, "TDMU", 8),
  TK("Soldier", "Token Creature — Soldier", ["W"], null, "TC20", 10),
  TK("Spirit", "Token Creature — Spirit", ["W"], null, "TMID", 4),
  TK("Squirrel", "Token Creature — Squirrel", ["G"], null, "TBLB", 2),
  TK("Zombie", "Token Creature — Zombie", ["B"], null, "TMOC", 12),
];

// What card details read for a token (`loadTokenDetail`, R2: `quantity` is the reader's count).
function tokenDetail(c: BrowseListCard, count: number): BrowseCard {
  return {
    kind: "token", oracleId: c.oracleId, name: c.name, typeLine: c.typeLine, manaCost: null, cmc: 0,
    oracleText: null,
    keywords: [], rarity: "common", colorIdentity: c.colorIdentity, imageUri: c.imageUri, printedName: null, layout: "token", backImageUri: null,
    quantity: count, availability: null, commanderLegal: false, hasDecks: false, prices: null,
    printings: [{ scryfallId: "s-" + c.oracleId, setCode: c.primarySetCode, collectorNumber: "2931", quantity: count, imageUri: c.imageUri, finishes: ["nonfoil"] } as any],
    setCodes: [c.primarySetCode], primarySetCode: c.primarySetCode, preferredPrinting: null, tokenBuyUrl: "https://manapool.com", priceStore: "manapool",
  } as any;
}

function CardsPage() {
  const toks = FIX.tokens === "none" ? [] : FIX.tokens === "many" ? TOK_MANY : TOK_FEW;
  const [live, setLive] = React.useState(new Map<string, number>());
  const rows = React.useMemo(() => [...CARDS, ...toks].flatMap((c) => { const q = live.get(c.oracleId); return q === 0 ? [] : [q ? { ...c, quantity: q, setCounts: [[c.primarySetCode, q]] as [string, number][] } : c]; }).sort((a, b) => a.name.localeCompare(b.name)), [live]);
  const counts = React.useRef(new Map(toks.map((t) => [t.oracleId, t.quantity])));
  React.useEffect(() => {
    const g: any = globalThis;
    g.__act = {
      loadEditSheet: async (id: string) => {
        const t = toks.find((x) => x.oracleId === id)!;
        const p = { scryfallId: "s-" + id, setCode: t.primarySetCode, setName: null, collectorNumber: "2931", releasedAt: null, imageUri: t.imageUri, flavorName: null, finishes: ["nonfoil", "foil"], owned: { nonfoil: t.quantity } };
        return { choices: [p], holdings: [{ setCode: t.primarySetCode, collectorNumber: "2931", finish: "nonfoil", quantity: t.quantity, condition: null }] };
      },
      editCollection: FIX.edit === "hang" ? () => new Promise(() => {}) : FIX.edit === "fail" ? async () => { throw new Error("offline"); } : async (_id: string, rows: any[]) => {
        const r = rows[0]; if (r) { counts.current.set("t-treasure", r.quantity); setLive(new Map([["t-treasure", r.quantity]])); }
        return { applied: { id: "e1" } };
      },
      settleCollectionWrite: async () => ({ ok: true }),
      refreshCollectionHeader: async () => ({ stats: { totalCards: 2790, uniqueCards: 1984 }, lastUpdatedLabel: "today", historyHasEntries: true }),
    };
  }, []);
  const fetchCard = React.useCallback(async (id: string) => {
    const c = rows.find((x) => x.oracleId === id)!;
    return c.kind === "token" ? tokenDetail(c, counts.current.get(id) ?? c.quantity) : ({ ...c, oracleText: null, keywords: [], cmc: 0, printings: [], setCodes: [c.primarySetCode], preferredPrinting: null, availability: null } as any);
  }, []);
  const stats = { totalCards: 2790, uniqueCards: 1984 };
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg)" }}>
      {phone && <TopBar />}
      <CollectionPlaceHead stats={stats} lastUpdatedLabel="today" editEnabled historyHasEntries preconPick scan wishlistEnabled />
      <ZoneProvider zone="America/Denver">
        <CardDetailProvider fetchCard={fetchCard} collectionEdit>
          <section className="flex flex-col">
            <CollectionBrowser cards={rows} ownedSets={[]} availabilityOk={true} viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
          </section>
        </CardDetailProvider>
      </ZoneProvider>
      <CollectionEditToast />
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
        <span className="flex h-[44px] w-[44px] items-center justify-center text-[color:var(--fg-muted)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        </span>
        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[color:var(--border-strong)] text-[13px] text-[color:var(--fg-muted)]">?</span>
        <span className="h-[38px] w-[38px] rounded-[12px] border-[1.5px] border-[color:var(--accent)] bg-[color:var(--elevated)]" />
      </div>
    </header>
  );
}

createRoot(document.getElementById("root")!).render(<CardsPage />);
