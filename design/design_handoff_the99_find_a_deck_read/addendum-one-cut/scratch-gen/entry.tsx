import { createRoot } from "react-dom/client";
import { useRef, useState } from "react";
import { FitsViewDrawing } from "@/components/cards/fits-view-drawing";

const F: any = (window as any).FIX;
const JT = "o-jt", REP = "o-rep", POP = "o-pop", FD = "o-fd", TW = "o-tw", BS = "o-bs", KR = "o-kratos", AS = "o-asmor";
const names = { [JT]: "Jennika's Technique", [REP]: "Repercussion", [POP]: "Price of Progress", [FD]: "Fire Diamond", [TW]: "Tempting Witch", [BS]: "Bone Shards", [KR]: "Kratos, God of War", [AS]: "Asmoranomardicadaistinaculdacar" };
const decks = [
  { id: "d1", name: "Kratos", commanders: ["Kratos, God of War"], need: null, reason: { kind: "theme", theme: "finisher", n: 6 } },
  { id: "d2", name: "Funny Test", commanders: ["Asmoranomardicadaistinaculdacar"], need: { role: "removal", have: 5, target: 8 }, reason: null },
  { id: "d3", name: "Zada's Copies", commanders: ["Zada, Hedron Grinder"], need: null, reason: { kind: "theme", theme: "spellslinger", n: 22 } },
  { id: "d4", name: "Goblin Rush", commanders: ["Krenko, Mob Boss"], need: { role: "removal", have: 4, target: 8 }, reason: null },
  { id: "d5", name: "Dragons Hoard", commanders: ["The Ur-Dragon"], need: null, reason: null },
];
const read: any = { card: { oracleId: JT, name: "Jennika's Technique", colorIdentity: ["R"], commanderLegal: true, role: "removal" }, staple: false, owned: 1, free: 1, fits: decks, holds: [], excluded: [] };
const stored: any = { readId: "r1", outcome: "picks", refunded: false, at: new Date().toISOString(), candidates: 5, changed: [], setChanged: false, resolved: [], current: true,
  picks: [
    { deckId: "d1", planSource: "v2", cut: F.tree==="prop" && F.cut!=="found" ? null : FD, cites: [], parts: [{ card: REP }, { text: " turns damage dealt to each creature into life loss for its controller, so " }, { card: REP }, { text: " makes " }, { card: JT }, { text: " sweep the board while burning every player, which is how this deck plans to win." }] },
    { deckId: "d2", planSource: "v2", cut: F.tree==="prop" ? null : BS, cites: [], parts: [{ text: "Wraths keep the board in check here, so " }, { card: JT }, { text: " clears small creatures while " }, { card: TW }, { text: " drains opponents as Food is cashed in." }] },
  ] };
const arts: any = { d1: "art/kratos-a.jpg", d2: "art/asmor-a.jpg", d3: "art/zada-a.jpg", d4: "art/krenko-a.jpg", d5: "art/ur-a.jpg" };
const allowance = { used: F.used ?? 3, limit: 25, reopensAt: null, nextAt: new Date(Date.now() + 3600e3 * 2) };
const panel: any = { fits: read, view: { pending: null, stored: F.offer||F.running ? null : stored, failed: null }, candidates: 5, planSources: {}, names, images: { [FD]: "art/fd-n.jpg", [BS]: "art/bs-n.jpg", [REP]: "art/rep-n.jpg" }, commanderIds: { d1: [KR], d2: [AS] }, allowance };

function App() {
  const h = useRef<HTMLHeadingElement>(null);
  const [fold, setFold] = useState(!!F.fold);
  const [acts, setActs] = useState<Record<string, any>>(F.acts ?? {});
  const [parked, setParked] = useState<Record<string, boolean>>(F.parked ?? {});
  const list: any = { read, shown: decks, holds: [], role: "removal", loadState: "ready", busy: null, refused: null, noteFor: () => null };
  const toggle = (k: string, act: any) => setActs((a) => ({ ...a, [k]: a[k] ? null : act }));
  const reasons: any = { d1: "Enters tapped, while the other two-mana rocks do not.", d2: "Its extra cost takes a creature or a card from your hand." };
  const prop = F.tree === "prop";
  return (
    <div style={{ height: F.h ?? "100vh", width: F.pw ?? "100%" }} className="flex flex-col">
      <FitsViewDrawing card={{ oracleId: JT, colorIdentity: ["R"] } as any} name="Jennika's Technique" owned={1} freeNow={1} countsKnown panel={panel} list={list}
        running={F.running ? 1 : null} now={F.running ? 6001 : 0} runCount={F.running ? 5 : null} pressFailed={false} tooBigFor={null} fresh="r1" foldOpen={fold} busy={false} writing={false} refused={null}
        actFor={(id) => acts[id] ?? null} announced="" bodyReady restored leaving={false} headingRef={h}
        onBack={() => {}} onOpenCard={() => {}} onPress={() => {}} onToggleFold={() => setFold((o) => !o)} onRetryList={() => {}}
        onSwap={(id) => toggle(id, { kind: "swapped", swapId: "s" })} onAddRead={(id) => toggle(id, { kind: "added", toBuy: false })} onAddFree={() => {}}
        {...(!prop ? { onMaybe: () => {}, maybeFor: () => false } : {})} {...(prop ? { onMaybe: (id: string) => { toggle(id, { kind: "maybe" }); setParked((p) => ({ ...p, [id]: !p[id] })); }, maybeFor: (id: string) => !!parked[id], artFor: (id: string) => arts[id] ?? null, cardImage: "art/jt-n.jpg", cutUsedOn: F.cut === "found" || F.cut === "finding" ? "Kratos" : null, cutFor: (id: string) => id === "d1" ? { state: F.cut ?? "offer", reason: "Enters tapped, while the deck’s other two-mana rocks do not." } : { state: F.cut === "found" || F.cut === "finding" ? "none" : "offer" } } : {})}
      />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
