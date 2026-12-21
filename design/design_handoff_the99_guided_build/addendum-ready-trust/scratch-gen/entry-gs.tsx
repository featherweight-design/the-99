import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
const FIX: any = (window as any).FIX;
const s = (key: string, label: string, blurb: string, names: string[], n: number) => ({ key, label, blurb, source: "edhrec", backing: Array.from({ length: n }, (_, i) => ({ oracleId: key + i, name: names[i] ?? "Card " + i })) });
const SETS: any = {
  yuriko: { name: "Yuriko", strategies: [
    s("ninjas", "Ninjas", "Play many Ninjas and reward each one.", ["Ingenious Infiltrator", "Satoru Umezawa", "Silver-Fur Master"], 22),
    s("evasion", "Evasion", "Attack with creatures that can’t be blocked.", ["Slither Blade", "Changeling Outcast", "Mist-Syndicate Naga"], 14),
    s("spellslinger", "Spellslinger", "Cast many instants and sorceries and reward each one.", ["Brainstorm", "Gush", "Dig Through Time"], 19),
  ], read: { at: "read", themes: [{ key: "ninjas", label: "Ninjas" }, { key: "castFree", label: "Big reveals" }], mechanics: ["Ninjutsu", "Reveals the top card", "Damage equal to its mana value"] } },
  dogmeat: { name: "Dogmeat", strategies: [
    s("equipment", "Equipment", "Suit up creatures with Equipment and attack.", ["Puresteel Paladin", "Embercleave", "Sigarda’s Aid"], 24),
    s("auras", "Auras", "Enchant creatures with Auras and reward each one.", ["Sram, Senior Edificer", "Ethereal Armor", "Ancestral Mask"], 17),
    s("tokens", "Tokens", "Make creature tokens and use them in numbers.", ["Junk Diver", "Codsworth, Handy Helper", "Ronin Cliffrider"], 9),
    s("pump", "Go wide", "Pump a board of small creatures all at once.", ["Cathars’ Crusade", "Akroma’s Will", "Finale of Glory"], 7),
  ], read: { at: "read", themes: [{ key: "equipment", label: "Equipment" }, { key: "auras", label: "Auras" }], mechanics: ["Equipped or enchanted attackers", "Junk tokens", "Mills five on entering"] } },
};
const set = SETS[FIX.cmd ?? "yuriko"];
const carry: any = { strategyKey: null, bracket: null, poolMode: null, budgetCents: null, kept: [], direction: null };
function App() {
  return <div className="min-h-dvh"><GuidedSheet commanderName={set.name} deckName={set.name} strategies={set.strategies} carry={carry} extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} direction="" onDirection={() => {}}
    {...(FIX.prop ? { commanderRead: FIX.reading ? { at: "reading" } : set.read, removedAtOpen: FIX.removed ?? [] } : {})} /></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
