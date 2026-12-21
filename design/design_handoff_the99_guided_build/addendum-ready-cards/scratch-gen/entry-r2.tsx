import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedRunPage } from "@/components/decks/guided/guided-run-view";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import CARDS from "./cards.json";
const FIX: any = (window as any).FIX; const now = new Date();
const C = (name: string, reason: string | null, x: any = {}) => { const c = (CARDS as any)[name]; return { oracleId: c?.o ?? name, name, imageUri: c ? "art/" + c.f + ".jpg" : null, reason, kept: false, buy: !!x.buy, price: x.buy ? { cents: Math.round(+(c?.p ?? 1) * 100), foilCents: null, etchedCents: null, asOf: now } : null, ...(x.kept ? { kept: true } : {}) }; };
const B = { buy: true };
const real = [
  { role: "ramp", cards: [C("Llanowar Elves", "One-mana Elf whose tap ability Thranduil can copy."), C("Elvish Mystic", "Another one-mana Elf that taps for green."), C("Fyndhorn Elves", "A third one-mana Elf, so turn one ramp is reliable."), C("Elvish Archdruid", "Taps for a green per Elf and pumps the team."), C("Priest of Titania", "Counts every Elf on the table for mana.", B), C("Heritage Druid", "Turns three untapped Elves into three mana.", B), C("Birchlore Rangers", "Fixes colors by tapping two Elves."), C("Marwyn, the Nurturer", "Grows with each Elf, then taps for that much."), C("Selvala, Heart of the Wilds", "Big mana once an Elf outgrows the table.", B), C("Sol Ring", "Two mana on turn one.", { kept: true }), C("Arcane Signet", "Two-mana rock in all three colors."), ...Array.from({ length: 7 }, (_, i) => C("a" + i, null))] },
  { role: "draw", cards: [C("Beast Whisperer", "Draws a card for every Elf you cast.", B), C("Skullclamp", "Turns each one-toughness Elf into two cards.", B), C("Leaf-Crowned Visionary", "Pays one green to draw on each Elf."), ...Array.from({ length: 7 }, (_, i) => C("d" + i, null))] },
  { role: "removal", cards: Array.from({ length: 4 }, (_, i) => C("r" + i, null)) }, { role: "wipe", cards: [C("w", null)] },
  { role: "protection", cards: [C("Swiftfoot Boots", "Hexproof for Thranduil, and haste to use the abilities now."), C("Heroic Intervention", "Saves the whole board from a wipe.", B), C("p1", null), C("p2", null), C("p3", null)] },
  { role: "engine", cards: [C("Fauna Shaman", "Discards an Elf to fetch another; Thranduil gains the discarded one.", B), C("Wirewood Symbiote", "Returns an Elf to untap Thranduil and save it.", B), C("e1", null), C("e2", null), C("e3", null)] },
  { role: "payoff", cards: [C("Elvish Warmaster", "Makes a token each turn an Elf enters, then pumps."), C("Jarad, Golgari Lich Lord", "Sacrifices a big Elf to drain the table.", B), ...Array.from({ length: 5 }, (_, i) => C("y" + i, null))] },
  { role: "wincon", cards: [C("Ezuri, Renegade Leader", "Pumps every Elf by three with trample.", B), C("Tyvar, the Pummeler", "Gives the team the power of your largest Elf.", B), C("Elvish Promenade", "Doubles your Elves the turn before you swing."), C("Deranged Hermit", "Four Squirrels at once, and it comes back from the graveyard."), ...Array.from({ length: 3 }, (_, i) => C("z" + i, null))] },
  { role: "utility", cards: Array.from({ length: 9 }, (_, i) => C("u" + i, null)) },
];
const P = (n: string) => { const c = (CARDS as any)[n]; return [n.toLowerCase(), { oracleId: c.o, name: n, imageUri: "art/" + c.f + ".jpg" }]; };
const plan = { stages: ["Deploy mana Elves like [[Llanowar Elves]], Elvish Archdruid and Priest of Titania while Fauna Shaman bins Elves.", "Cast legendary Elves such as [[Lathril, Blade of the Elves]] and Jarad, Golgari Lich Lord to loot, protecting Thranduil with Swiftfoot Boots and Heroic Intervention.", "Finish with [[Ezuri, Renegade Leader]] or Tyvar, the Pummeler pumps, or Lathril's drain copied by Thranduil."], cards: Object.fromEntries([P("Llanowar Elves"), P("Lathril, Blade of the Elves"), P("Ezuri, Renegade Leader")]) };
const run: any = { id: "g", kind: "draft", state: "done", strategyKey: "elves", strategyLabel: "Elves", createdAt: new Date(Date.now() - 9e4), pairs: [], toBuy: { cents: 24963, copies: 30, pricedCopies: 30 }, buyTotalCents: 24963, bracketTarget: 4, poolMode: "budget", budgetCents: 25000, kept: [], direction: null, heldBuys: null, plan, built: null,
  themes: [{ key: "elves", label: "Elves" }, { key: null, label: "Graveyard abilities" }], commanderName: "Thranduil", roles: real,
  facts: { lands: { count: 33, avg: 3, reveals: 0, basics: 14 }, gameChangers: [], gcMax: 99, combos: false, spares: 6, winCons: ["Ezuri, Renegade Leader", "Lathril, Blade of the Elves", "Tyvar, the Pummeler", "Elvish Warmaster", "Elvish Promenade", "Deranged Hermit", "Jarad, Golgari Lich Lord"], wordsHeld: [], criticSwaps: 4,
    notes: ["Legendary Elves loot, which fills the graveyard.", "Elves with tap, mana or sacrifice abilities come first.", "Protection for Thranduil, who copies nothing once gone."] } };
const s = (key: string, label: string) => ({ key, label, blurb: "Play many Elves and reward each one.", source: "edhrec", backing: Array.from({ length: 12 }, (_, i) => ({ oracleId: key + i, name: "Card " + i })) });
const app = FIX.sheet
  ? <GuidedSheet commanderName="Thranduil" deckName="Thranduil" strategies={[s("elves", "Elves")] as any} carry={{ strategyKey: "elves", bracket: 4, poolMode: null, budgetCents: null, kept: [], direction: null } as any} extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} />
  : <GuidedRunPage deckId="d" deckName="Thranduil" g={{ run, retry() {}, starting: false, refused: false, lost: false } as any} onOpenDeck={() => {}} />;
createRoot(document.getElementById("root")!).render(<ZoneProvider zone="America/Chicago"><CardDetailProvider fetchCard={async () => null as any}><div className="min-h-dvh">{app}</div></CardDetailProvider></ZoneProvider>);
