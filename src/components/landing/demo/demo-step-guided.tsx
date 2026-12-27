"use client";
// Step 5 of twelve, the Guided build: a finished run drawn by the shipped Ready screen (`ResultView`), as another player's (`example`). It is
// the one example every place shows (`guided/example.ts`), not the fixture's, so a new export of the demo leaves it alone.

import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { exampleBuild } from "../../../lib/guided/example";
import { ResultView } from "../../decks/guided/guided-result-view";

export function StepGuided() {
  const { deckName, run } = exampleBuild;
  return (
    <div data-testid="demo-guided" className="mx-auto flex w-full max-w-[720px] flex-col gap-[14px]">
      <h4 className="m-0 font-display text-[24px] font-normal text-[color:var(--fg)] md:text-[28px]">{guidedBuildCopy.run.result.title(deckName)}</h4>
      <ResultView run={run} deckName={deckName} example />
    </div>
  );
}
