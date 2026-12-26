// The made-up people, pod and table the admin's preview screens name (`/preview/screens`). Here because only the social layer mints
// a name. No row of anyone's is read: every value is written below.
import { SAMPLE_CARDS } from "../preview/sample-cards";
import { named } from "../person-name/mint";
import type { LinkOwner } from "./link-landing";
import type { ClosedHow, ClosedTable } from "./rule-zero-table";
import type { OpenTable } from "./rule-zero";
import type { TableGame } from "./rule-zero-games";
import type { HomeLogEntry } from "./rule-zero-log-home";
import type { TradeListRow } from "./trade-reads";
import type { TradeStatus } from "./trade-rules";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const PREVIEW_FRIEND: LinkOwner = { publicId: "preview", displayName: named("Sam"), commander: null };
const ALEX = named("Alex");
const JO = named("Jo");
export const PREVIEW_POD = named("Friday night pod");
/** The deck a preview is about, made up as the people are. */
export const PREVIEW_DECK = "Lands matter";

const face = (name: string, commanderArt: string | null = null) => ({ name: named(name), artCropUri: commanderArt });

/** One row per state a trade's row can be in, in the order a player meets them. */
export function previewTrades(nowMs: number): TradeListRow[] {
  const states: readonly [TradeListRow["row"]["state"], TradeStatus, boolean, boolean][] = [
    ["offer", "open", true, false],
    ["countered", "open", true, false],
    ["look", "open", true, false],
    ["offered", "open", false, true],
    ["accepted", "accepted", true, true],
    ["accepted", "accepted", true, false],
    ["themMarked", "accepted", true, false],
    ["youMarked", "accepted", false, true],
    ["traded", "traded", false, false],
    ["declined", "declined", false, true],
    ["declined", "declined", false, false],
    ["withdrawn", "withdrawn", false, false],
    ["rescinded", "rescinded", false, false],
    ["expired", "expired", false, false],
  ];
  return states.map(([state, status, waitsOnYou, byYou], i) => ({
    id: `preview-${i}`,
    friend: { publicId: PREVIEW_FRIEND.publicId, displayName: PREVIEW_FRIEND.displayName, commander: null },
    row: { state, waitsOnYou, byYou },
    status,
    theirs: ["Sol Ring", "Arcane Signet"],
    yours: ["Swiftfoot Boots"],
    theirImage: SAMPLE_CARDS["Sol Ring"],
    yourImage: SAMPLE_CARDS["Swiftfoot Boots"],
    goneName: state === "look" ? "Sol Ring" : null,
    daysLeft: 9,
    createdAt: new Date(nowMs - 5 * DAY),
    confirmed: false,
    tradedAt: state === "traded" ? new Date(nowMs - DAY) : null,
    at: new Date(nowMs - DAY),
  }));
}

function tableGame(nowMs: number, loggedAt: Date | null): TableGame {
  return {
    gameMs: nowMs - 20 * HOUR,
    startedAt: new Date(nowMs - 20 * HOUR),
    deckId: "preview",
    deckName: PREVIEW_DECK,
    result: { kind: "won", name: ALEX },
    seats: [
      { name: ALEX, you: false, place: 1, artCropUri: null },
      { name: "You", you: true, place: 2, artCropUri: null },
      { name: PREVIEW_FRIEND.displayName, you: false, place: 3, artCropUri: null },
      { name: JO, you: false, place: 4, artCropUri: null },
    ],
    loggedAt,
    until: new Date(nowMs + 6 * DAY),
  };
}

export type ClosedKind = "morning" | "closedByYou" | "closedByHost" | "gameToLog" | "gameLogged" | "tooLate";

export function previewClosedTable(kind: ClosedKind, nowMs: number): ClosedTable {
  const at = new Date(nowMs - 14 * HOUR);
  const how: ClosedHow =
    kind === "closedByYou" ? { kind: "host", byYou: true, by: null, at, logOpen: true }
      : kind === "closedByHost" ? { kind: "host", byYou: false, by: ALEX, at, logOpen: true }
        : { kind: "morning", at };
  return {
    tableId: "preview",
    viewerDeckId: "preview",
    viewerDeckName: PREVIEW_DECK,
    pastKept: kind === "tooLate",
    endedAt: kind === "tooLate" ? new Date(nowMs - 9 * DAY) : at,
    podName: PREVIEW_POD,
    setBy: kind === "closedByYou" ? null : ALEX,
    how,
    faces: [{ name: "You", artCropUri: null }, face("Alex"), face("Sam"), face("Jo")],
    loggedAt: null,
    games: kind === "gameToLog" ? [tableGame(nowMs, null)] : kind === "gameLogged" ? [tableGame(nowMs, new Date(nowMs - 2 * HOUR))] : [],
  };
}

export function previewOpenTable(kind: "seated" | "seatWaits" | "yourTable", nowMs: number): OpenTable {
  return {
    tableId: "preview",
    podId: "preview",
    podName: PREVIEW_POD,
    closesAt: new Date(nowMs + 8 * HOUR),
    setByYou: kind === "yourTable",
    setterName: kind === "yourTable" ? "You" : ALEX,
    yourDeck: kind === "seatWaits" ? null : PREVIEW_DECK,
    seats: [
      { displayName: "You", you: true, commander: null },
      { displayName: ALEX, you: false, commander: null },
      { displayName: PREVIEW_FRIEND.displayName, you: false, commander: null },
      { displayName: JO, you: false, commander: null },
    ],
  };
}

/** One game from a pod's table and one from the life tracker, which names nobody. */
export function previewGamesToLog(nowMs: number): HomeLogEntry[] {
  return [
    { ...tableGame(nowMs, null), tableId: "preview", podName: PREVIEW_POD },
    { gameMs: nowMs - 2 * DAY, startedAt: new Date(nowMs - 2 * DAY), deckId: "preview", deckName: PREVIEW_DECK, seatCount: 4, place: 1, until: new Date(nowMs + 5 * DAY) },
  ];
}
