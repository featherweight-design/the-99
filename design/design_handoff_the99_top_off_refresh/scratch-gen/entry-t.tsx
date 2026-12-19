import * as React from "react";
import { createRoot } from "react-dom/client";
import { BuilderShell } from "@/components/decks/builder-shell";
import { recommendedMix } from "@/lib/decks/mix";
import { provenanceForm } from "@/lib/cards/price-fact";
import { SwapToolsProvider } from "@/lib/swaps/context";
import { GotItProvider } from "@/components/decks/got-it";
import { ChangeCommanderProvider } from "@/components/decks/change-commander-context";
import { DeckMaybeProvider } from "@/components/decks/deck-maybe-context";
import { ZoneProvider } from "@/components/zone-context";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
import { MomentsProvider } from "@/components/moments/moments-provider";
import { manaSupplyRows } from "@/lib/mana/supply-rows";
import { readManaBalance as computeBalance } from "@/lib/tuning/mana-balance";
import { toClientBalance } from "@/lib/tuning/mana-view";
import { NEW, slug, card } from "./fx/fx";
import { deckAt } from "./fx/fxz";
import { CANDS } from "./top/cands";
// @ts-ignore
import ART from "./fx/art.txt";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
{ let a = (FIX.seed ?? 1) >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const G = globalThis as any;
const W = (FIX.w as number) ?? 390;
G.__WIDE = W >= 768; G.__PATH = "/decks/d1"; G.__AV = { initials: "WC", art: null };
const have = new Set(String(ART).trim().split("\n"));
const artOk = (u: string | null) => (u && have.has(u.split("/").pop()!.replace(/\.jpg$/, "")) ? u : null);
if (FIX.ls) for (const [k, v] of Object.entries(FIX.ls)) localStorage.setItem(k, v as string);

const M = (name: string, manaCost: string, file: string, owned = true, typeLine: string | null = "Creature") => ({ oracleId: "m-" + name, name, manaCost, typeLine, owned, imageUri: `http://app.local/art/c-${file}.jpg` });
const MAYBES = [M("Tam, the Possibility", "{1}{G}{U}", "tam", true, "Legendary Creature — Human Wizard"), M("Alrund, God of the Cosmos", "{3}{U}{U}", "alrund", false, "Legendary Creature — God"), M("Beorn the Fierce", "{3}{G}{G}", "beorn", true, "Legendary Creature — Human Bear")];

function deck() {
  const d = deckAt(FIX.n ?? 99);
  d.cards = d.cards.map((c: any) => ({ ...c, imageUri: artOk(c.imageUri), artCropUri: null }));
  if (FIX.locked) d.cards = d.cards.map((c: any) => (FIX.locked.includes(c.name) ? { ...c, locked: true } : c));
  if (FIX.artOnly) {
    // Card view frames: only cards with real art on file (no "no art on file" tiles), padded back to the count with Forests.
    const keep = d.cards.filter((c: any) => (c.imageUri && c.name !== "Moonmist") || c.cardTypeGroup === "Lands");
    const extra = [card("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", "Creatures", "other", 12, { manaCost: "{10}{G}{G}" }),
      card("Avabruck Caretaker", "Creature — Human Werewolf", "Creatures", "other", 6, { manaCost: "{4}{G}{G}" })].map((c: any) => ({ ...c, imageUri: `http://app.local/art/c-${c.name.startsWith("Ghalta") ? "ghalta" : "avabruck-caretaker"}.jpg`, artCropUri: null }));
    const all = [...keep, ...extra];
    const now = all.reduce((n: number, c: any) => n + c.quantity, 0);
    d.cards = all.map((c: any) => c.name === "Forest" ? { ...c, quantity: c.quantity + ((FIX.n ?? 99) - now) } : c);
    d.built = (FIX.n ?? 99);
  }
  if (FIX.cut) { d.cards = d.cards.filter((c: any) => !FIX.cut.includes(c.name)); d.built = d.cards.reduce((n: number, c: any) => n + c.quantity, 0); d.total = d.built; d.ownedCount = d.built - d.toBuyCount; d.coveredCount = d.ownedCount; }
  if (FIX.few) { d.cards = d.cards.slice(0, FIX.few).map((c: any) => ({ ...c, quantity: 1 })); d.built = FIX.few; }
  d.commander = { ...d.commander, artCropUri: "http://app.local/art/a-zimone.jpg", imageUri: "http://app.local/art/c-zimone.jpg" };
  return d;
}
const DECK = deck();
const POOL = CANDS(DECK);
const isRemoval = (c: any) => c.role === "removal" || c.role === "wipes";
{
  const free = (c: any) => c.owned && c.availability && c.availability.free > 0;
  const col = POOL.filter((c) => c.role === "removal" && free(c)).slice(0, 3).map((c) => c.oracleId);
  const best = POOL.filter((c) => c.role === "removal").slice(0, 3).map((c) => c.oracleId);
  G.__bulk = () => ({ ok: true, collection: { oracleIds: col, shortfalls: [], measuredTypes: true }, best: { oracleIds: best, shortfalls: [], measuredTypes: true } });
  G.__POOL = POOL;
}

const fetchCard = async (id: string) => {
  const c = DECK.cards.find((x: any) => x.oracleId === id) ?? (id === DECK.commander.oracleId ? DECK.commander : null);
  if (!c) return null;
  return {
    oracleId: c.oracleId, name: c.name, typeLine: c.typeLine, manaCost: c.manaCost, cmc: c.cmc, oracleText: c.oracleText ?? FIX.text?.[c.name] ?? null,
    keywords: [], rarity: "rare", colorIdentity: ["G"], imageUri: c.imageUri, printedName: null, layout: "normal", backImageUri: null,
    quantity: c.owned ? 1 : 0, availability: null, commanderLegal: false, hasDecks: true, prices: null, foil: undefined,
    printings: c.imageUri ? [{ scryfallId: "p-" + c.oracleId, setCode: "MH3", setName: "Modern Horizons 3", collectorNumber: "151", quantity: 1, imageUri: c.imageUri, hasOwnArt: true, finishes: { nonfoil: 1 }, releasedAt: null }] : [], setCodes: ["MH3"], primarySetCode: "MH3", preferredPrinting: null, proxiedBy: [], wishlist: null,
  } as any;
};

function Page() {
  {
    G.__act = {
      readManaBalance: async () => G.__mana,
      bulkFillOptions: async () => G.__bulk(), chooseBulkFill: async () => ({ ok: true, oracleIds: G.__bulk().collection.oracleIds }),
      loadCardDetail: fetchCard, fetchCardDetail: fetchCard, getCardDetail: fetchCard,
      ...(FIX.nulls ? Object.fromEntries(FIX.nulls.map((n: string) => [n, async () => null])) : {}),
      ...(FIX.hang ? Object.fromEntries(FIX.hang.map((n: string) => [n, () => new Promise(() => {})])) : {}),
    };
  }
  const PROD: Record<string, string[]> = { Forest: ["G"], Island: ["U"], "Breeding Pool": ["G", "U"], "Simic Growth Chamber": ["G", "U"], "Hinterland Harbor": ["G", "U"], "Yavimaya Coast": ["G", "U"], "Command Tower": ["G", "U"], "Misty Rainforest": ["G", "U"], "Fabled Passage": ["G", "U"], "Lotus Field": ["G", "U"], "Field of the Dead": ["C"], "Castle Garenbrig": ["G"], "Dryad Arbor": ["G"] };
  const LANDS: any = Object.fromEntries(DECK.cards.filter((c: any) => c.cardTypeGroup === "Lands").map((c: any) => [c.oracleId, PROD[c.name] ?? ["G"]]));
  const SOURCES: any = Object.fromEntries(DECK.cards.filter((c: any) => c.role === "ramp" && c.cardTypeGroup !== "Lands").map((c: any) => [c.oracleId, c.name === "Sol Ring" || c.name === "Solemn Simulacrum" ? ["C"] : c.name === "Arcane Signet" || c.name === "Mind Stone" ? ["G", "U"] : ["G"]]));
  const cmdr = [{ ...DECK.commander, quantity: 1 }];
  const rows = manaSupplyRows(DECK.cards, cmdr, LANDS, SOURCES, ["G", "U"]);
  const nm = (n: string) => ({ name: n, copies: 1 });
  const tapped: any = { always: 1, unless: 2, fetch: 2, lands: DECK.cards.filter((c: any) => c.cardTypeGroup === "Lands").reduce((a: number, c: any) => a + c.quantity, 0), names: { always: [nm("Simic Growth Chamber")], unless: [nm("Breeding Pool"), nm("Hinterland Harbor")], fetch: [nm("Fabled Passage"), nm("Misty Rainforest")] } };
  const nameById = new Map<string, string>([...DECK.cards.map((c: any) => [c.oracleId, c.name]), ["commander:0", DECK.commander.name]] as any);
  const MANA: any = { balance: toClientBalance(computeBalance({ rows, nameOf: (id: string) => nameById.get(id) ?? id, tapped, identity: ["G", "U"] })), commander: "Zimone", commanders: 1, cards: DECK.built + 1, ids: {}, art: {} };
  G.__mana = MANA;
  const JOB: any = { ramp: ["ramp"], draw: ["draw"], removal: ["removal"], wipe: ["wipes"] };
  const statsData: any = FIX.noStats ? null : { commanders: [{ ...DECK.commander, quantity: 1 }], jobs: Object.fromEntries(DECK.cards.map((c: any) => [c.oracleId, JOB[c.role] ?? []])), lands: LANDS, sources: SOURCES, average: null };
  const shell = (
    <BuilderShell candidates={POOL} statsData={statsData} initialBody={FIX.body ?? null} initialView={FIX.view ?? "deck"} mix={recommendedMix(null, false)} deck={DECK} suggestions={[]} degraded={false} firstRun={false}
      commanderIdentity={["G", "U"]} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} />
  );
  const main = (
    <ZoneProvider zone="America/Denver">
      <DeckMaybeProvider deckId="d1" cards={FIX.noMaybe ? [] : FIX.maybePool ? POOL.filter((c) => FIX.maybePool.includes(c.name)).map((c) => ({ oracleId: c.oracleId, name: c.name, manaCost: c.manaCost, typeLine: c.typeLine, owned: c.owned, imageUri: null })) : [...(FIX.maybeAlso ? [{ ...M(FIX.maybeAlso[0], FIX.maybeAlso[1], FIX.maybeAlso[2]), oracleId: FIX.maybeAlso[3] }] : []), ...MAYBES]}>
        <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
          <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">{shell}</GotItProvider></SwapToolsProvider>
        </ChangeCommanderProvider>
      </DeckMaybeProvider>
    </ZoneProvider>
  );
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  // As the live shell: the reader's own face on the avatar, their credit chip in its menu.
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "24 credits", line: null, hollow: false }, face: { name: "Hugh Hartigan", art: "http://app.local/art/a-zimone.jpg", commander: null } };
  return (
    <MomentsProvider live={FIX.moment ? ["sample-hand"] : []} spent={[]}><CardSearchRoot userId="u1"><HelpRoot>
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme="amonkhet" {...door} />
        <main className="relative flex min-w-0 flex-1 flex-col">{main}</main>
      </div>
      <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
    </div>
    </HelpRoot></CardSearchRoot></MomentsProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
