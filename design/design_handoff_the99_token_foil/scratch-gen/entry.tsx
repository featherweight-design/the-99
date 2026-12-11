import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import type { BrowseListCard, BrowseCard } from "@/lib/collection/browse";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;

// Token foil round: Treasure / Thopter / Goblin carry the three states (FIX.tre / thp / gob = [total, foil]).
const C = (name: string, typeLine: string, ci: string[], img: string | null, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare"): BrowseListCard => ({
  oracleId: "c-" + name.toLowerCase().replace(/\W+/g, "-"), name, typeLine, manaCost: null, rarity, colorIdentity: ci, imageUri: img ? art(img) : null, printedName: null, quantity: q, setCounts: [[set, q]], primarySetCode: set,
});
const PROP = FIX.tree === "prop";
type Hold = [number, number]; // total, foil
const H = (k: string, d: Hold): Hold => (FIX[k] as Hold) ?? d;
const foilFields = (h: Hold) => (!PROP || h[1] === 0 ? {} : { foilCopies: h[1], ...(h[1] >= h[0] ? { foil: "foil" as const } : {}) });
const TK = (name: string, typeLine: string, colors: string[], img: string | null, set: string, h: Hold): BrowseListCard => ({
  ...C(name, typeLine, colors, img, set, h[0], "common"), oracleId: "t-" + name.toLowerCase().replace(/\W+/g, "-"), kind: "token", ...foilFields(h),
});
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic"),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon"),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic"),
  C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic"),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon"),
  C("Lathliss, Dragon Queen", "Legendary Creature — Dragon", ["R"], "lathliss", "M19", 1),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1),
];
const SETS: Record<string, string> = { "t-treasure": "SLD", "t-thopter": "FRA", "t-goblin": "FRC", "t-elemental": "SLD" };

function CardsPage() {
  const [hold, setHold] = React.useState(() => new Map<string, Hold>([
    ["t-treasure", H("tre", [3, 0])], ["t-thopter", H("thp", [4, 0])], ["t-goblin", H("gob", [1, 0])], ["t-elemental", H("ele", [2, 0])],
  ]));
  const holdRef = React.useRef(hold); holdRef.current = hold;
  const toks = React.useMemo(() => [
    TK("Elemental", "Token Creature — Elemental", ["R"], "t-elemental", "SLD", hold.get("t-elemental")!),
    TK("Goblin", "Token Creature — Goblin", ["R"], "t-goblin", "FRC", hold.get("t-goblin")!),
    TK("Thopter", "Token Artifact Creature — Thopter", [], "t-thopter", "FRA", hold.get("t-thopter")!),
    TK("Treasure", "Token Artifact — Treasure", [], "t-treasure", "SLD", hold.get("t-treasure")!),
  ], [hold]);
  const rows = React.useMemo(() => [...CARDS, ...toks].filter((c) => c.quantity > 0).sort((a, b) => a.name.localeCompare(b.name)), [toks]);
  const rowsRef = React.useRef(rows); rowsRef.current = rows;

  React.useEffect(() => {
    const g: any = globalThis;
    g.__act = {
      loadTokenEditSheet: async (id: string) => {
        const [total, foil] = holdRef.current.get(id)!;
        const set = SETS[id];
        const choice = { scryfallId: "s-" + id, setCode: set, setName: "Secret Lair Drop", collectorNumber: "2931", releasedAt: null, imageUri: art(id), finishes: id === "t-elemental" ? ["nonfoil"] : ["nonfoil", "foil"], owned: total, ownedByFinish: { ...(total - foil > 0 ? { nonfoil: total - foil } : {}), ...(foil > 0 ? { foil } : {}) } };
        const holdings = PROP
          ? [...(total - foil > 0 ? [{ tokenPrintingId: "s-" + id, finish: "nonfoil", quantity: total - foil }] : []), ...(foil > 0 ? [{ tokenPrintingId: "s-" + id, finish: "foil", quantity: foil }] : [])]
          : [{ tokenPrintingId: "s-" + id, quantity: total }];
        if (FIX.hangLoad) return new Promise(() => {});
        return { choices: [choice], holdings, total };
      },
      editCollection: FIX.edit === "hang" ? () => new Promise(() => {}) : FIX.edit === "fail" ? async () => { throw new Error("offline"); } : async (_id: string, _rows: any[], _a: any, _b: any, _c: any, tokens: any[]) => {
        const t = tokens?.[0];
        if (t) setHold((m) => new Map(m).set(t.tokenOracleId, [t.quantity, t.foil ?? 0]));
        return { applied: { id: "e1" } };
      },
      settleCollectionWrite: async () => ({ ok: true }),
      refreshCollectionHeader: async () => ({ stats: { totalCards: 2790, uniqueCards: 1984 }, lastUpdatedLabel: "today", historyHasEntries: true }),
    };
  }, []);

  const fetchCard = React.useCallback(async (id: string) => {
    const c = rowsRef.current.find((x) => x.oracleId === id)!;
    if (c.kind !== "token") return ({ ...c, oracleText: null, keywords: [], cmc: 0, printings: [], setCodes: [c.primarySetCode], preferredPrinting: null, availability: null } as any);
    const [total, foil] = holdRef.current.get(id)!;
    const finishes = PROP ? { ...(total - foil > 0 ? { nonfoil: total - foil } : {}), ...(foil > 0 ? { foil } : {}) } : { nonfoil: total };
    return {
      kind: "token", oracleId: c.oracleId, name: c.name, typeLine: c.typeLine, manaCost: null, cmc: 0,
      oracleText: c.name === "Treasure" ? "{T}, Sacrifice this artifact: Add one mana of any color." : null,
      keywords: [], rarity: "common", colorIdentity: c.colorIdentity, imageUri: c.imageUri, printedName: null, layout: "token", backImageUri: null,
      quantity: total, availability: null, commanderLegal: false, hasDecks: false, prices: null,
      foil: PROP && foil >= total ? "foil" : undefined,
      printings: [{ scryfallId: "s-" + c.oracleId, setCode: c.primarySetCode, setName: "Secret Lair Drop", collectorNumber: "2931", quantity: total, imageUri: c.imageUri, hasOwnArt: true, finishes, releasedAt: null }],
      setCodes: [c.primarySetCode], primarySetCode: c.primarySetCode, preferredPrinting: null, tokenBuyUrl: "https://manapool.com", priceStore: "manapool",
    } as any as BrowseCard;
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
