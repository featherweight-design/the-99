"use client";
// The step after a file is picked draws at once, from the one fact the client has (the file's name), while the server
// reads the file and counts it. Its figures stand as skeleton bars and a 2px progress edge runs along the step body's top.
// The shapes are the screen that lands, so nothing moves when the figures arrive. A file that cannot be read fails in
// place: the step's title says so and one alert box gives the reason and the ways on.

import type { ReactNode } from "react";
import { importReviewCopy } from "../../lib/copy/import-review";
import { replaceCopy } from "../../lib/copy/replace";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { refreshCopy } from "../../lib/copy/refresh";
import { allGuideApps } from "../../lib/copy/collection-sources";
import type { SourceId } from "../../lib/manabox/parse";
import { BAR } from "../ui/tile-skeleton";
import { GhostButton, PrimaryButton } from "../ui/button";
import { ArrowLabel } from "../ui/chevron";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { DeckBox, DeckBoxBand } from "../decks/deck-box";
import { ExportGuides } from "./export-guides";
import { FLOW_HEAD_WITH_FILE, FLOW_HEAD_ASIDE, FLOW_HEAD_TITLE, FLOW_TITLE, STEP_BODY, STEP_BODY_ARIA, STEP_FOOT, STEP_FRAME } from "./review-parts";

/** Why a file could not be read. `upload` is the upload itself failing; the rest are what the file's own text says. */
export type ReadFailure =
  | { kind: "noColumn"; column: "Name" | "Quantity"; app: SourceId | null }
  | { kind: "notUtf8" }
  | { kind: "noCards" }
  /** The server read the rows and matched none of their names. `list`: they were pasted, not a file's. */
  | { kind: "noMatch"; rows: number; list?: boolean }
  | { kind: "upload" }
  | { kind: "refused"; message: string };

/** What a failed step's controls do. `onRetry` is offered for an upload that failed, where the same file can go again. */
export type ReadFailureActions = { onChoose: () => void; onPaste: () => void; onRetry?: () => void };

/** The step the pick opened while the server works (`stage`), or the failure that ended it. */
export type ReadingState = { stage: "reading" | "comparing" } | ({ failure: ReadFailure } & ReadFailureActions);

/**
 * A 2px progress bar along the top edge of the step body (its parent is `relative`), so it takes no room and nothing below
 * it moves when the figures land. It creeps and never fills (`anim-creep`); still at 45% under reduced motion.
 */
export function ProgressEdge() {
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 z-[1] h-[2px] overflow-hidden bg-[color:var(--border)]">
      <div className="anim-creep h-full bg-[color:var(--accent)]" />
    </div>
  );
}

/** The step's title on a failure: the upload's own, a file that was read and matched nothing, or the shipped `unreadable`. */
export const failTitle = (f: ReadFailure) => {
  const e = importReviewCopy.errors;
  if (f.kind === "upload") return e.uploadFailedHead;
  return f.kind === "noMatch" ? (f.list ? e.noMatch.headList : e.noMatch.head) : e.unreadable.replace(/\.$/, "");
};

/** One breathing bar. */
export function Bar({ w, h = 12, className = "" }: { w: number | string; h?: number; className?: string }) {
  return <span aria-hidden className={`anim-skeleton inline-block align-middle ${BAR} ${className}`} style={{ width: typeof w === "number" ? `${w}px` : w, height: h }} />;
}

const link = `${TOUCH_HIT_INLINE} inline cursor-pointer border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)] underline underline-offset-[3px]`;

/** The failure's box: the shipped no-column alert (danger wash, bold line, body), with its ways on under it. */
export function ReadFailedBox({ failure, onChoose, onPaste, onRetry }: { failure: ReadFailure } & ReadFailureActions) {
  const e = importReviewCopy.errors;
  // A pasted list's first way on is another list, and a file is the other one.
  const list = failure.kind === "noMatch" && failure.list;
  const appName = failure.kind === "noColumn" && failure.app ? allGuideApps.find((a) => a.id === failure.app)?.name : undefined;
  // The upload's failure has no bold line: the step's title already says it failed, and saying it twice reads as a stutter.
  let title: string | null = null;
  let body: ReactNode;
  if (failure.kind === "noColumn") {
    title = e.noColumn.title(failure.column);
    body = (
      <>
        {e.noColumn.before}
        <ExportGuides className={link}>{e.noColumn.link}</ExportGuides>
        {e.noColumn.after}
      </>
    );
  } else if (failure.kind === "notUtf8") {
    title = e.notUtf8Title;
    body = e.notUtf8Body;
  } else if (failure.kind === "noCards") {
    title = e.noCards.title;
    body = e.noCards.body;
  } else if (failure.kind === "noMatch") {
    title = e.noMatch.title;
    body = failure.list ? e.noMatch.bodyList(failure.rows) : e.noMatch.body(failure.rows);
  } else if (failure.kind === "refused") {
    // The server read the file and said why it cannot be used: its own reason, as the shipped entry showed it.
    body = failure.message;
  } else {
    body = e.uploadFailedBody;
  }
  return (
    <div
      role="alert"
      data-read-failed={failure.kind}
      className="flex w-full flex-col gap-[6px] rounded-[10px] border border-solid border-[color:color-mix(in_oklab,var(--danger)_60%,transparent)] bg-[color:color-mix(in_oklab,var(--danger)_8%,transparent)] p-[12px_14px_14px] text-left md:p-[16px_18px_18px]"
    >
      {title ? <b className="font-sans text-[14px] font-semibold text-[color:var(--fg)] md:text-[15px]">{title}</b> : null}
      {failure.kind === "noColumn" && failure.app && appName ? (
        <p data-from-app={failure.app} className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-body)]">
          {e.fromApp.lead(appName)}{" "}
          <ExportGuides openApp={failure.app} className={link}>{e.fromApp.link(appName)}</ExportGuides>
        </p>
      ) : null}
      <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-body)]">{body}</p>
      <div className="mt-[8px] flex flex-col gap-[8px] sm:flex-row">
        {failure.kind === "upload" && onRetry ? (
          <PrimaryButton type="button" onClick={onRetry} className="h-[44px] px-[20px] text-[14px] sm:h-[38px]">{collectionEditCopy.upload.retry}</PrimaryButton>
        ) : (
          <PrimaryButton type="button" onClick={list ? onPaste : onChoose} className="h-[44px] px-[20px] text-[14px] sm:h-[38px]">{list ? e.noMatch.pasteAnother : e.chooseAnother}</PrimaryButton>
        )}
        <GhostButton type="button" onClick={list ? onChoose : onPaste} className="h-[44px] px-[18px] text-[14px] font-normal sm:h-[38px]">{list ? refreshCopy.firstRun.uploadCsv : refreshCopy.firstRun.pasteList}</GhostButton>
      </div>
    </div>
  );
}

/**
 * A FIRST upload's review while the server reads the file, and its failure. The shipped review's frame: the phone's
 * `Review import` header with the file, the desktop's step line and title, the first-upload summary panel with its
 * figure and file line as bars, two issue boxes of skeleton rows, and the confirm bar with Continue held. Embedded (first
 * run's step-1 card) there is no header and no frame: the card's own title and its REVIEWING line say where the reader is.
 */
export function FirstReviewReading({ filename, state, embedded, onCancel }: { filename: string; state: ReadingState; embedded?: boolean; onCancel: () => void }) {
  const r = importReviewCopy.review;
  const failure = "failure" in state ? state : null;
  return (
    <section className={embedded ? "flex flex-col" : STEP_FRAME}>
      {embedded ? null : (
        <div className={FLOW_HEAD_WITH_FILE}>
          <span className={FLOW_HEAD_TITLE}>{failure ? failTitle(failure.failure) : r.titleFirst}</span>
          <span className={FLOW_HEAD_ASIDE}>{filename}</span>
        </div>
      )}
      <div
        {...(embedded ? {} : STEP_BODY_ARIA)}
        className={`relative flex-1 md:mx-auto md:w-full md:max-w-[1280px] md:p-[36px_56px_20px] ${embedded ? "p-[0_14px]" : `p-[16px] ${STEP_BODY}`}`}
      >
        <p className="hidden md:block m-0 font-mono text-[11px] tracking-[0.06em] text-[color:var(--fg-faint)]">
          {r.stepFirst} · {filename}
        </p>
        <h1 className={`hidden md:block mt-[10px]! ${FLOW_TITLE}`}>{failure ? failTitle(failure.failure) : r.titleFirst}</h1>
        {failure ? (
          <div className="mt-[4px] md:mt-[24px] md:max-w-[640px]">
            <ReadFailedBox {...failure} />
          </div>
        ) : (
          <>
            <ProgressEdge />
            {/* The first-upload summary panel: the figure as a bar, and the status in the file line's own slot, where the
                rows read and skipped land. */}
            <section className="mt-[16px] overflow-hidden rounded-[12px] border border-[color:var(--border)] bg-[color:var(--surface)] md:mt-[24px]">
              <div className="p-[14px_14px_12px] md:flex md:items-baseline md:gap-[18px] md:p-[18px_20px_16px]">
                <p aria-hidden className="m-0 flex h-[25px] items-center gap-[10px] md:h-[32px]">
                  <Bar w={64} h={20} className="md:h-[26px]! md:w-[84px]!" />
                  <Bar w={170} h={12} className="md:w-[200px]!" />
                </p>
                <p role="status" className="m-0 mt-[6px] font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)] md:mt-0 md:text-[12px]">{r.reading}</p>
              </div>
            </section>
            {/* The two issue boxes, side by side from md as the review draws them, two rows each. */}
            <div aria-hidden className="mt-[16px] grid grid-cols-1 gap-[22px] md:mt-[24px] md:grid-cols-2">
              {([[150, [70, 52]], [120, [58, 66]]] as const).map(([band, rowsW], b) => (
                <DeckBox key={b} className="mt-0! w-full min-w-0 self-start md:mt-0!">
                  <DeckBoxBand title={<Bar w={band} h={12} />} />
                  <ul className="m-0 flex list-none flex-col p-0">
                    {rowsW.map((w, i) => (
                      <li key={i} className="flex min-h-[58px] items-center gap-[12px] px-[14px] py-[8px] [border-top:1px_solid_var(--border)] first:[border-top:0] md:px-[16px]">
                        <span className="flex min-w-0 flex-1 flex-col gap-[8px]"><Bar w={`${w}%`} h={11} /><Bar w={90} h={9} /></span>
                        <Bar w={22} h={10} />
                      </li>
                    ))}
                  </ul>
                </DeckBox>
              ))}
            </div>
          </>
        )}
      </div>
      <div
        className={`${STEP_FOOT} z-10 p-[12px_16px_14px] md:flex md:items-center md:gap-[20px] md:p-[16px_56px]`}
        style={{ background: "var(--surface-rail)", borderTop: "1px solid var(--border-strong)" }}
      >
        <div className="mb-[10px] flex justify-center md:mb-0 md:justify-start">{failure ? <span className="h-[14px]" /> : <Bar w={200} h={11} />}</div>
        <div className="flex gap-[10px] md:ml-auto md:flex-none md:gap-[12px]">
          <GhostButton type="button" onClick={onCancel} className="flex-none h-[46px] md:h-auto rounded-[10px] md:rounded-lg px-[18px] md:px-[20px] md:py-[12px] text-[14px] max-md:font-normal">
            {replaceCopy.review.cancel}
          </GhostButton>
          <PrimaryButton type="button" disabled className="flex-1 md:flex-none h-[46px] md:h-auto rounded-[10px] md:rounded-lg text-[15px] md:text-[14px] md:whitespace-nowrap md:py-[12px] px-0 md:px-[24px]">
            <ArrowLabel>{r.continueImport}</ArrowLabel>
          </PrimaryButton>
        </div>
      </div>
    </section>
  );
}
