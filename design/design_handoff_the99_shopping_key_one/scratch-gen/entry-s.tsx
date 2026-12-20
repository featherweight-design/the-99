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
import { NEW, slug, card } from "./fx/fx";
import { thrDeck } from "./fx/thr";
import { HeldPullToast } from "@/components/decks/held-pull-toast";

const ART = "";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX; FIX.path = "/decks/d1";
const G = globalThis as any;
const W = (FIX.w as number) ?? 390;
G.__WIDE = W >= 768; G.__PATH = "/decks/d1"; G.__AV = { initials: "WC", art: null };
const have = { has: (_: string) => true } as any;
const artOk = (u: string | null) => (u && have.has(u.split("/").pop()!.replace(/\.jpg$/, "")) ? u : null);
if (FIX.ls) for (const [k, v] of Object.entries(FIX.ls)) localStorage.setItem(k, v as string);

const M = (name: string, manaCost: string, file: string, owned = true, typeLine: string | null = "Creature") => ({ oracleId: "m-" + name, name, manaCost, typeLine, owned, imageUri: `http://app.local/art/c-${file}.jpg` });
const MAYBES = [M("Tam, the Possibility", "{1}{G}{U}", "tam", true, "Legendary Creature — Human Wizard"), M("Alrund, God of the Cosmos", "{3}{U}{U}", "alrund", false, "Legendary Creature — God"), M("Beorn the Fierce", "{3}{G}{G}", "beorn", true, "Legendary Creature — Human Bear")];

function deck() {
  const d = thrDeck(FIX);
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
  
  if (FIX.combo) { const P: any = { "Elvish Champion": "Timberwatch Elf", "Timberwatch Elf": "Elvish Champion" }; d.cards = d.cards.map((c: any) => P[c.name] ? { ...c, comboPartner: { oracleId: "o-" + slug(P[c.name]), name: P[c.name] } } : c); }
  return d;
}
const DECK = deck();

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
  React.useEffect(() => {
    G.__act = {
      loadCardDetail: fetchCard, fetchCardDetail: fetchCard, getCardDetail: fetchCard,
      ...(FIX.hang ? Object.fromEntries(FIX.hang.map((n: string) => [n, () => new Promise(() => {})])) : {}),
    };
  }, []);
  const shell = (
    <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={[]} degraded={false} firstRun={false}
      commanderIdentity={["B", "G", "U"]} initialBody={FIX.body} initialView={FIX.view ?? "deck"} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} />
  );
  const main = (
    <ZoneProvider zone="America/Denver">
      <DeckMaybeProvider deckId="d1" cards={[]}>
        <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
          <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">{shell}{FIX.toast && <HeldPullToast count={FIX.toast[0]} deck={FIX.toast[1]} phase={FIX.toast[2] ?? "shown"} />}</GotItProvider></SwapToolsProvider>
        </ChangeCommanderProvider>
      </DeckMaybeProvider>
    </ZoneProvider>
  );
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  // As the live shell: the reader's own face on the avatar, their credit chip in its menu.
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "24 credits", line: null, hollow: false }, face: { name: "Hugh Hartigan", art: "http://app.local/art/a-zimone.jpg", commander: null } };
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
