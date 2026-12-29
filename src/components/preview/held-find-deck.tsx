"use client";
// Find a deck for it, in each state its press and its included cut can draw, on the admin's preview screens. Nothing here runs a read or
// writes to a deck: the drawing half (`fits-view-drawing.tsx`) is handed the state, as the landing demo hands it one.
import { useRef, useState } from "react";

import type { FitsRead } from "../../lib/swaps/fits";
import type { FitsReadPanel } from "../../lib/swaps/fits-read-run";
import type { FitsCutView, StoredFitsPick, StoredFitsRead } from "../../lib/swaps/fits-read-state";
import type { StateOf } from "../../lib/preview/screens";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { fitsCandidateKey, FitsViewDrawing } from "../cards/fits-view-drawing";
import type { RowAct } from "../cards/read-row";

const nothing = () => {};
const noCard = async () => null;
const img = (kind: "normal" | "art_crop", id: string) => `https://cards.scryfall.io/${kind}/front/${id[0]}/${id[1]}/${id}.jpg`;

const CARD = "Jennika's Technique";
const CARD_ID = "df559199-c8b9-455b-aa07-0a042348de96";
/** A card's id here is its printing's: nothing looks one up. */
const REPERCUSSION = "d0f3c78e-16c0-4fbc-8ef4-fbf610f9d464";
const DIAMOND = "5a561484-438b-4ce9-911e-97078ac5b0fa";
const WITCH = "8adbd4a5-3171-495a-a540-0ecf280b77fc";
const KRATOS = "fb97e2a1-0e86-4c12-8d31-6ff7b825ca10";
const ASMOR = "d99a9a7d-d9ca-4c11-80ab-e39d5943a315";

const DECKS: FitsRead["fits"] = [
  { id: "d1", name: "Kratos", commanders: ["Kratos, God of War"], need: null, reason: { kind: "theme", theme: "finisher", n: 6 }, art: img("art_crop", KRATOS), size: 100 },
  { id: "d2", name: "Food Fight", commanders: ["Asmoranomardicadaistinaculdacar"], need: { role: "removal", have: 5, target: 8 }, reason: null, art: img("art_crop", ASMOR), size: 100 },
  { id: "d3", name: "Zada’s Copies", commanders: ["Zada, Hedron Grinder"], need: null, reason: { kind: "theme", theme: "spellslinger", n: 22 }, art: img("art_crop", "d582b933-adbe-4706-a3c9-c19b6c52fd72"), size: 100 },
  { id: "d4", name: "Goblin Rush", commanders: ["Krenko, Mob Boss"], need: { role: "removal", have: 4, target: 8 }, reason: null, art: img("art_crop", "824b2d73-2151-4e5e-9f05-8f63e2bdcaa9"), size: 100 },
  { id: "d5", name: "Dragon Hoard", commanders: ["The Ur-Dragon"], need: null, reason: null, art: img("art_crop", "10d42b35-844f-4a64-9981-c6118d45e826"), size: 100 },
];
const PICKS: StoredFitsPick[] = [
  {
    deckId: "d1", planSource: "v2", cut: null, cites: [], parts: [
      { card: REPERCUSSION }, { text: " turns damage dealt to each creature into life loss for its controller, so it makes " }, { card: CARD_ID },
      { text: " sweep the board while burning every player, which is how this deck plans to win." },
    ],
  },
  {
    deckId: "d2", planSource: "v2", cut: null, cites: [], parts: [
      { text: "Wraths keep the board in check here, so " }, { card: CARD_ID }, { text: " clears small creatures while " }, { card: WITCH }, { text: " drains opponents as Food is cashed in." },
    ],
  },
];
const NAMES = { [CARD_ID]: CARD, [REPERCUSSION]: "Repercussion", [DIAMOND]: "Fire Diamond", [WITCH]: "Tempting Witch", [KRATOS]: "Kratos, God of War", [ASMOR]: "Asmoranomardicadaistinaculdacar" };
const IMAGES = Object.fromEntries(Object.keys(NAMES).map((id) => [id, img("normal", id)]));
const FOUND: FitsCutView = { deckId: "d1", state: "found", oracleId: DIAMOND, reason: "Enters tapped, while the deck’s other two-mana rocks do not." };

type State = StateOf<"findADeck">;
const CUT: Partial<Record<State, FitsCutView>> = {
  fitsFinding: { deckId: "d1", state: "finding" }, fitsFound: FOUND, fitsSwapped: FOUND, fitsToBuy: FOUND, fitsCutFailed: { deckId: "d1", state: "failed" },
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
    fits: read, candidates: fits.length, planSources: {}, names: NAMES, images: IMAGES, commanderIds: { d1: [KRATOS], d2: [ASMOR] },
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
