import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import type { BrowseListCard, BrowseCard } from "@/lib/collection/browse";
import { ScannerView } from "@/components/collection/scan/scanner-view";
import type { ScanPanel } from "@/components/collection/scan/scan-view";
import { AddLine } from "@/components/collection/add-line";
import { ResultRow } from "@/components/collection/add-cards-sheet";
import { summarize, type AddLineState } from "@/lib/collection/add-lines";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { PRIMARY } from "@/components/ui/button";
import { DeckTokensProvider } from "@/components/decks/deck-tokens-context";
import { TokensGroup } from "@/components/decks/tokens-group";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { createOutlineStore, outlineOf } from "@/lib/scan/outline";
import { TokenHeldToast } from "@/components/decks/token-held-toast";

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

function scanPanel(): { panel: ScanPanel; img: string; blur?: number } {
  switch (FIX.panel) {
    case "hit": return { panel: { kind: "sure", guess: TREASURE, held: false, again: null }, img: "t-treasure" };
    case "held": return { panel: { kind: "sure", guess: TREASURE, held: true, again: null }, img: "t-treasure" };
    case "added": return { panel: { kind: "added", name: "Treasure token" }, img: "t-treasure" };
    case "ambiguous": return { panel: { kind: "notSure", guesses: [ELEMENTAL, GOBLIN, THOPTER], sleeves: true }, img: "t-elemental", blur: 1.6 };
    case "notfound": return { panel: { kind: "notSure", guesses: [G("c-sai", "Sai, Master Thopterist", "Legendary Creature — Human Artificer", "sai", false), G("c-jace", "Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", "jace", false), G("c-zimone", "Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", "zimone", false)], sleeves: false }, img: "t-thopter" };
    default: return { panel: { kind: "looking" }, img: "t-treasure" };
  }
}

function outline() {
  const s = createOutlineStore();
  const bw = phone ? W : 436, bh = phone ? (FIX.h ?? 844) : 250;
  const cx = bw / 2, cy = phone ? bh * 0.38 : bh / 2, w = phone ? 210 : 120, h = w * 88 / 63;
  const a = (-4 * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: cx + x * co - y * si, y: cy + x * si + y * co }));
  s.setBox(bw, bh);
  s.show(outlineOf(pts, bw, bh, bw, bh));
  return s;
}

const noop = () => {};
function Scanner() {
  const { panel, img, blur } = scanPanel();
  const store = React.useMemo(outline, []);
  return (
    <ScannerView
      layout={phone ? "phone" : "desk"}
      screen={{ kind: "scanning", panel, dark: false }}
      mode={FIX.mode ?? "normal"}
      torch={{ available: true, on: false }}
      count={FIX.count ?? 2}
      feed={<Feed img={img} blur={blur} />}
      outline={store}
      onMode={noop} onTorch={noop} onClose={noop} onReview={noop} onHold={noop} onAdd={noop} onCancelHold={noop} onPick={noop} onNoneOfThese={noop}
    />
  );
}

const P = (set: string, num: string, img: string) => ({ scryfallId: set + num, setCode: set, setName: null, collectorNumber: num, releasedAt: null, imageUri: art(img), flavorName: null, finishes: ["nonfoil"], owned: {} });
const scanOf = (img: string, name: string) => ({ photo: art(img), guesses: [{ oracleId: "o-" + img, name, imageUri: art(img) }] });
const L = (id: string, name: string, img: string, set: string, num: string, q: number, token: boolean, owned = 0): AddLineState => {
  const p = { ...(P(set, num, img) as any), owned: owned ? { nonfoil: owned } : {} };
  return { id, oracleId: "o-" + img, name, imageUri: art(img), choices: [p], printing: p, finish: "nonfoil", quantity: q, scan: scanOf(img, name), ...(token ? { kind: "token" as const } : {}) };
};

function Sheet() {
  const scanning = FIX.sheet === "scan";
  const search = FIX.sheet === "search";
  const lines: AddLineState[] = FIX.sheet === "review" || scanning ? [
    L("tr", "Treasure", "t-treasure", "SLD", "2931", 2, true, 3),
    L("go", "Goblin", "t-goblin", "FRC", "9", 1, true),
    L("gh", "Ghalta, Primal Hunger", "ghalta", "RIX", "130", 1, false),
  ] : [];
  const stats = summarize(lines);
  const results: any[] = [
    { oracleId: "t-thopter", name: "Thopter", flavorName: null, typeLine: "Token Artifact Creature — Thopter · 1/1", imageUri: art("t-thopter"), owned: 4, kind: "token" },
    { oracleId: "c-sai", name: "Sai, Master Thopterist", flavorName: null, typeLine: "Legendary Creature — Human Artificer", imageUri: art("sai"), owned: 1 },
  ];
  return (
    <div role="dialog" className="fixed inset-0 z-50 flex flex-col border-0 border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] md:inset-y-0 md:left-auto md:right-0 md:w-[480px] md:border-l md:shadow-[-24px_0_60px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-[12px] px-[18px] pb-[12px] pt-[16px] md:px-[22px] md:pb-[14px] md:pt-[20px]">
        <h2 className="m-0 flex-1 font-display text-[19px] font-bold md:text-[21px]">{copy.title}</h2>
        <button type="button" className="flex h-[44px] w-[44px] items-center justify-center rounded-[10px] bg-[color:var(--elevated)] text-[color:var(--fg-muted)] md:h-[34px] md:w-[34px] md:rounded-[8px]">{"✕"}</button>
      </div>
      {scanning && !phone ? <Scanner /> : (
        <div className="flex items-center gap-[8px] px-[18px] md:px-[22px]">
          <div className="flex h-[48px] min-w-0 flex-1 items-center gap-[8px] rounded-[8px] border border-solid px-[12px] text-[16px] md:h-[46px] md:text-[14px]" style={{ borderColor: search ? "var(--accent)" : "var(--border)", background: "var(--surface-sunken)", color: search ? "var(--fg)" : "var(--fg-faint)" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>{search ? "Thopter" : copy.searchPlaceholder}
          </div>
          <button type="button" className="inline-flex h-[48px] flex-none items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] text-[15px] font-medium text-[color:var(--fg)] md:h-[46px] md:text-[14px]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            {collectionEditCopy.scan.press}
          </button>
        </div>
      )}
      <div className={`min-h-0 flex-1 overflow-y-auto px-[18px] pb-[12px] md:px-[22px] ${scanning && !phone ? "pt-[10px]" : "pt-[12px]"}`}>
        {search ? (
          <ul className="m-0 flex list-none flex-col gap-[6px] p-0">
            {results.map((r, i) => <ResultRow key={r.oracleId} id={"r" + i} result={r} query="Thopter" active={i === 0} onHover={noop} onPick={noop} />)}
          </ul>
        ) : (
          <>
            <div className="flex items-baseline gap-[10px] pb-[6px] pt-[6px]">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.listHeading(lines.length)}</span>
              <span className="ml-auto hidden text-[10px] text-[color:var(--fg-locked)] md:inline">{copy.newestFirst}</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
              {lines.map((l) => (
                <AddLine key={l.id} line={l} picking={false} collapsed={false} pulse={null} phone={phone} disabled={false}
                  fix={{ open: false, onToggle() {}, onSwap() {}, onSearch() {} }}
                  onOpenPicker={noop} onChoose={noop} onFinish={noop} onQuantity={noop} onRemove={noop} finishCounts />
              ))}
            </ul>
          </>
        )}
      </div>
      {!search && (
        <div className="flex items-center gap-[12px] border-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] px-[18px] pb-[16px] pt-[12px] md:px-[22px] md:pb-[18px] md:pt-[14px]">
          <span className="flex-1 text-[12px] text-[color:var(--fg-muted)]">{copy.summary(stats.lines, stats.copies)}</span>
          <button type="button" className={`h-[46px] rounded-[10px] px-[22px] text-[15px] font-semibold md:h-[40px] md:rounded-[8px] md:text-[14px] ${PRIMARY}`}>{copy.save(stats.copies)}</button>
        </div>
      )}
      {scanning && phone && <Scanner />}
    </div>
  );
}

// The deck's Tokens box, reading the same count: Treasure ×3 (a link to the tab), Goblin ×1 (✓ I have one), Elemental and Thopter none.
const mk = (name: string) => ({ oracleId: "o-" + name.toLowerCase().replace(/\W+/g, "-"), name, imageUri: null });
const tok = (name: string, typeLine: string, colors: string[], p: string | null, t: string | null, makers: string[], count: number, img: string, cents: number, sc: string, cn: string): any => ({
  oracleId: "t-" + name.toLowerCase(), name, typeLine, colors, power: p, toughness: t, oracleText: null, makers: makers.map(mk), state: count > 0 ? "owned" : "not", source: count > 0 ? "manual" : null, count, joined: false,
  picture: { scryfallId: "s-" + name, setCode: sc, collectorNumber: cn, imageUri: art(img), imageUriSmall: art(img), artCropUri: art(img), printings: 12 }, printingPick: null,
  price: { cents, foilCents: null, etchedCents: null, asOf: new Date("2026-12-06"), printing: { scryfallId: "s-" + name, setCode: sc.toLowerCase(), collectorNumber: cn, productName: name, productSet: sc.toLowerCase(), productNumber: cn } },
});
function Deck() {
  const read: any = { status: "ok", read: true, makerCount: 7, newestPriceAsOf: new Date("2026-12-06"), tokens: [
    tok("Treasure", "Token Artifact — Treasure", [], null, null, ["Big Score", "Dockside Extortionist", "Professional Face-Breaker", "Unexpected Windfall"], 3, "t-treasure", 25, "SLD", "2931"),
    tok("Elemental", "Token Creature — Elemental", ["R"], "1", "1", ["Tempt with Vengeance"], FIX.elementalCount ?? 0, "t-elemental", 35, "SLD", "2906"),
    tok("Thopter", "Token Artifact Creature — Thopter", [], "1", "1", ["Pia Nalaar"], 0, "t-thopter", 20, "FRA", "14"),
    tok("Goblin", "Token Creature — Goblin", ["R"], "1", "1", ["Smokebraider"], 1, "t-goblin", 15, "FRC", "9"),
  ] };
  return (
    <div className="min-h-screen px-[14px] pt-[14px] md:px-[34px] md:pt-[24px]" style={{ background: "var(--bg)" }}>
      <CardDetailProvider fetchCard={async () => null}>
        <DeckTokensProvider deckId="d1" read={read}>
          <div className="mx-auto max-w-[1100px]"><TokensGroup /></div>
          {FIX.receipt && <TokenHeldToast name="Elemental" undo={async () => ({ ok: true })} onDone={() => {}} />}
        </DeckTokensProvider>
      </CardDetailProvider>
    </div>
  );
}

function App() {
  if (FIX.scene === "sheet") return <div className="min-h-screen bg-[color:var(--bg)]"><Sheet /></div>;
  if (FIX.scene === "deck") return <Deck />;
  return <CardsPage />;
}
createRoot(document.getElementById("root")!).render(<App />);
