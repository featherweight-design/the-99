import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
const FIX: any = (window as any).FIX;
const s = (key: string, label: string, blurb: string, names: string[], n: number) => ({ key, label, blurb, source: "edhrec", backing: Array.from({ length: n }, (_, i) => ({ oracleId: key + i, name: names[i] ?? "Card " + i })) });
const strategies: any[] = [
  s("blink", "Blink", "Flicker your permanents and use what they do on entering again.", ["Ephemerate", "Restoration Angel", "Soulherder"], 28),
  s("artifacts", "Artifacts", "Play many artifacts and reward each one.", ["Etherium Sculptor", "Master Transmuter", "Padeem, Consul of Innovation"], 19),
  s("control", "Control", "Answer what the table plays and win late.", ["Counterspell", "Swords to Plowshares", "Supreme Verdict"], 14),
];
const carry: any = { strategyKey: null, bracket: null, poolMode: null, budgetCents: null, kept: [], direction: null };
const WORDS: Record<string, string> = {
  brago: "Flicker my artifacts every combat. Always keep Approach of the Second Sun, it’s how this deck wins. No Cyclonic Rift, my table hates it. Fewer lands is fine, and glass cannon is fine.",
  vague: "Make it fun to play and not too mean.",
  aang: "Only cards from the Avatar sets, it’s a themed deck. Keep Aang’s Journey. Lean into airbending and bouncing things.",
};
const CHIPS: Record<string, any[]> = {
  brago: [
    { id: "k1", hard: true, label: "Keep Approach of the Second Sun", rule: { kind: "keep", oracleId: "x" } },
    { id: "a1", hard: true, label: "No Cyclonic Rift", rule: { kind: "avoid", oracleId: "y" } },
    { id: "t1", hard: false, label: "Artifacts", rule: { kind: "theme", text: "Artifacts" } },
    { id: "l1", hard: false, label: "Fewer lands", rule: { kind: "lands", lean: "fewer" } },
    { id: "s1", hard: false, label: "Glass cannon is fine", rule: { kind: "style", text: "Glass cannon is fine" } },
  ],
  vague: [],
  aang: [
    { id: "s0", hard: true, label: "Only Avatar sets", rule: { kind: "sets", setCodes: ["tla", "tle"] } },
    { id: "k0", hard: true, label: "Keep Aang’s Journey", rule: { kind: "keep", oracleId: "z" } },
    { id: "t0", hard: false, label: "Airbending", rule: { kind: "theme", text: "Airbending" } },
    { id: "t2", hard: false, label: "Bounce", rule: { kind: "theme", text: "Bounce" } },
  ],
};
const W = FIX.words ?? "brago";
function App() {
  const [pending, setPending] = React.useState(!!FIX.pending);
  const [removed, setRemoved] = React.useState<string[]>(FIX.removed ?? []);
  const read: any = FIX.read === "read" ? { at: "read", read: { wordsKey: "k", chips: CHIPS[W] }, removed } : { at: FIX.read ?? "idle" };
  return <div className="min-h-dvh"><GuidedSheet commanderName={FIX.commander ?? "Brago"} deckName={FIX.deck ?? "Brago"} strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={pending} onConfirm={() => setPending(true)} onClose={() => {}} direction={FIX.noWords ? "" : WORDS[W]} onDirection={() => {}}
    read={read} onReadRemove={(id) => setRemoved((r) => [...r, id])} onReadPutBack={() => setRemoved([])} /></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
