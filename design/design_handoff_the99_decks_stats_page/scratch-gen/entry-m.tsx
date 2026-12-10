import * as React from "react";
import { createRoot } from "react-dom/client";
import { GameMatchups } from "@/components/decks/game-matchups";
import { summarizeMatchups } from "@/lib/decks/matchups";
import type { DeckGame } from "@/lib/decks/games";
import type { GameOpponent } from "@/lib/decks/game-opponents";

const FIX: any = (window as any).FIX;
const game = (id: string, result: DeckGame["result"]): DeckGame => ({ id, result, podSize: 4, playedAt: new Date(Date.parse("2026-12-01") - Number(id.slice(1)) * 86400000 * 3), versionNumber: null, note: null, worked: [], hurt: [] } as any);
const seat = (n: number, ci: string[], won = false): GameOpponent => ({ seat: n, friend: null, deckName: null, commander: { oracleId: "c" + ci.join("") + n, name: "X", imageUri: null }, partner: null, colorIdentity: ci, label: null, won } as any);
const games = [game("g1", "loss"), game("g2", "win"), game("g3", "loss"), game("g4", "win"), game("g5", "loss")];
const by: Record<string, GameOpponent[]> = {
  g1: [seat(1, ["B", "R", "G"], true), seat(2, ["U", "B", "R"]), seat(3, ["W", "G"])],
  g2: [seat(1, ["B", "R", "G"]), seat(2, ["R"]), seat(3, ["W", "U", "B", "R", "G"])],
  g3: [seat(1, ["W", "G"], true), seat(2, []), seat(3, ["W", "U", "B", "G"])],
  g4: [seat(1, ["U", "B", "R"]), seat(2, ["R"])],
  g5: [seat(1, ["B", "R", "G"]), seat(2, ["W", "U", "B", "G"], true)],
};
const m = summarizeMatchups(games, new Map(Object.entries(by)));
function App() {
  return <div style={FIX.w >= 1000 ? { width: 1000, margin: "0 auto", padding: "24px 26px" } : { padding: "20px 16px" }}><GameMatchups matchups={m} /></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
