"use client";
// Find a deck for it, in each state its press and its included cut can draw, on the admin's preview screens. Nothing here runs a read or
// writes to a deck: the drawing half (`fits-view-drawing.tsx`) is handed the state, as the landing demo hands it one.
import { useRef, useState } from "react";

import type { FitsRead } from "../../lib/swaps/fits";
import type { FitsReadPanel } from "../../lib/swaps/fits-read-run";
import type { FitsCutView, StoredFitsRead } from "../../lib/swaps/fits-read-state";
import { maybeCopy } from "../../lib/copy/maybe";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { Allowance } from "../../lib/model/allowance-rule";
import { ASMOR, CARD, CARD_ID, DECKS, FOUND, IMAGES, img, KRATOS, NAMES, PICKS } from "../../lib/preview/sample-fits";
import type { StateOf } from "../../lib/preview/screens";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { FitsDoor } from "../cards/fits-door";
import { fitsCandidateKey, FitsViewDrawing } from "../cards/fits-view-drawing";
import type { RowAct } from "../cards/read-row";

const copy = swapToolsCopy.fits;
const nothing = () => {};
const noCard = async () => null;

type State = StateOf<"findADeck">;
type Refusal = { deckId: string; kind: "swap" | "add" | "undo" | "maybe"; message?: string };
/** What a state changes from the finished read of five decks, the credit spent and its cut not asked for. */
type Held = {
  /** False before a read has come back: the band alone, over the free list. */
  read?: false;
  cut?: FitsCutView;
  act?: RowAct;
  refused?: Refusal;
  stored?: Partial<StoredFitsRead>;
  /** Opened on another visit, so it is dated rather than `just now`. */
  later?: true;
  running?: true;
  allowance?: Partial<Allowance>;
  free?: number;
  fits?: FitsRead["fits"];
  holds?: FitsRead["holds"];
  colors?: string[];
  staple?: FitsRead["card"]["role"];
  notes?: Record<string, string>;
  listRefused?: string;
  /** The free list's Maybeboard: the deck the card is parked on, and the one that refused it. */
  parked?: string;
  maybeRefused?: { deckId: string; message: string };
};

const ONE = DECKS.slice(0, 1);
const HOLDS: FitsRead["holds"] = [{ id: "h1", name: "Burn Book", commanders: ["Torbran, Thane of Red Fell"], quantity: 1 }];
const spentFree = { used: 25, nextAt: new Date("2026-12-29T03:48:00Z") };
const stale = (reason: "deck" | "overview", ...decks: string[]): Held => ({ later: true, stored: { current: false, changed: decks.map((deckId) => ({ deckId, reason })) } });
const noFit: Partial<StoredFitsRead> = { outcome: "noFit", refunded: true, picks: [] };
const swapped: RowAct = { kind: "swapped", swapId: "preview" };

const HELD: Record<Exclude<State, "fitsDoor" | "fitsListFailed">, Held> = {
  fitsOffer: { read: false },
  fitsOfferOne: { read: false, fits: ONE },
  fitsNoCredits: { read: false, allowance: { ...spentFree, reopensAt: spentFree.nextAt } },
  fitsPaused: { read: false, allowance: { paused: true } },
  fitsTooMany: { read: false },
  fitsRunning: { read: false, running: true },
  fitsRunningOne: { read: false, running: true, fits: ONE },
  fitsRunFailed: { read: false },
  fitsChoose: {},
  fitsOneDeck: { fits: ONE, stored: { picks: PICKS.slice(0, 1) } },
  fitsThin: { stored: { refunded: true, picks: PICKS.slice(0, 1) } },
  fitsNoFit: { stored: noFit },
  fitsNoFitOne: { fits: ONE, stored: noFit },
  fitsFinding: { cut: { deckId: "d1", state: "finding", step: "reading" } },
  fitsWeighing: { cut: { deckId: "d1", state: "finding", step: "weighing" } },
  fitsChecking: { cut: { deckId: "d1", state: "finding", step: "checking" } },
  fitsFound: { cut: FOUND },
  fitsCutFailed: { cut: { deckId: "d1", state: "failed" } },
  fitsToBuy: { cut: FOUND, free: 0 },
  fitsSwapped: { cut: FOUND, act: swapped },
  fitsAdded: { act: { kind: "added", toBuy: false } },
  fitsAddedToBuy: { act: { kind: "added", toBuy: true }, free: 0 },
  fitsMaybe: { act: { kind: "maybe" } },
  fitsSwapRefused: { cut: FOUND, refused: { deckId: "d1", kind: "swap" } },
  fitsAddRefused: { refused: { deckId: "d1", kind: "add" } },
  fitsMaybeRefused: { refused: { deckId: "d1", kind: "maybe", message: maybeCopy.error.fallback } },
  fitsUndoRefused: { cut: FOUND, act: swapped, refused: { deckId: "d1", kind: "undo" } },
  fitsStored: { later: true },
  fitsNoFitStored: { later: true, stored: noFit },
  fitsStaleDeck: stale("deck", "d1"),
  fitsStaleMany: stale("deck", "d1", "d2"),
  fitsStaleOverview: stale("overview", "d1"),
  fitsStaleSet: { later: true, stored: { current: false, setChanged: true } },
  fitsNoFitStale: { later: true, stored: { ...noFit, current: false, changed: [{ deckId: "d1", reason: "deck" }] } },
  fitsRunAgain: { ...stale("deck", "d1"), running: true },
  fitsStalePaid: { ...stale("deck", "d1"), allowance: { ...spentFree, pack: 7 } },
  fitsStaleWelcome: { ...stale("deck", "d1"), allowance: { ...spentFree, welcome: 7 } },
  fitsStaleEarned: { ...stale("deck", "d1"), allowance: { ...spentFree, earned: 7 } },
  // Each of the three notes an Add can leave, one to a deck.
  fitsListAdded: { read: false, free: 0, notes: { d1: copy.addedFree, d2: copy.addedUsedLast, d3: copy.addedToBuy } },
  fitsListMaybe: { read: false, parked: "d1", maybeRefused: { deckId: "d2", message: maybeCopy.error.fallback } },
  fitsListRefused: { read: false, listRefused: "d1" },
  fitsHolds: { read: false, holds: HOLDS },
  fitsAllHold: { read: false, fits: [], holds: HOLDS },
  fitsNoneOne: { read: false, fits: [] },
  fitsNoneTwo: { read: false, fits: [], colors: ["U", "R"] },
  fitsNoneThree: { read: false, fits: [], colors: ["U", "B", "R"] },
  fitsStaple: { read: false, staple: "removal" },
  fitsStapleNoRole: { read: false, staple: "other", fits: DECKS.map((d) => ({ ...d, need: null })) },
};

export function HeldFindDeck({ state }: { state: State }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [foldOpen, setFoldOpen] = useState(false);
  // The line under the button in card details, drawn alone: the card it sits on is not this screen's.
  if (state === "fitsDoor") return <div className="p-[24px]"><FitsDoor cardName={CARD} onPress={nothing} pickerOpen={false} layout="column" reading /></div>;
  const listFailed = state === "fitsListFailed";
  const h: Held = listFailed ? { read: false } : HELD[state];
  const { fits = DECKS, holds = [], free = 1, colors = ["R"] } = h;
  const role = h.staple ?? "removal";
  const read: FitsRead = {
    card: { oracleId: CARD_ID, name: CARD, colorIdentity: colors, commanderLegal: true, role },
    staple: h.staple !== undefined, owned: 1, free, fits, holds, excluded: [],
  };
  const stored: StoredFitsRead | null = h.read === false ? null : {
    readId: "preview", outcome: "picks", refunded: false, at: "2026-12-28T20:00:00Z",
    candidates: fits.length, changed: [], setChanged: false, resolved: [], current: true, cut: h.cut ?? null, picks: PICKS, ...h.stored,
  };
  const panel: FitsReadPanel = {
    fits: read, candidates: fits.length, names: NAMES, images: IMAGES, commanderIds: { d1: [KRATOS], d2: [ASMOR] },
    allowance: { used: 3, limit: 25, nextAt: null, reopensAt: null, ...h.allowance },
    view: { pending: null, stored, failed: null },
  };
  return (
    <CardDetailProvider fetchCard={noCard}>
      <div className="mx-auto w-full max-w-[640px] md:py-[20px]">
        <FitsViewDrawing
          card={{ oracleId: CARD_ID, colorIdentity: colors }} name={CARD} owned={1} freeNow={free} countsKnown panel={listFailed ? null : panel} cardImage={img("normal", CARD_ID)}
          list={{
            read: listFailed ? null : read, shown: listFailed ? [] : fits, holds, role, loadState: listFailed ? "failed" : "ready",
            busy: null, refused: h.listRefused ?? null, noteFor: (id) => h.notes?.[id] ?? null,
          }}
          running={h.running ? 1 : null} now={6001} runCount={null} pressFailed={state === "fitsRunFailed"}
          tooBigFor={state === "fitsTooMany" ? fitsCandidateKey(panel, read) : null} fresh={h.later ? null : "preview"} foldOpen={foldOpen} busy={false} writing={false} refused={h.refused ?? null}
          actFor={(id) => (id === "d1" ? h.act ?? null : null)} cutFailedFor={h.cut?.state === "failed" ? "d1" : null}
          announced="" bodyReady restored leaving={false} headingRef={headingRef}
          onBack={nothing} onOpenCard={nothing} onPress={nothing} onToggleFold={() => setFoldOpen((o) => !o)} onRetryList={nothing}
          onSwap={nothing} onFindCut={nothing} onAddRead={nothing} onAddFree={nothing} onMaybe={nothing} maybeFor={(id) => id === h.parked} maybeRefused={h.maybeRefused ?? null}
        />
      </div>
    </CardDetailProvider>
  );
}
