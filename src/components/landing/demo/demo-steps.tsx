"use client";
// What each step draws: the signed-in drawing half, from the exported fixture data, inside the demo's providers. A step takes
// only `data` (the committed projection) and draws no per-player state: every press that would write is inert through the
// providers, and nothing here reads a table, a request or a model.

import { GridView } from "../../collection/grid-view";
import { CommandersList } from "../../commanders/commanders-list";
import { CardDetailTrigger } from "../../cards/card-detail-context";
import { ChooseResultsView } from "../../intake/choose-results-view";
import type { RowDoorProps } from "../../intake/choose-row-view";
import { publicSlug } from "../../../lib/public/slug";
import { commanderPagePath } from "../../public/links";
import { landingCopy } from "../../../lib/copy/landing";
import { helpMeChooseCopy } from "../../../lib/copy/help-me-choose";
import { DEMO_PLAYER } from "../../../lib/demo/player";
import { emptyParams } from "../../../lib/intake/params";
import { DemoDeckScope, usePressedOpener } from "./demo-providers";
import { StepAnalysis, StepSuggested } from "./demo-step-analysis";
import { StepBuy, StepWhich, deckRoleOf, shoppingDeckOf } from "./demo-step-buy";
import { cardStepsFor } from "./demo-detail";
import { StepDeck } from "./demo-step-deck";
import { StepGetTo99 } from "./demo-step-get-to-99";
import { StepGuided } from "./demo-step-guided";
import { StepPlay } from "./demo-step-play";
import { StepUpgrade } from "./demo-step-upgrade";
import type { DemoCardStep } from "../../../lib/demo/project-cards";
import type { Projected } from "../../../lib/demo/projected";

export function StepCollection({ data, onOpen }: { data: Projected; onOpen: (oracleId: string, opener: HTMLElement | null) => void }) {
  const press = usePressedOpener(onOpen);
  return (
    <div className="contents" onClickCapture={press.capture}>
      <p data-testid="demo-collection-count" className="m-0 mb-[12px] font-mono text-[12px] text-[color:var(--fg-muted)]">
        {landingCopy.demo.collectionCount(data.collection.cards.length, data.collection.totalCards.toLocaleString("en-US"), DEMO_PLAYER)}
      </p>
      {/* A fixed window: no Show more (the binder holds thousands, and the step draws a handful). */}
      <GridView cards={data.collection.cards} totalCards={data.collection.totalCards} onOpen={press.open} />
    </div>
  );
}

export function StepCommanders({ data, publicPages }: { data: Projected; publicPages: boolean }) {
  // A row's press goes to the commander's PUBLIC page (its public address, not the signed-in slug), and only while public pages are on; with them off a row links nowhere. The signed-in address would send a visitor to sign in.
  return (
    <div className="flex flex-col gap-[12px]">
      <p data-testid="demo-commanders-count" className="m-0 rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-inset)] px-[14px] py-[12px] font-mono text-[12px] text-[color:var(--fg-muted)]">{landingCopy.demo.commandersCount(data.commanders.total, DEMO_PLAYER)}</p>
      <CommandersList rows={data.commanders.rows} rankBySlug={data.commanders.rankBySlug} avail="all" hrefFor={(r) => (publicPages ? commanderPagePath(publicSlug(r.name, r.oracleId)) : null)} />
    </div>
  );
}

const door = ({ oracleId, name, imageUri, preview, testId, className, children }: RowDoorProps) => (
  <CardDetailTrigger oracleId={oracleId} name={name} imageUri={imageUri} preview={preview} testId={testId} className={className}>
    {children}
  </CardDetailTrigger>
);
const noopRetry = () => {};

/** Step 3: the stored read's ranking, read-only: the wish above, the rows below, no press leaves the page. */
export function StepChoose({ data }: { data: Projected }) {
  const choose = data.choose;
  if (!choose) return null;
  const rows = choose.page.rows;
  return (
    <div className="flex flex-col gap-[14px]">
      <div data-testid="demo-wish" className="rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] p-[12px]">
        <p className="m-0 flex items-center gap-[8px] font-mono text-[10.5px] uppercase tracking-[0.06em] text-[color:var(--fg-muted)]">
          {helpMeChooseCopy.intake.extra.label}
        </p>
        <p className="m-0 mt-[6px] text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{choose.words}</p>
      </div>
      <ChooseResultsView
        page={choose.page}
        rows={rows}
        hasMore={false}
        failed={false}
        pending={false}
        trials={choose.trials}
        read="done"
        retry={noopRetry}
        showMore={noopRetry}
        door={door}
        inert
        params={{ ...emptyParams(), words: choose.words, results: true }}
        themeLabels={choose.themeLabels}
        cardName={null}
        changeHref="#"
        deckNames={choose.deckNames}
      />
    </div>
  );
}

export { DemoCardHost } from "./demo-card-host";
// The card details' loader and the lookup a press opens by (`detailFor`) ride this chunk: the frame (`demo.tsx`) imports nothing
// of them statically, so the landing's first load carries neither the modal nor the card data's decode.
export { loadDemoCardDetails, mergeCardChunks } from "../../../lib/demo/card-details";
export { detailFor } from "./demo-detail";

/** The card-details chunks the step on screen needs (`cardStepsFor`): step 9's Shopping list names the deck whose chunk it takes. */
export function cardStepsOf(data: Projected, index: number): DemoCardStep[] {
  const deck = index === 8 ? shoppingDeckOf(data) : null;
  return cardStepsFor(index, deck ? deckRoleOf(data, deck) : null);
}

/** One body per step, by index; an index past the last draws nothing. */
export function StepBody({ index, data, publicPages, onOpenCard }: { index: number; data: Projected; publicPages: boolean; onOpenCard: (oracleId: string, opener: HTMLElement | null) => void }) {
  switch (index) {
    case 0:
      return <StepCollection data={data} onOpen={onOpenCard} />;
    case 1:
      return <StepCommanders data={data} publicPages={publicPages} />;
    case 2:
      return <StepChoose data={data} />;
    // Steps 4 to 6 are the played deck (Ashling): a card pressed there carries that deck's role (`detailFor` lays that deck's own combos over the card it opens).
    case 3:
      return <DemoDeckScope role="played"><StepDeck data={data} /></DemoDeckScope>;
    case 4:
      return <DemoDeckScope role="played"><StepAnalysis data={data} /></DemoDeckScope>;
    case 5:
      return <DemoDeckScope role="played"><StepSuggested data={data} /></DemoDeckScope>;
    case 6:
      return <StepUpgrade data={data} />;
    case 7:
      return <StepGetTo99 data={data} />;
    case 8:
      return <StepBuy data={data} />;
    case 9:
      return <StepGuided />;
    case 10:
      return <StepWhich data={data} onOpenCard={onOpenCard} />;
    case 11:
      return <StepPlay data={data} />;
    default:
      return null;
  }
}
