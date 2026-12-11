import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import type { BrowseListCard, BrowseCard } from "@/lib/collection/browse";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { ScannerView } from "@/components/collection/scan/scanner-view";
import type { ScanPanel } from "@/components/collection/scan/scan-view";
import { createOutlineStore, outlineOf } from "@/lib/scan/outline";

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
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic"),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon"),
  C("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", ["G"], "ghalta", "RIX", 2),
  C("Giada, Font of Hope", "Legendary Creature — Angel", ["W"], "giada", "SNC", 1),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic"),
  C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic"),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon"),
  C("Lathliss, Dragon Queen", "Legendary Creature — Dragon", ["R"], "lathliss", "M19", 1),
  C("Miku", "Legendary Creature", ["U"], "miku", "SLD", 1),
  C("Quintorius, Field Historian", "Legendary Creature — Elephant Cleric", ["R", "W"], "quintorius", "STX", 1, "uncommon"),
  C("Rootha, Mercurial Artist", "Legendary Creature — Human Shaman", ["U", "R"], "rootha", "STX", 1, "uncommon"),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1),
  C("Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", ["G", "U"], "zimone", "DSK", 1, "mythic"),
];
const TOK_FEW = [
  TK("Elemental", "Token Creature — Elemental", ["R"], "t-elemental", "SLD", 2),
  TK("Goblin", "Token Creature — Goblin", ["R"], "t-goblin", "FRC", 1),
  TK("Thopter", "Token Artifact Creature — Thopter", [], "t-thopter", "FRA", 4),
  TK("Treasure", "Token Artifact — Treasure", [], "t-treasure", "SLD", 3),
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
            <CollectionBrowser cards={rows} ownedSets={[]} availabilityOk viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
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

// The camera, as a still: the token on a dark table, a little turned, as a hand holds it up.
function Feed({ img, blur = 0 }: { img: string; blur?: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: "radial-gradient(120% 90% at 50% 40%, #3a3430 0%, #1d1a18 60%, #121010 100%)" }}>
      <img
        src={art(img)}
        alt=""
        style={{
          position: "absolute", left: "50%", top: phone ? "38%" : "50%", width: phone ? 210 : 120, transform: "translate(-50%,-50%) rotate(-4deg)",
          borderRadius: phone ? 10 : 6, boxShadow: "0 18px 40px rgba(0,0,0,.6)", filter: blur ? `blur(${blur}px) brightness(.9)` : undefined,
        }}
      />
    </div>
  );
}

const G = (oracleId: string, name: string, typeLine: string, img: string, token = true) => ({ oracleId, name, typeLine, imageUri: art(img), ...(token ? { kind: "token" as const } : {}) });
const TREASURE = G("t-treasure", "Treasure", "Token Artifact — Treasure", "t-treasure");
const GOBLIN = G("t-goblin", "Goblin", "Token Creature — Goblin · 1/1", "t-goblin");
const ELEMENTAL = G("t-elemental", "Elemental", "Token Creature — Elemental · 1/1", "t-elemental");
const THOPTER = G("t-thopter", "Thopter", "Token Artifact Creature — Thopter · 1/1", "t-thopter");

// ---- Token scan pick (2026-12-11): the real Add cards sheet, its scanner drawn by the real ScannerView ----
import { AddCardsSheet } from "@/components/collection/add-cards-sheet";

const CARD_G = (oracleId: string, name: string, typeLine: string, img: string) => ({ oracleId, name, typeLine, imageUri: art(img) });
const PRELOAD: Record<string, any[]> = {
  // A session so far: three cards and a held Treasure, then a Goblin the reader had none of.
  session: [
    CARD_G("c-ghalta-primal-hunger", "Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", "ghalta"),
    CARD_G("c-sai-master-thopterist", "Sai, Master Thopterist", "Legendary Creature — Human Artificer", "sai"),
    { ...TREASURE, owned: 3 },
    CARD_G("c-zimone-mystery-unraveler", "Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", "zimone"),
    { ...GOBLIN, owned: 0 },
  ],
  cards: [
    CARD_G("c-ghalta-primal-hunger", "Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", "ghalta"),
    CARD_G("c-sai-master-thopterist", "Sai, Master Thopterist", "Legendary Creature — Human Artificer", "sai"),
  ],
  treasure: [
    CARD_G("c-ghalta-primal-hunger", "Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", "ghalta"),
    CARD_G("c-sai-master-thopterist", "Sai, Master Thopterist", "Legendary Creature — Human Artificer", "sai"),
    { ...TREASURE, owned: 3 },
  ],
};
const SET: Record<string, [string, string]> = { ghalta: ["RIX", "130"], sai: ["M19", "71"], zimone: ["DSK", "236"] };
const choiceFor = (oracleId: string) => {
  const img = oracleId.replace(/^c-/, "").split("-")[0];
  const [set, num] = SET[img] ?? ["SLD", "1"];
  return [{ scryfallId: "s-" + img, setCode: set, setName: null, collectorNumber: num, releasedAt: null, imageUri: art(img), flavorName: null, finishes: ["nonfoil", "foil"], owned: {} }];
};

function panelFor(listed: ReadonlyMap<string, number>): { panel: ScanPanel; img: string; blur?: number } {
  const pick = (gs: any[]): ScanPanel => ({ kind: "pickToken", guesses: gs, listed: gs.map((g) => listed.get(g.oracleId) ?? 0) });
  switch (FIX.panel) {
    case "pick": return { panel: pick([ELEMENTAL, GOBLIN, THOPTER]), img: "t-elemental" };
    case "pickTreasure": return { panel: pick([TREASURE, THOPTER, GOBLIN]), img: "t-treasure" };
    case "one": return { panel: pick([THOPTER]), img: "t-thopter" };
    case "added": return { panel: { kind: "added", name: "Goblin", owned: null }, img: "t-goblin" };
    case "addedHeld": return { panel: { kind: "added", name: "Treasure", owned: { have: 3, after: 4 } }, img: "t-treasure" };
    case "notSureCards": return { panel: { kind: "notSure", guesses: [CARD_G("c-sai", "Sai, Master Thopterist", "", "sai"), CARD_G("c-jace", "Jace, the Mind Sculptor", "", "jace"), CARD_G("c-zimone", "Zimone, Mystery Unraveler", "", "zimone")] as any, sleeves: false }, img: "t-thopter" };
    default: return { panel: { kind: "looking" }, img: "t-treasure" };
  }
}

function outlineStore() {
  const s = createOutlineStore();
  const bw = phone ? W : 436, bh = phone ? (FIX.h ?? 844) : 250;
  const cx = bw / 2, cy = phone ? bh * 0.38 : bh / 2, w = phone ? 210 : 120, h = w * 88 / 63;
  const a = (-4 * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: cx + x * co - y * si, y: cy + x * si + y * co }));
  s.setBox(bw, bh);
  s.show(outlineOf(pts, bw, bh, bw, bh));
  return s;
}

/** Stands in for CardScanner (camera, models): fills the list through the sheet's own onAdd, then draws ScannerView. */
export function StubScanner({ layout, listed, onAdd, onClose, onNoneOfThese }: any) {
  const started = React.useRef(false);
  const [ready, setReady] = React.useState(!(FIX.preload));
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      for (const g of PRELOAD[FIX.preload] ?? []) {
        const cap = { photo: g.imageUri, guesses: [{ oracleId: g.oracleId, name: g.name, imageUri: g.imageUri }] };
        const ch = choiceFor(g.oracleId);
        await onAdd(g, FIX.mode ?? "normal", cap, g.kind === "token" ? undefined : { choices: ch, printing: ch[0] });
      }
      setReady(true);
      if (FIX.closeScanner) onClose();
    })();
  }, []);
  const store = React.useMemo(outlineStore, []);
  const { panel, img, blur } = panelFor(listed);
  const noop = () => {};
  if (!ready) return null;
  return (
    <ScannerView
      layout={layout}
      screen={{ kind: "scanning", panel, dark: false }}
      mode={FIX.mode ?? "normal"}
      torch={{ available: true, on: false }}
      count={[...listed.values()].reduce((a: number, b: number) => a + b, 0)}
      feed={<Feed img={img} blur={blur} />}
      outline={store}
      onMode={noop} onTorch={noop} onClose={onClose} onReview={onClose} onHold={noop} onAdd={noop} onCancelHold={noop} onPick={noop}
      onNoneOfThese={onNoneOfThese} onSkip={noop}
    />
  );
}

function SheetScene() {
  React.useEffect(() => {
    const g: any = globalThis;
    g.__act = {
      ...(g.__act ?? {}),
      loadPrintingChoices: async (id: string) => choiceFor(id),
      searchCollectionCards: async (q: string) => /thop/i.test(q) ? [{ oracleId: "c-sai", name: "Sai, Master Thopterist", flavorName: null, typeLine: "Legendary Creature — Human Artificer", imageUri: art("sai"), owned: 1 }] : [],
      searchCollectionTokenNames: async (q: string) => /thop/i.test(q) ? [{ tokenOracleId: "t-thopter", name: "Thopter", typeLine: "Token Artifact Creature — Thopter", imageUri: art("t-thopter"), owned: 4 }] : [],
      addToCollection: FIX.save === "fail" ? async () => { throw new Error("offline"); } : async () => ({ applied: { id: "e1", placed: null } }),
    };
  }, []);
  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <main><CardsPage /></main>
      <AddCardsSheet mode="add" onClose={() => {}} totalCards={2790} scan initialScan={!FIX.noScan} />
    </div>
  );
}

(globalThis as any).__Scanner = StubScanner;
createRoot(document.getElementById("root")!).render(<SheetScene />);
