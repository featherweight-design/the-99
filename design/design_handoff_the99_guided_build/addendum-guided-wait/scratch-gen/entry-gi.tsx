import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
const FIX: any = (window as any).FIX;
const s = (key: string, label: string, blurb: string, names: string[], n: number) => ({ key, label, blurb, source: "edhrec", backing: Array.from({ length: n }, (_, i) => ({ oracleId: key + i, name: names[i] ?? "Card " + i })) });
const strategies: any = [
  s("ninjas", "Ninjas", "Play many Ninjas and reward each one.", ["Ingenious Infiltrator", "Satoru Umezawa", "Silver-Fur Master"], 22),
  s("evasion", "Evasion", "Attack with creatures that can’t be blocked.", ["Slither Blade", "Changeling Outcast", "Mist-Syndicate Naga"], 14),
  s("spellslinger", "Spellslinger", "Cast many instants and sorceries and reward each one.", ["Brainstorm", "Gush", "Dig Through Time"], 19),
];
const read: any = { at: "read", read: { themes: [
  { label: "Ninjas", key: "ninjas", cardWord: "Ninja", target: 18, why: "Ninjutsu and Ninja combat damage." },
  { label: "Big reveals", key: null, cardWord: null, target: 6, why: "Damage equal to the revealed card's mana value." }],
  notes: ["Reveals the top card when a Ninja connects.", "A few very expensive cards it never casts are payoffs."] } };
const carry: any = { strategyKey: null, bracket: null, poolMode: null, budgetCents: null, kept: [], direction: null };
createRoot(document.getElementById("root")!).render(<div className="min-h-dvh"><GuidedSheet commanderName={FIX.name ?? "Yuriko"} deckName={FIX.name ?? "Yuriko"} strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={false}
  onConfirm={() => {}} onClose={() => {}} direction="" onDirection={() => {}} commanderRead={read} intro={FIX.nointro ? undefined : { open: !FIX.folded, art: FIX.noart ? null : (FIX.art ?? "art/a-yuriko.jpg"), onHide: () => {} }} /></div>);
