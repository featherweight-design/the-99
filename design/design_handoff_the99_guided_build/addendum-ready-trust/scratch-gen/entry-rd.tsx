import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedRunDialog } from "@/components/decks/guided/guided-run-view";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
const FIX: any = (window as any).FIX;
const words = "Lean and fast. Fewer lands, and win off Yuriko's reveals.";
const c = (key: string, oracleId: string, name: string, file: string) => [key, { oracleId, name, imageUri: "art/" + file + ".jpg" }];
const plan = { stages: [
  "Drop evasive one-drops like [[Slither Blade]] and Changeling Outcast, then ninjutsu Yuriko in on turn two.",
  "Stack the top with Brainstorm and Mystical Tutor while [[Ingenious Infiltrator]] and Satoru Umezawa refill the hand.",
  "Reveal [[Draco]], Shadow of Mortality or Enter the Infinite off Yuriko's triggers: each one takes double-digit life from every opponent.",
], cards: Object.fromEntries([c("slither blade", "o1", "Slither Blade", "c-slither-blade"), c("ingenious infiltrator", "o2", "Ingenious Infiltrator", "c-ingenious-infiltrator"), c("draco", "o3", "Draco", "c-draco")]) };
const R = (role: string, names: string[]) => ({ role, cards: names.map((n) => ({ name: n, reason: "" })) });
const roles = [
  { role: "theme", cards: Array.from({ length: 20 }, (_, i) => ({ name: "Ninja " + i, reason: "" })) },
  { role: "payoff", cards: [
    { name: "Draco", reason: "Mana value 16: one Yuriko trigger takes 16 life from each opponent. Never meant to be cast.", kept: true },
    { name: "Shadow of Mortality", reason: "Mana value 17 when revealed. Late in a game it can still be cast for a few black.", kept: true, buy: true },
    { name: "Enter the Infinite", reason: "Mana value 12 when revealed, and it stacks the next reveal if it’s ever cast.", kept: true },
    { name: "Temporal Trespass", reason: "Mana value 11 when revealed; delve casts it cheaply for another attack step. The one extra turn bracket 3 allows." },
    { name: "Dig Through Time", reason: "Mana value 8 when revealed; delve makes it a two-mana dig for the next piece." },
    { name: "Treasure Cruise", reason: "Mana value 8 when revealed, and a cheap refill once the graveyard fills." },
    { name: "Gush", reason: "Mana value 5 when revealed, and free to cast by returning two Islands." },
    { name: "Force of Will", reason: "Mana value 5 when revealed, and a free answer to the spell that would stop the plan." },
  ] },
  R("ramp", "abcdefgh".split("")), R("draw", "abcdefghij".split("")), R("removal", "abcdefghij".split("")), R("wipe", ["a", "b"]),
  R("protection", "abcde".split("")), R("engine", "abcd".split("")), R("utility", ["a", "b", "c"]),
];
const v2 = { commanderName: "Yuriko", themes: [{ key: "ninjas", label: "Ninjas" }, { key: "castFree", label: "Big reveals" }],
  weighed: { mechanics: ["Ninjutsu", "Reveals the top card", "Damage equal to its mana value"], lands: { count: 29, avg: "2.4", reveals: 8, basics: 17 },
    gc: ["Mystical Tutor"], gcMax: 3, combos: false, spares: 41, winCons: ["Draco", "Shadow of Mortality", "Enter the Infinite"], words: ["Fewer lands"], critic: 3 },
  roles };
const run: any = { id: "g1", state: "done", strategyKey: "ninjas", strategyLabel: "Ninjas", createdAt: new Date(Date.now() - 300000), pairs: Array.from({ length: 16 }, (_, i) => ({ addId: "a" + i, cutId: "c" + i })),
  buyTotalCents: 4304, bracketBefore: 2, bracketAfter: 3, bracketTarget: 3, poolMode: "cap", budgetCents: null, kept: [], direction: words, errorClass: null, heldBuys: null,
  plan, built: [{ kind: "foundation", n: 52, buy: 0 }, { kind: "best", n: 31, buy: 6 }, { kind: "guided", n: 16, buy: 9 }],
  ...(FIX.prop ? { v2, openRole: FIX.open } : {}) };
const g: any = { run, retry: () => {}, starting: false, refused: false };
createRoot(document.getElementById("root")!).render(<ZoneProvider zone="America/Chicago"><CardDetailProvider fetchCard={async () => null}><div className="min-h-dvh"><GuidedRunDialog deckId="d1" deckName="Yuriko" g={g} onClose={() => {}} /></div></CardDetailProvider></ZoneProvider>);
