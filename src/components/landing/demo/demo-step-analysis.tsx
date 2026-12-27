"use client";
// Steps 5 and 6, on the played deck: the Analysis tab whole (the verdict, the climb, the findings, the benchmarks, with the Overview
// beside the verdict) and Suggested changes' stored run. Both are the signed-in drawing halves handed the stored reading and the
// stored run from the committed projection. "How this deck wins" is drawn under the Overview as well as in the full one, where the
// app keeps it, so a visitor who opens nothing still sees it. The paid presses (Analyze again, Write an overview, Apply, Undo) do
// not draw; a pick is held on screen and stored nowhere (`demo`), and the presses that remain are handed callbacks that write nothing.

import { AnalysisPanel } from "../../decks/analysis-panel";
import type { DeclarationControl } from "../../decks/declaration";
import { HowDeckWins } from "../../decks/how-deck-wins";
import type { ProfileState } from "../../decks/deck-profile-state";
import { SuggestedChangesRun, type SuggestionSetActions } from "../../decks/suggested-changes-run";
import { SynopsisOverview, useNamedArt } from "../../decks/synopsis-overview";
import type { FindingArt } from "../../decks/receipt-modal";
import type { LineItem } from "../../../lib/tuning/state";
import type { Projected } from "../../../lib/demo/projected";
import { DemoHead } from "./demo-tabs";

const noop = () => {};
// `isLine` (`lib/tuning/state.ts`) is the same test, but that file sits in a directory the public surface may not reach by
// value, so the demo states it over the type alone.
const isLineItem = (item: { side?: "add" | "cut" }): item is LineItem => item.side !== undefined;

/** "How this deck wins" as the app's full Overview draws it, without the note: the plan the Overview was written with. */
function DemoWins({ overview, art }: { overview: NonNullable<Projected["overview"]>; art: FindingArt }) {
  const plan = overview.state.synopsis?.content?.wins;
  const named = useNamedArt(art, overview.state.art);
  return plan ? <HowDeckWins plan={plan} art={named} note={null} readOnly /> : null;
}

export function StepAnalysis({ data }: { data: Projected }) {
  const played = data.decks.played;
  const reading = data.analysis.reading;
  const state: ProfileState = { kind: "ready", ...reading };
  // The declaration's ask is a control that writes (the player's answer), so it draws only where the deck already carries one.
  const declaration: DeclarationControl | undefined =
    played.declared !== null ? { declared: played.declared, version: reading.versionNumber, previous: null, onDeclare: noop, refused: false } : undefined;
  const overview = data.overview;
  return (
    <div data-testid="demo-analysis">
      <DemoHead deckName={played.deckName} />
      {/* The panel carries the deck page's own padding; the step has its own, so it is taken back. */}
      <div className="-mx-[16px] -mt-[18px] md:-mx-[30px] md:-mt-6">
      <AnalysisPanel
        state={state}
        onRequest={noop}
        declaration={declaration}
        art={played.analysis.art}
        ledgerAvailability={played.analysis.ledgerAvailability}
        overview={overview ? (
          <>
          <SynopsisOverview
            state={overview.state}
            busy={false}
            deckName={played.deckName}
            commanderId={played.commander?.oracleId ?? null}
            commanderArt={played.commander?.artCropUri ?? null}
            art={played.analysis.art}
            readingFresh={reading.fresh}
            settled
            onWrite={noop}
            onRetry={noop}
            onSeeWhich={noop}
            reanalyze={{ onPress: noop, disabled: true, note: null }}
            wins={<DemoWins overview={overview} art={played.analysis.art} />}
          />
          <div className="mt-[18px] empty:hidden md:mt-[20px]"><DemoWins overview={overview} art={played.analysis.art} /></div>
          </>
        ) : null}
      />
      </div>
    </div>
  );
}

/** The run's writes: a pick answers yes and is stored nowhere (the component holds it on screen); `demo` draws no Apply, so neither that nor its Undo is ever called. */
const refuse = async () => ({ ok: false as const, message: "" });
const INERT_ACTIONS: SuggestionSetActions = {
  apply: refuse,
  undo: refuse,
  pick: async () => ({ ok: true }),
};

export function StepSuggested({ data }: { data: Projected }) {
  const suggested = data.suggested;
  if (!suggested) return null;
  const played = data.decks.played;
  const { state } = suggested;
  return (
    // The tally bar sits above the app's tab bar and deck foot; the demo has neither, so it sits at the foot of the step.
    <div data-testid="demo-suggested" style={{ ["--tabbar-h" as string]: "0px", ["--deck-foot-h" as string]: "0px" }}>
      <DemoHead deckName={played.deckName} />
      <SuggestedChangesRun
        runId={suggested.runId}
        deckId={suggested.deckId}
        ask={state.itemsAsk ?? null}
        lines={state.items.filter(isLineItem)}
        live={null}
        startedAt={null}
        report={state.itemsValidationReport}
        permits={played.permits ?? []}
        declared={played.declared}
        newestPriceAsOf={state.newestPriceAsOf}
        figures={played.runFigures}
        drift={null}
        actions={INERT_ACTIONS}
        onChanged={async () => null}
        onAnnounce={noop}
        onNewRun={noop}
        strongestFirst={state.itemsStrongestFirst === true}
        demo
        groupingInMemory
      />
    </div>
  );
}
