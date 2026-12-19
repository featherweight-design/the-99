import * as React from "react";
import { createRoot } from "react-dom/client";
import { ReviewChanges } from "@/components/decks/review-changes";
import { recommendedMix } from "@/lib/decks/mix";
import { ZoneProvider } from "@/components/zone-context";
import { StoreProvider } from "@/components/stores/store-provider";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
import { NEW, fact, card, slug } from "./fx/fx";
import { deckAt } from "./fx/fxz";
import { P } from "./fx/prices";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX; FIX.path = "/decks/d1/changes";
const G = globalThis as any; const W = (FIX.w as number) ?? 390;
G.__WIDE = W >= 768; G.__PATH = FIX.path; G.__AV = { initials: "HH", art: null };
if (FIX.ls) for (const [k, v] of Object.entries(FIX.ls)) localStorage.setItem(k, v as string);

const usd = (n: string) => Math.round(parseFloat(P[n]?.usd ?? "1") * 100);
const money = (c: number) => "$" + (c / 100).toFixed(2);
const GROUP = (t: string) => /Land/.test(t) ? "Lands" : /Creature/.test(t) ? "Creatures" : /Planeswalker/.test(t) ? "Planeswalkers" : /Instant/.test(t) ? "Instants" : /Sorcery/.test(t) ? "Sorceries" : /Artifact/.test(t) ? "Artifacts" : "Enchantments";
const ROLE: Record<string, string> = { "Fierce Guardianship": "removal", "Swan Song": "removal", Counterspell: "removal", "Rampant Growth": "ramp", Farseek: "ramp", "Skyshroud Claim": "ramp", "Simic Signet": "ramp", "Guardian Project": "draw", "Beast Whisperer": "draw", "Koma, Cosmos Serpent": "other", "Roil Elemental": "other", "Seedborn Muse": "other", "Mosswort Bridge": "land", "Tamiyo's Safekeeping": "other" };
const mk = (name: string, over: any = {}) => { const p = P[name]; return card(name, p.type, GROUP(p.type), ROLE[name] ?? "other", p.cmc, { manaCost: p.mana ?? null, price: fact(usd(name)), ...over }); };
const holder = (id: string, name: string) => ({ id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true, since: Date.parse("2026-10-02") });
const avail = (owned: number, free: number, claims: any[] = []) => ({ owned, hard: claims.length, soft: 0, free, claims });

const VERSION = { id: "v1", number: 1, committedAt: new Date("2026-11-30T00:00:00Z"), note: null, commanderOracleId: "zimone", partnerOracleId: null, commanderSince: new Date("2026-11-30"), partnerSince: null };
const EMPTY = { names: new Map(), costs: new Map(), prices: new Map(), pullFrom: new Map(), claimsKnown: true, pricedCopies: 0, newestAsOf: NEW, commander: null };
const shape = (cards: any[]) => cards.map((c) => ({ oracleId: c.oracleId, name: c.name, role: c.role, quantity: c.quantity, typeLine: c.typeLine, cmc: c.cmc }));

function scenario(): any {
  const s = FIX.s;
  if (s === "v1") {
    // A new deck straight out of the create: every card placed by the fill (auto), never committed.
    const d = deckAt(99); const cards = d.cards.map((c: any) => ({ ...c, auto: true }));
    const unowned = cards.filter((c: any) => !c.owned);
    const money0 = FIX.brewMoney ? { adds: unowned.map((c: any) => ({ oracleId: c.oracleId, needed: 1, shortfall: 1, bucket: "unowned", heldBy: [] })),
      buyCount: unowned.length, unfreeCount: unowned.length, total: money(unowned.reduce((n: number, c: any) => n + c.price.cents, 0)) } : { adds: [], buyCount: 0, unfreeCount: 0, total: null };
    return { deckName: d.name, auto: 99, state: { version: null, addChanges: [], removes: [], ...EMPTY, pullableCount: 0, ...money0 },
      rows: { in: [], out: [] }, before: null, after: shape(cards), cardCount: 99, commitOpen: true, contested: 0 };
  }
  // Committed v1, then a draft.
  const v1 = deckAt(99);
  if (s === "fill") { let k = 14; v1.cards = v1.cards.filter((c: any) => !(c.cardTypeGroup !== "Lands" && c.role !== "removal" && c.role !== "ramp" && k-- > 0)); }
  let ins: any[] = [], outs: any[] = [];
  if (s === "top") {
    ins = [mk("Fierce Guardianship", { auto: true, bucket: "free" }), mk("Swan Song", { auto: true, bucket: "free" })];
    outs = v1.cards.filter((c: any) => ["Krosan Grip", "Pongify"].includes(c.name));
  } else {
    const free = (n: string) => mk(n, { auto: true, bucket: "free", availability: avail(1, 1) });
    const buy = (n: string) => mk(n, { auto: true, owned: false, bucket: "unowned", shortfall: 1 });
    const held = (n: string, deck: string, id: string) => mk(n, { auto: true, bucket: "claimed", shortfall: 1, availability: avail(1, 0, [holder(id, deck)]) });
    ins = [free("Fierce Guardianship"), free("Swan Song"), held("Counterspell", "Tatyova", "d-tat"), free("Rampant Growth"), free("Farseek"), free("Skyshroud Claim"), free("Simic Signet"),
      buy("Guardian Project"), free("Beast Whisperer"), buy("Koma, Cosmos Serpent"), free("Roil Elemental"), held("Seedborn Muse", "Elves", "d-elves"), free("Mosswort Bridge"), free("Tamiyo's Safekeeping")];
  }
  const rowIn = ins.map((c) => ({ ...c, direction: "in", from: 0, to: 1, bucket: c.bucket ?? "free", shortfall: c.shortfall ?? 0, availability: c.availability ?? avail(1, 1) }));
  const rowOut = outs.map((c) => ({ ...c, direction: "out", from: 1, to: 0, bucket: null, shortfall: 0, availability: null }));
  const after = [...v1.cards.filter((c: any) => !outs.includes(c)), ...ins];
  const unfree = rowIn.filter((r) => r.shortfall > 0);
  const totalC = unfree.reduce((n, r) => n + r.price.cents, 0);
  const state = {
    version: VERSION, ...EMPTY,
    adds: rowIn.map((r) => ({ oracleId: r.oracleId, needed: 1, shortfall: r.shortfall, bucket: r.bucket, heldBy: [] })),
    addChanges: rowIn.map((r) => ({ oracleId: r.oracleId, from: 0, to: 1 })),
    removes: rowOut.map((r) => ({ oracleId: r.oracleId, from: 1, to: 0 })),
    names: new Map([...rowIn, ...rowOut].map((r) => [r.oracleId, r.name])),
    prices: new Map(unfree.map((r) => [r.oracleId, money(r.price.cents)])),
    pullFrom: new Map(rowIn.filter((r) => r.bucket === "claimed").map((r) => [r.oracleId, r.availability.claims[0].name])),
    buyCount: unfree.length, unfreeCount: unfree.length, pullableCount: rowIn.filter((r) => r.bucket === "claimed").length,
    total: unfree.length ? money(totalC) : null, pricedCopies: unfree.length,
  };
  return { deckName: v1.name, state, rows: { in: rowIn, out: rowOut }, before: shape(v1.cards), after: shape(after), cardCount: after.reduce((n: number, c: any) => n + c.quantity, 0), commitOpen: !!FIX.commit, contested: 0 };
}
const S = scenario();

function Page() {
  const main = (
    <StoreProvider store={"tcgplayer" as any}>
      <ZoneProvider zone="America/Denver">
        <ReviewChanges mix={recommendedMix(null, false)} labelRows={null} deckId="d1" deckName={S.deckName} printingPicks={null}
          rows={S.rows} state={S.state} contestedCount={S.contested} before={S.before} after={S.after} cardCount={S.cardCount}
          commitOpen={S.commitOpen} {...({ firstCommitAuto: S.auto } as any)} sourceFigures={new Map()} releaseSources={new Map()} />
      </ZoneProvider>
    </StoreProvider>
  );
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "24 credits", line: null, hollow: false }, face: { name: "Hugh Hartigan", art: "http://app.local/art/a-zimone-all-questioning.jpg", commander: null } };
  return (
    <CardSearchRoot userId="u1"><HelpRoot>
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme="amonkhet" {...door} />
        <main className="relative flex min-w-0 flex-1 flex-col">{main}</main>
      </div>
      <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
    </div>
    </HelpRoot></CardSearchRoot>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
