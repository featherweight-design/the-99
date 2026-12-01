import { writeFileSync } from "node:fs";
import { shell } from "./shell";
import { GamesPanel } from "../src/components/decks/games-panel";
import { summarizeGames } from "../src/lib/decks/games";
const G = globalThis as any;
let id = 0;
const g = (result: any, d: string, o: any = {}): any => ({ id: `g${++id}`, result, podSize: 4, playedAt: new Date(d), versionNumber: 3, note: null, worked: [], hurt: [], ...o });
const GAMES = [g("win", "2026-11-28", { worked: ["engine"] }), g("loss", "2026-11-21", { hurt: ["engine"] }), g("win", "2026-11-14"), g("loss", "2026-11-07")];
for (const vw of [390, 1300]) {
  G.__VW = vw; G.__FOOT = false;
  for (const [k, games] of [["empty", []], ["full", GAMES]] as const) {
    const html = shell(<div className="mx-auto w-full max-w-[1100px]"><GamesPanel deckId="d1" deck={{ name: "Ashen Banner Parade", artUri: "art/a-ashling.jpg" }} games={games as any} summary={summarizeGames(games as any)} /></div>, "/decks/d1");
    writeFileSync(`dz/frames/g-${k}-${vw}.html`, html);
  }
}
console.log("ok");
