import type { ScoredPrinting } from "../../../lib/card-scan/match";
import type { PrintingChoice } from "../../../lib/collection/catalog-read";
import type { ServerState } from "../../../lib/scan/server-scan";
import type { ModelLoad } from "../../../lib/scan/model-progress";
import type { ScanGuess, ScanLoading, ScanPanel, ScanScreen } from "./scan-view";

/**
 * The scanner's screen from what the server scanner knows (`src/lib/scan/server-scan.ts`, PR 2b) and what the
 * player has done, pure. Under server matching one lookup answers a card that has held steady, so the drawn
 * "three agreeing frames" become the scanner's own steps: a card settling or being looked up is `unsure`, and the
 * answer is `sure` or `notSure` by the margin gate the lookup already applied (`result.sure`).
 */
export type ScanInputs = {
  /** `getUserMedia` refused, or no camera. */
  blocked: boolean;
  server: ServerState;
  /** The detector sees a card in the frame (before it has settled). */
  cardInView: boolean;
  dark: boolean;
  /** The guess under the player's finger (V4), frozen while the press is down. */
  held: ScanGuess | null;
  /** The card just added (V5), shown until the hook lets it go (`addedLeft`, `ADDED_MS`). */
  added: { guess: ScanGuess; owned?: { have: number; after: number } | null } | null;
  /** Copies of each card on the list, by oracle id. */
  onList: ReadonlyMap<string, number>;
  /** The card last added, and whether the frame has emptied since: unbroken view is a duplicate, not a new copy. */
  lastAdded: { oracleId: string; emptiedSince: boolean } | null;
  /** An answer the player turned down with None of these: it is not offered again, and reading carries on. */
  dismissed: object | null;
  /** Normal mode's printing step for the card read (or picked), and its printings once they load. */
  choosing?: { guess: ScanGuess; choices: PrintingChoice[] | null } | null;
};

export function scanScreen(i: ScanInputs): ScanScreen {
  if (i.blocked) return { kind: "blocked" };
  const scanning = (panel: Extract<ScanScreen, { kind: "scanning" }>["panel"]): ScanScreen => ({ kind: "scanning", panel, dark: i.dark });
  // Add another copy opens the step over the confirmation, which is there again if the step is turned down.
  if (i.choosing) return scanning({ kind: "choose", guess: i.choosing.guess, choices: i.choosing.choices });
  if (i.added) {
    // At least the copy just added: the list's own count may land a render after the add answers.
    const count = Math.max(1, i.onList.get(i.added.guess.oracleId) ?? 0);
    return scanning({ kind: "added", guess: i.added.guess, count, settling: i.server.kind === "looking" || i.server.kind === "retrying", owned: i.added.owned ?? null });
  }
  if (i.held) return scanning({ kind: "sure", guess: i.held, held: true, again: againFor(i, i.held.oracleId) });
  const s = i.server;
  switch (s.kind) {
    case "idle":
      return scanning(i.cardInView ? { kind: "unsure", agreeing: 0 } : { kind: "looking" });
    case "looking":
      return scanning({ kind: "unsure", agreeing: 1 });
    case "retrying":
      return scanning({ kind: "unsure", agreeing: 2 });
    case "match": {
      if (s.result === i.dismissed) return scanning({ kind: "unsure", agreeing: 0 });
      const guesses = s.result.guesses.map(toScanGuess);
      if (guesses.length === 0) return scanning({ kind: "looking" });
      // Token scan pick P1: a read whose best guess is a token asks, sure or not, in both modes. Its tokens only: a card
      // among the guesses is left to None of these and the search.
      if (guesses[0].kind === "token") {
        const tokens = guesses.filter((g) => g.kind === "token").slice(0, 3);
        return scanning({ kind: "pickToken", guesses: tokens, listed: tokens.map((g) => i.onList.get(g.oracleId) ?? 0) });
      }
      if (s.result.sure) return scanning({ kind: "sure", guess: guesses[0], held: false, again: againFor(i, guesses[0].oracleId) });
      // No sheen signal reaches the scanner yet, so the sleeve line stays off rather than guessing.
      return scanning({ kind: "notSure", guesses: guesses.slice(0, 3), sleeves: false });
    }
    // A refusal or a failed lookup leaves the screen looking; the hook says why once, in a toast.
    case "refused":
    case "failed":
      return scanning({ kind: "looking" });
  }
}

/**
 * Whether the scanner's newest state says the card just added is no longer the one in view, or null when it says
 * nothing either way. A missed frame, a hand across the card and a lookup on its way say nothing, so the confirmation
 * stands through them (Hugh, 2026-12-27: the panel flickered). The answer it was added from, or any answer naming it
 * first, sure or not (a blurred frame of the same card reads as not sure), or asking the question it was picked from
 * again, is still that card; every other answer is another one. A lookup that struggles lets go, so a card put down in its
 * place on a slow connection is seen being read. The frame emptying is not told here: the tracker says that itself.
 */
export function addedLeft(added: { oracleId: string; answer: Match["result"] | null }, s: ServerState, steady = true): boolean | null {
  switch (s.kind) {
    case "idle":
    case "looking":
      return null;
    case "match":
      // Without the scanner release only a sure answer naming the card is still it.
      if (!steady) return !(s.result === added.answer || (s.result.sure && s.result.guesses[0]?.oracleId === added.oracleId));
      return !(s.result === added.answer || s.result.guesses[0]?.oracleId === added.oracleId || (added.answer !== null && asks(s) && sameCards(added.answer, s.result)));
    case "retrying":
    case "refused":
    case "failed":
      return true;
  }
}

/**
 * Whether a frame's answer leaves the card just added unread: nothing answers, or the scanner is still working out
 * what it sees with no lookup out. A lookup on its way is a wait, not a card gone.
 */
export function goesUnseen(s: ServerState, waiting: boolean): boolean {
  return s.kind === "idle" || (s.kind === "looking" && !waiting);
}

type Match = Extract<ServerState, { kind: "match" }>;

/** Whether an answer is a question to the player: Not sure, or a token's pick. */
const asks = (m: Match) => m.result.guesses.length > 0 && (!m.result.sure || m.result.guesses[0].kind === "token");

/** Whether two answers name the same cards, in any order. */
function sameCards(a: Match["result"], b: Match["result"]): boolean {
  const names = (r: Match["result"]) => r.guesses.map((g) => g.oracleId).sort().join();
  return names(a) === names(b);
}

/**
 * The question on screen after the scanner's newest state (scanner release, R1): once asked it stands through missed
 * frames, blur and lookups on their way, as the confirmation does, until another answer comes or the lookups say
 * something is wrong. A card read again to the same cards keeps the question it had, in its order, so no tile moves
 * under a finger. The frame emptying is not told here: the tracker says that itself.
 */
export function nextAsked(asked: Match | null, s: ServerState): Match | null {
  switch (s.kind) {
    case "idle":
    case "looking":
      return asked;
    case "match": {
      if (!asks(s)) return null;
      return asked && sameCards(asked.result, s.result) ? asked : s;
    }
    case "retrying":
    case "refused":
    case "failed":
      return null;
  }
}

function againFor(i: ScanInputs, oracleId: string): Extract<ScanPanel, { kind: "sure" }>["again"] {
  const count = i.onList.get(oracleId) ?? 0;
  const unbroken = i.lastAdded?.oracleId === oracleId && !i.lastAdded.emptiedSince;
  // A card just added that never left the frame stays a duplicate even if its line was removed since (count 0): it is
  // not taken again until the frame empties, and the panel says so rather than waiting on an add that never comes.
  if (unbroken) return { kind: "duplicate", count };
  return count === 0 ? null : { kind: "second", count };
}

export function toScanGuess(g: {
  oracleId: string; name: string; typeLine?: string; imageUri?: string | null; printings?: readonly ScoredPrinting[]; kind?: "card" | "token"; owned?: number; scryfallId?: string; finishes?: readonly string[];
}): ScanGuess {
  return {
    oracleId: g.oracleId, name: g.name, typeLine: g.typeLine ?? "", imageUri: g.imageUri ?? null, ...(g.printings?.length ? { printings: g.printings } : {}),
    // Token scan pick E1/E2: the match answer names a token row and the reader's copies of it.
    ...(g.kind === "token" ? { kind: "token" as const, owned: g.owned ?? 0, ...(g.scryfallId ? { tokenPrintingId: g.scryfallId, ...(g.finishes?.length ? { tokenFinishes: g.finishes } : {}) } : {}) } : {}),
  };
}

/** How long a cached open may take before it says it is starting (loading L4): a faster device never sees it. */
export const REOPEN_AFTER_MS = 400;

/**
 * Which loading state the looking panel draws, pure (loading addendum, READINESS items 2 and 5). Ready, none: the
 * shipped looking panel (loading L3). A model file downloading picks loading L1 at once, its bar counting only the
 * files that download (a cached one adds nothing), then loading L2 once every downloaded file is in. With nothing
 * downloading (both cached, or still being looked up), the shipped looking panel holds until `waited` (400ms after
 * the open), then loading L4. A download that failed keeps loading L1 while the next frame tries again, and the retry
 * starts as a download at 0 (`trackModelFile`), so it never flashes loading L4.
 */
export function scanLoading(load: ModelLoad | null, ready: boolean, waited: boolean): ScanLoading | null {
  if (ready) return null;
  const net = load ? Object.values(load.files).filter((f) => f.from === "network") : [];
  if (load && net.length > 0) {
    const done = net.reduce((a, f) => a + f.loaded, 0);
    const total = net.every((f) => f.total !== null) ? net.reduce((a, f) => a + (f.total ?? 0), 0) : null;
    // Loading L2 only once every file is in: a cached file still being hash-checked may yet fail and download.
    const almost = net.every((f) => f.done) && Object.values(load.files).every((f) => f.done || f.failed);
    return { kind: almost ? "almost" : "download", done, total, firstLine: !load.cacheless };
  }
  return waited ? { kind: "reopen" } : null;
}
