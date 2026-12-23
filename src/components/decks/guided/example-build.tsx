"use client";

// See an example (design_handoff_the99_guided_example): a finished guided build in the result screen players already get, opened
// from the Guided build row before anything is spent. It reads a stored run, so opening it makes no call and costs no credits.
import { createPortal } from "react-dom";
import { exampleBuild } from "../../../lib/guided/example";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { GuidedRunDialog } from "./guided-run-view";
import type { GuidedRun } from "./use-guided-run";

const g: GuidedRun = { run: exampleBuild.run, starting: false, refused: false, retry: () => {}, lost: false };

/** Portalled: on a phone the row sits in New deck's build sheet, whose panel moves with a drag. Its own CardDetailProvider, so the example's cards open their details
 *  over it, look-only (`collectionEdit`): the edit sheet draws in the page, which this window has made inert, and nobody edits copies here. */
export function ExampleBuildDialog({ onClose }: { onClose: () => void }) {
  return createPortal(
    <CardDetailProvider collectionEdit={false}>
      <GuidedRunDialog deckId={exampleBuild.run.id} deckName={exampleBuild.deckName} g={g} example onClose={onClose} />
    </CardDetailProvider>,
    document.body,
  );
}
