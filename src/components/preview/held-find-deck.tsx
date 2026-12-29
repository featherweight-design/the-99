"use client";
// Find a deck for it, in each state its press and its included cut can draw, on the admin's preview screens. Nothing here runs a read or
// writes to a deck: the drawing half (`fits-view-drawing.tsx`) is handed the state, as the landing demo hands it one.
import { useRef, useState } from "react";

import type { FitsRead } from "../../lib/swaps/fits";
import type { FitsReadPanel } from "../../lib/swaps/fits-read-run";
import type { FitsCutView, StoredFitsRead } from "../../lib/swaps/fits-read-state";
import { ASMOR, CARD, CARD_ID, DECKS, FOUND, IMAGES, img, KRATOS, NAMES, PICKS } from "../../lib/preview/sample-fits";
import type { StateOf } from "../../lib/preview/screens";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { fitsCandidateKey, FitsViewDrawing } from "../cards/fits-view-drawing";
import type { RowAct } from "../cards/read-row";

const nothing = () => {};
const noCard = async () => null;

type State = StateOf<"findADeck">;
const CUT: Partial<Record<State, FitsCutView>> = {
  fitsFinding: { deckId: "d1", state: "finding", step: "reading" }, fitsWeighing: { deckId: "d1", state: "finding", step: "weighing" }, fitsChecking: { deckId: "d1", state: "finding", step: "checking" },
  fitsFound: FOUND, fitsSwapped: FOUND, fitsToBuy: FOUND, fitsCutFailed: { deckId: "d1", state: "failed" },
};
const ACT: Partial<Record<State, RowAct>> = { fitsSwapped: { kind: "swapped", swapId: "preview" }, fitsAdded: { kind: "added", toBuy: false } };
const NOT_READ: readonly State[] = ["fitsOffer", "fitsOfferOne", "fitsRunning", "fitsRunFailed", "fitsTooMany"];

export function HeldFindDeck({ state }: { state: State }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [foldOpen, setFoldOpen] = useState(false);
  const fits = state === "fitsOfferOne" ? DECKS.slice(0, 1) : DECKS;
  const free = state === "fitsToBuy" ? 0 : 1;
  const read: FitsRead = {
    card: { oracleId: CARD_ID, name: CARD, colorIdentity: ["R"], commanderLegal: true, role: "removal" },
    staple: false, owned: free, free, fits, holds: [], excluded: [],
  };
  const stored: StoredFitsRead | null = NOT_READ.includes(state) ? null : {
    readId: "preview", outcome: state === "fitsNoFit" ? "noFit" : "picks", refunded: state === "fitsNoFit" || state === "fitsThin", at: "2026-12-28T20:00:00Z",
    candidates: fits.length, changed: [], setChanged: false, resolved: [], current: true, cut: CUT[state] ?? null,
    picks: state === "fitsNoFit" ? [] : state === "fitsThin" ? PICKS.slice(0, 1) : PICKS,
  };
  const panel: FitsReadPanel = {
    fits: read, candidates: fits.length, names: NAMES, images: IMAGES, commanderIds: { d1: [KRATOS], d2: [ASMOR] },
    allowance: { used: 3, limit: 25, nextAt: null, reopensAt: null },
    view: { pending: null, stored, failed: null },
  };
  return (
    <CardDetailProvider fetchCard={noCard}>
      <div className="mx-auto w-full max-w-[640px] md:py-[20px]">
        <FitsViewDrawing
          card={{ oracleId: CARD_ID, colorIdentity: ["R"] }} name={CARD} owned={free} freeNow={free} countsKnown panel={panel} cardImage={img("normal", CARD_ID)}
          list={{ read, shown: fits, holds: [], role: "removal", loadState: "ready", busy: null, refused: null, noteFor: () => null }}
          running={state === "fitsRunning" ? 1 : null} now={6001} runCount={null} pressFailed={state === "fitsRunFailed"}
          tooBigFor={state === "fitsTooMany" ? fitsCandidateKey(panel, read) : null} fresh="preview" foldOpen={foldOpen} busy={false} writing={false} refused={null}
          actFor={(id) => (id === "d1" ? ACT[state] ?? null : null)} cutFailedFor={state === "fitsCutFailed" ? "d1" : null}
          announced="" bodyReady restored leaving={false} headingRef={headingRef}
          onBack={nothing} onOpenCard={nothing} onPress={nothing} onToggleFold={() => setFoldOpen((o) => !o)} onRetryList={nothing}
          onSwap={nothing} onFindCut={nothing} onAddRead={nothing} onAddFree={nothing} onMaybe={nothing} maybeFor={() => false}
        />
      </div>
    </CardDetailProvider>
  );
}
