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
import { GuidedGate } from "@/components/decks/guided/guided-gate";
import { NEW } from "./fx-live/fx";
import { deckAt } from "./fx-live/fxz";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const G = globalThis as any;
const ART: Record<string, string> = G.LIVE_ART ?? {};

// ---- a virtual clock the controls can speed up: every Date.now() in the app reads it ----
const realNow = Date.now.bind(Date);
let base = realNow(), vBase = base, speed = 1;
const vnow = () => vBase + (realNow() - base) * speed;
Date.now = vnow;
function setSpeed(s: number) { vBase = vnow(); base = realNow(); speed = s; }

// ---- the run, as the server would write it: the steps at their usual times ----
const STEPS: [string, number][] = [["pool", 2], ["reading", 8], ["drafting", 38], ["checking", 15], ["lands", 3], ["saving", 1]];
const FACTS: Record<string, any> = {
  pool: {}, reading: { candidates: 287, spare: 118 },
  drafting: { candidates: 287, spare: 118, themes: ["Lands matter", "Big numbers"] },
  checking: { candidates: 287, spare: 118, themes: ["Lands matter", "Big numbers"], cards: 63 },
  lands: { candidates: 287, spare: 118, themes: ["Lands matter", "Big numbers"], cards: 63, swaps: 2, combosBroken: 0 },
  saving: { candidates: 287, spare: 118, themes: ["Lands matter", "Big numbers"], cards: 63, swaps: 2, combosBroken: 0, lands: 34 },
};
let startedAt = vnow();
let online = true;
const TOTAL = STEPS.reduce((n, [, sec]) => n + sec, 0) * 1000;
let edited = false;
const RC = (name: string, reason: string, kept = false, buy = false) => ({ name, reason, kept, buy });
const N = (k: string, n: number) => Array.from({ length: n }, (_, i) => RC(`${k} ${i + 1}`, ""));
const READY: any = {
  commanderName: "Zimone",
  themes: [{ key: "landfall", label: "Lands matter" }, { key: null, label: "Big numbers" }],
  facts: { lands: { count: 36, avg: 3.1, reveals: 0, basics: 14 }, gameChangers: [], gcMax: 3, combos: false, spares: 41,
    winCons: ["Avenger of Zendikar", "Craterhoof Behemoth"], wordsHeld: [], criticSwaps: 2,
    notes: ["Zimone makes a fractal only when you control a prime number of lands, so land drops count every turn.", "Bigger fractals come from more lands: extra land drops and fetches feed both themes at once."] },
  roles: [
    { role: "ramp", cards: [RC("Cultivate", "Two lands from one card, and it moves the land count to the next prime."), RC("Kodama's Reach", "Same as Cultivate: two lands, and a basic in hand for next turn."), RC("Exploration", "An extra land drop from turn one."), RC("Burgeoning", "Lands on every opponent's turn: Zimone's count climbs between your turns.", false, true), ...N("Ramp", 6)] },
    { role: "draw", cards: N("Draw", 9) }, { role: "removal", cards: N("Removal", 8) }, { role: "wipe", cards: N("Wipe", 2) },
    { role: "protection", cards: N("Protection", 4) }, { role: "engine", cards: N("Engine", 6) },
    { role: "payoff", cards: [RC("Avenger of Zendikar", "A plant for every land, and every land after grows them.", true), RC("Tatyova, Benthic Druid", "Life and a card for each land drop."), ...N("Payoff", 6)] },
    { role: "wincon", cards: [RC("Craterhoof Behemoth", "Ends the game the turn the fractals and plants are out.", false, true), RC("Avenger of Zendikar", "Wins with the board it builds.", true)] },
    { role: "theme", cards: N("Landfall", 12) }, { role: "utility", cards: N("Utility", 3) },
  ],
};
const PC = (name: string, f: string) => ({ oracleId: "o-" + f, name, imageUri: "art/p-" + f + ".jpg" });
const PLAN_CARDS: any = { exploration: PC("Exploration", "exploration"), "lotus cobra": PC("Lotus Cobra", "lotus-cobra"), "craterhoof behemoth": PC("Craterhoof Behemoth", "craterhoof-behemoth") };
function stageAt(ms: number) { let t = 0; for (const [s, sec] of STEPS) { t += sec * 1000; if (ms < t) return s; } return "done"; }
function runNow(): any {
  const at = stageAt(vnow() - startedAt);
  const done = at === "done";
  const stage = done ? "saving" : at;
  return { id: "g" + startedAt, state: done ? "done" : "running", kind: "draft", readySeenAt: null,
    draftApplied: done ? { added: 58, cut: 58, trimmed: edited ? ["x"] : [], heldBack: [] } : null, plan: done ? { stages: ["Ramp a land a turn with [[Exploration]] and Cultivate so Zimone's count lands on a prime.", "Grow fractals and plants off every land drop, and [[Lotus Cobra]] turns each one into mana.", "Finish with Avenger of Zendikar or [[Craterhoof Behemoth]]."], cards: PLAN_CARDS } : null, built: null, toBuy: done ? { cents: 2150, n: 2 } : null, ...(done ? READY : { commanderName: "Zimone" }), strategyKey: "landfall", strategyLabel: "Lands matter", createdAt: new Date(startedAt), pairs: [],
    buyTotalCents: null, bracketBefore: 2, bracketAfter: null, bracketTarget: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null,
    errorClass: null, heldBuys: null, commanderName: "Zimone", stage, stageFacts: FACTS[stage] };
}
G.__act = { readGuidedStateAction: async () => { await new Promise((r) => setTimeout(r, 250)); if (!online) throw new Error("offline (prototype)"); return runNow(); } };

function deck() {
  const d = deckAt(99);
  d.name = "Zimone";
  d.cards = d.cards.map((c: any) => ({ ...c, imageUri: ART[c.name] ?? null, artCropUri: null }));
  d.commander = { ...d.commander, artCropUri: ART["a-zimone"] ?? null, imageUri: ART["c-zimone"] ?? null };
  return d;
}
const DECK = deck();

function Controls({ onRestart }: { onRestart: () => void }) {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const b = "cursor-pointer rounded-[6px] border border-solid border-[#555] bg-[#222] px-[6px] py-[1px] font-mono text-[10.5px] text-[#eee]";
  const on = "!border-[#e8a33d] !text-[#e8a33d]";
  const el = Math.max(0, Math.round((vnow() - startedAt) / 1000));
  return (
    <div style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", top: 2, zIndex: 9999 }} className="flex items-center gap-[4px] whitespace-nowrap rounded-[6px] bg-[#000d] px-[6px] py-[2px] font-mono text-[10.5px] text-[#ccc]">
      <span>Prototype · {Math.min(el, TOTAL / 1000)}s</span>
      {[1, 4].map((s) => <button key={s} type="button" className={`${b} ${speed === s ? on : ""}`} onClick={() => { setSpeed(s); tick((n) => n + 1); }}>{s}×</button>)}
      <button type="button" className={`${b} ${!online ? on : ""}`} onClick={() => { online = !online; tick((n) => n + 1); }}>{online ? "Go offline" : "Reconnect"}</button>
      <button type="button" className={b} onClick={onRestart}>Restart</button>
    </div>
  );
}

function Page() {
  const [k, setK] = React.useState(0);
  React.useEffect(() => { restartHook = () => setK((n) => n + 1); }, []);
  const shell = <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={[]} degraded={false} firstRun={false}
    commanderIdentity={["G", "U"]} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} />;
  const main = (
    <ZoneProvider zone="America/Denver">
      <DeckMaybeProvider deckId="d1" cards={[]}>
        <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
          <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">
            <GuidedGate key={k} deckId="d1" deckName="Zimone" initial={runNow()} onSeen={() => {}}>{shell}</GuidedGate>
          </GotItProvider></SwapToolsProvider>
        </ChangeCommanderProvider>
      </DeckMaybeProvider>
    </ZoneProvider>
  );
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "12 credits", line: null, hollow: false }, face: { name: "You", art: null, commander: null } };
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
let restartHook = () => {};
// The controls live outside <body>: an open dialog makes the page behind it inert, and the controls must stay pressable.
const ctl = document.createElement("div"); ctl.setAttribute("data-proto-controls", ""); document.documentElement.appendChild(ctl);
createRoot(ctl).render(<Controls onRestart={() => { startedAt = vnow(); online = true; restartHook(); }} />);
G.__WIDE = window.innerWidth >= 768; G.__PATH = "/decks/d1"; G.__AV = { initials: "Y", art: null };
createRoot(document.getElementById("root")!).render(<Page />);
