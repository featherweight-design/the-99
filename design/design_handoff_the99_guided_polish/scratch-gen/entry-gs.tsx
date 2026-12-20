import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
const FIX: any = (window as any).FIX;
const s = (key: string, label: string, blurb: string, names: string[], n: number) => ({ key, label, blurb, source: "edhrec", backing: Array.from({ length: n }, (_, i) => ({ oracleId: key + i, name: names[i] ?? "Card " + i })) });
const strategies: any[] = [
  s("elves", "Elves", "Play many Elves and reward each one.", ["Llanowar Elves", "Elvish Archdruid", "Priest of Titania"], 31),
  s("graveyard", "Graveyard", "Fill the graveyard and use it.", ["Buried Alive", "Jarad, Golgari Lich Lord", "Reanimate"], 17),
  s("tokens", "Tokens", "Make creature tokens and use them in numbers.", ["Thranduil, Sindarin Liege // Silvan Rally", "Imperious Perfect", "Elvish Warmaster"], 7),
];
const carry: any = { strategyKey: FIX.strategy ?? null, bracket: FIX.bracket ?? null, poolMode: FIX.pool ?? null, budgetCents: FIX.budget ?? null, kept: [], direction: null };
const words = "I want this deck to leverage the best of elves across Green, Blue, and Black colors. Leverage what's on my collection, even if it's in another deck. If I don't own a card, buy it.";
function App() {
  const [pending, setPending] = React.useState(!!FIX.pending);
  return <div className="min-h-dvh"><GuidedSheet commanderName="Thranduil" deckName="Thranduil" strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={pending} onConfirm={() => setPending(true)} onClose={() => {}} direction={FIX.words === false ? "" : words} onDirection={() => {}} /></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
