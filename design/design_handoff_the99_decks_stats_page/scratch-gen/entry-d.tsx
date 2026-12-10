import * as React from "react";
import { createRoot } from "react-dom/client";
import { DeckStatsView } from "@/components/decks/deck-stats-view";
import { manaCurve, typeCurve } from "@/lib/decks/stats";
import { jobTally } from "@/lib/decks/job-tally";
// Per-deck Stats tab, to show Shell's new band there too: Curve, Jobs, Money drawn; the rest as titled empty cards.
const list = [
  { cmc: 1, quantity: 6, typeLine: "Creature — Elf" }, { cmc: 2, quantity: 12, typeLine: "Creature — Elf" }, { cmc: 2, quantity: 5, typeLine: "Instant" },
  { cmc: 3, quantity: 10, typeLine: "Creature — Elf" }, { cmc: 3, quantity: 4, typeLine: "Sorcery" }, { cmc: 4, quantity: 7, typeLine: "Enchantment" },
  { cmc: 5, quantity: 4, typeLine: "Creature — Elf" }, { cmc: 6, quantity: 2, typeLine: "Artifact" }, { cmc: 0, quantity: 36, typeLine: "Basic Land — Forest" },
];
const byCard: any = { a: ["ramp"], b: ["ramp", "draw"], c: ["removal"], d: ["draw"], e: ["ramp"], f: ["wipes"] };
const cards = [
  { oracleId: "a", name: "Sol Ring", copies: 1 }, { oracleId: "b", name: "Wayfarer's Bauble", copies: 1 }, { oracleId: "c", name: "Beast Within", copies: 1 },
  { oracleId: "d", name: "Guardian Project", copies: 1 }, { oracleId: "e", name: "Cultivate", copies: 1 }, { oracleId: "f", name: "Toxic Deluge", copies: 1 },
];
const money: any = { total: 100, basics: 12, owned: { copies: 76, cents: 41230, pricedCopies: 76 }, toBuy: { copies: 12, cents: 7415, pricedCopies: 12 },
  value: { cents: 48645, pricedCopies: 88, copies: 88 }, priciest: [{ oracleId: "a", name: "The Great Henge", cents: 3820, qualifier: null, toBuy: true }, { oracleId: "b", name: "Doubling Season", cents: 2960, qualifier: null, toBuy: false }] };
const data: any = { curve: manaCurve(list), types: typeCurve(list), jobs: jobTally(cards, byCard), money };
createRoot(document.getElementById("root")!).render(<div className="min-h-dvh bg-[color:var(--bg)] pt-[10px]"><DeckStatsView data={data} /></div>);
