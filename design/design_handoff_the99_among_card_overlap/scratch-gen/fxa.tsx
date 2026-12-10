// Among card overlap fixture: 21 decks; the chosen deck (played today) sits at the left end, the middle or the right
// end of every strip, with long ("tied …") and short ranks mixed. Values are spaced so each rank is exact.
import type { LineupData, LineupDeck } from "@/lib/lineup/types";
export const NOW = "2026-12-10T15:00:00.000Z";
const day = (n: number) => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();
const NAMES = ["Gishath", "Kratos", "Yuriko", "Prismari Artistry", "Brago", "Elves", "Eldrazi", "Wizards", "Soldiers", "Sultai Arisen", "Atraxa",
  "Funny Test", "Zimone", "Lathliss", "Dina", "Ghalta", "Jodah", "Killian", "Ezuri", "Meren", "Edgar Markov"];
const IDS = [["R","G","W"],["R"],["U","B"],["U","R"],["W","U"],["G"],[],["U"],["W"],["U","B","G"],["W","U","B","G"],["B","R"],["G","U"],["R"],["B","G"],["G"],["W","U","B","R","G"],["W","B"],["G"],["B","G"],["W","B","R"]];
type Key = "manaValue" | "lands" | "ramp" | "draw" | "removal" | "valueCents";
// [chosen, explicit others..., then fill: n values spaced lo..hi]
type Spec = { c: number; fixed: number[]; lo: number; hi: number; dp?: number };
const S: Record<string, Record<Key, Spec>> = {
  right: {
    manaValue: { c: 3.94, fixed: [], lo: 2.12, hi: 3.87, dp: 2 },          // 1st of 21
    lands: { c: 37, fixed: [38, 38, 38, 38, 37], lo: 30, hi: 36 },           // tied 5th of 21 (Hugh's example)
    ramp: { c: 15, fixed: [17, 15], lo: 6, hi: 14 },                         // tied 2nd of 21
    draw: { c: 15, fixed: [15], lo: 6, hi: 14 },                             // tied 1st of 21
    removal: { c: 11, fixed: [12, 12], lo: 5, hi: 10 },                      // 3rd of 21
    valueCents: { c: 248_800, fixed: [], lo: 60_000, hi: 210_000 },          // 1st of 21, label $2,488.00, median over $1,000
  },
  middle: {
    manaValue: { c: 3.02, fixed: [3.94, 3.87, 3.65, 3.48, 3.41, 3.36, 3.22, 3.18, 3.11, 3.05], lo: 2.12, hi: 2.98, dp: 2 }, // 11th of 21
    lands: { c: 35, fixed: [38, 38, 37, 37, 36, 36, 36, 36, 35], lo: 30, hi: 34 },     // tied 9th of 21
    ramp: { c: 11, fixed: [17, 16, 15, 15, 14, 14, 13, 13, 12, 12, 11], lo: 5, hi: 10 }, // tied 11th of 21
    draw: { c: 10, fixed: [16, 15, 15, 14, 13, 13, 12, 12, 11, 11, 11], lo: 4, hi: 9 },  // 12th of 21
    removal: { c: 8, fixed: [12, 12, 11, 11, 10, 10, 9, 9, 9, 8], lo: 4, hi: 7 },        // tied 10th of 21
    valueCents: { c: 64_800, fixed: [128_800, 110_600, 94_200, 76_400, 71_200, 69_800, 68_100, 66_900, 65_500], lo: 5_800, hi: 60_000 }, // 10th of 21
  },
  left: {
    manaValue: { c: 2.12, fixed: [], lo: 2.44, hi: 3.94, dp: 2 },           // 21st of 21
    lands: { c: 31, fixed: [31], lo: 32, hi: 38 },                           // tied 20th of 21, the longest rank 21 decks print
    ramp: { c: 7, fixed: [5, 6], lo: 8, hi: 17 },                            // 19th of 21
    draw: { c: 4, fixed: [4], lo: 6, hi: 16 },                               // tied 20th of 21
    removal: { c: 4, fixed: [], lo: 5, hi: 12 },                             // 21st of 21
    valueCents: { c: 5_800, fixed: [], lo: 7_400, hi: 128_800 },             // 21st of 21, label $58.00
  },
};
function column(s: Spec): number[] {
  const n = 20 - s.fixed.length, dp = s.dp ?? 0;
  const fill = Array.from({ length: n }, (_, i) => +(s.lo + ((s.hi - s.lo) * i) / Math.max(1, n - 1)).toFixed(dp));
  return [s.c, ...s.fixed, ...fill];
}
export function data(pos: string): LineupData {
  const spec = S[pos];
  const cols = Object.fromEntries((Object.keys(spec) as Key[]).map((k) => [k, column(spec[k])])) as Record<Key, number[]>;
  const decks: LineupDeck[] = NAMES.map((name, i) => ({
    id: "d" + i, name: "HD - " + name, identity: IDS[i], brew: false, bracket: null, basis: name,
    games: i === 0 ? [{ result: "win", playedAt: day(0.2), podSize: 4 }] : i < 9 ? [{ result: "loss", playedAt: day(3 + i * 9), podSize: 4 }] : [],
    build: { manaValue: cols.manaValue[i], lands: Math.round(cols.lands[i]), ramp: Math.round(cols.ramp[i]), draw: Math.round(cols.draw[i]), removal: Math.round(cols.removal[i]), valueCents: Math.round(cols.valueCents[i] / 100) * 100 },
  }));
  return { decks, pricesAsOf: day(0.08), cardCounts: { all: 1286, finished: 1104 }, shared: null, collection: null } as any;
}
