// Stats page fixture: 18 decks, 9 played over ~5 months, 9 never played (Hugh's own page reads 11 of 22).
import type { LineupData, LineupDeck } from "@/lib/lineup/types";

export const NOW = "2026-12-10T15:00:00.000Z";
const day = (n: number) => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();
type R = "win" | "loss" | "draw";
const g = (ago: number, result: R, podSize = 4) => ({ result, playedAt: day(ago), podSize });
const B = (mv: number, lands: number, ramp: number, draw: number, removal: number, dollars: number) => ({ manaValue: mv, lands, ramp, draw, removal, valueCents: dollars * 100 });
const D = (id: string, name: string, identity: string[], o: Partial<LineupDeck> = {}): LineupDeck => ({
  id, name, identity, brew: false, bracket: null, games: [], basis: name.replace(/^HD( Tune)? - /, ""), build: null, ...o,
});
const br = (permits: number[], answered: number | null = null) => ({ permits, answered }) as any;

export const DECKS: LineupDeck[] = [
  D("gishath", "HD - Gishath", ["W", "R", "G"], { bracket: br([3]), build: B(3.41, 36, 12, 9, 8, 412), games: [g(2, "win"), g(2, "loss"), g(9, "loss"), g(23, "win"), g(23, "loss"), g(51, "win"), g(88, "loss", 3)] }),
  D("kratos", "HD - Kratos", ["R"], { bracket: br([2]), build: B(2.96, 35, 9, 7, 10, 184), games: [g(5, "loss"), g(19, "win"), g(19, "loss"), g(74, "loss")] }),
  D("yuriko", "HD - Yuriko", ["U", "B"], { bracket: br([4, 5], 4), build: B(2.12, 31, 11, 14, 12, 1106), games: [g(9, "win"), g(37, "win"), g(37, "draw"), g(65, "loss"), g(120, "win")] }),
  D("prismari", "HD Tune - Prismari Artistry", ["U", "R"], { bracket: br([1, 2], 2), brew: true, build: B(3.18, 37, 10, 11, 7, 96), games: [g(16, "loss"), g(30, "loss")] }),
  D("brago", "HD - Brago", ["W", "U"], { bracket: br([3]), build: B(3.05, 36, 10, 10, 9, 288), games: [g(23, "win"), g(44, "loss"), g(44, "loss")] }),
  D("elves", "HD - Elves", ["G"], { bracket: br([2]), build: B(2.44, 33, 17, 9, 6, 231), games: [g(41, "win"), g(58, "loss"), g(102, "win")] }),
  D("eldrazi", "HD - Eldrazi", [], { bracket: br([5]), build: B(4.32, 38, 15, 6, 9, 764), games: [g(67, "loss"), g(67, "win")] }),
  D("wizards", "HD - Wizards", ["U"], { bracket: br([3]), build: B(2.71, 35, 9, 15, 8, 205), games: [g(96, "loss")] }),
  D("soldiers", "HD - Soldiers", ["W"], { bracket: br([2]), build: B(2.58, 35, 8, 8, 7, 142), games: [g(141, "win"), g(141, "loss")] }),
  D("sultai", "HD Tune - Sultai Arisen", ["U", "B", "G"], { bracket: br([3]), build: B(3.22, 36, 11, 10, 9, 318) }),
  D("atraxa", "HD - Atraxa", ["W", "U", "B", "G"], { bracket: br([4, 5]), build: B(3.36, 35, 13, 11, 11, 942) }),
  D("funny", "Funny Test", ["B", "R"], { brew: true, build: B(3.02, 34, 7, 8, 9, 58) }),
  D("zimone", "HD - Zimone", ["G", "U"], { bracket: br([2]), build: B(2.89, 36, 14, 9, 6, 167) }),
  D("lathliss", "HD - Lathliss", ["R"], { bracket: br([3]), build: B(3.87, 36, 11, 7, 7, 356) }),
  D("dina", "HD - Dina", ["B", "G"], { bracket: br([1, 2], 1), build: B(2.65, 36, 9, 8, 8, 74) }),
  D("ghalta", "HD - Ghalta", ["G"], { bracket: br([2]), build: B(3.94, 35, 15, 6, 5, 129) }),
  D("jodah", "HD - Jodah", ["W", "U", "B", "R", "G"], { bracket: br([4, 5], 4), build: B(3.48, 34, 14, 10, 10, 1288) }),
  D("killian", "HD - Killian", ["W", "B"], { brew: true, build: B(2.77, 36, 8, 9, 10, 88) }),
];

const S = (name: string, owned: number, decks: [string, number, number][]) => ({
  oracleId: "o-" + name.toLowerCase().replace(/\W+/g, "-"), name, owned, imageUri: null,
  decks: decks.map(([id, wants, held]) => ({ id, wants, held })),
});
export const DATA: LineupData = {
  decks: DECKS,
  pricesAsOf: day(0.08),
  cardCounts: { all: 1286, finished: 1104 },
  shared: [
    S("Sol Ring", 14, ["gishath", "kratos", "yuriko", "prismari", "brago", "elves", "eldrazi", "wizards", "soldiers", "sultai", "atraxa", "funny", "zimone", "lathliss", "dina", "ghalta", "jodah"].map((id, i) => [id, 1, i < 14 ? 1 : 0] as [string, number, number])),
    S("Arcane Signet", 9, ["gishath", "yuriko", "prismari", "brago", "sultai", "atraxa", "funny", "zimone", "dina", "jodah", "killian"].map((id, i) => [id, 1, i < 9 ? 1 : 0] as [string, number, number])),
    S("Command Tower", 12, ["gishath", "yuriko", "prismari", "brago", "sultai", "atraxa", "funny", "zimone", "dina", "jodah", "killian"].map((id) => [id, 1, 1] as [string, number, number])),
    S("Swords to Plowshares", 3, ["gishath", "brago", "soldiers", "atraxa", "jodah"].map((id, i) => [id, 1, i < 3 ? 1 : 0] as [string, number, number])),
    S("Cultivate", 4, ["gishath", "elves", "sultai", "zimone", "ghalta"].map((id, i) => [id, 1, i < 4 ? 1 : 0] as [string, number, number])),
  ],
  collection: {
    copies: 4218, cards: 2873, valueCents: 1_243_600, pricedCopies: 4180, asOf: day(0.08),
    all: { inDeckCopies: 1301, inDeckCents: 712_400 }, finished: { inDeckCopies: 1118, inDeckCents: 655_100 },
    wanted: [
      { oracleId: "w1", name: "Rhystic Study", imageUri: null, owned: 1, wants: [{ deckId: "wizards", n: 1 }], hits: [{ deckId: "wizards", pct: 71 }, { deckId: "yuriko", pct: 54 }] },
      { oracleId: "w2", name: "Smothering Tithe", imageUri: null, owned: 1, wants: [{ deckId: "soldiers", n: 1 }], hits: [{ deckId: "soldiers", pct: 48 }, { deckId: "brago", pct: 33 }] },
      { oracleId: "w3", name: "Beast Within", imageUri: null, owned: 2, wants: [{ deckId: "elves", n: 1 }], hits: [{ deckId: "elves", pct: 44 }, { deckId: "ghalta", pct: 41 }] },
    ],
  } as any,
};
