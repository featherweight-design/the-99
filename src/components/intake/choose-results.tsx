"use client";
// The signed-in results list: `ChooseResultsView` (the drawing, shared with the landing demo) wired to this reader's
// state: the rows' ownership counts (a request), *Show 12 more* (a server action), the model read's phase, and the card detail.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { fetchFigures } from "../../lib/intake/figure-request";
import { moreRows } from "../../app/decks/new/choose/results-actions";
import { captureEngagement } from "../../lib/analytics/posthog";
import { helpMeChooseCopy as copy } from "../../lib/copy/help-me-choose";
import type { ChooseParams } from "../../lib/intake/params";
import type { ResultRow, ResultsPage } from "../../lib/intake/rows";
import { TOO_NARROW_BELOW } from "../../lib/intake/vocabulary";
import { StallWatch } from "../shell/nav-stall";
import { ChooseResultsView } from "./choose-results-view";
import { cardDoor } from "./choose-row";
import type { Trial } from "./choose-row-view";
import { useReadPhase, useReportPool } from "./read-panel";

export function ChooseResults({
  page,
  queryString,
  ...view
}: {
  page: ResultsPage;
  params: ChooseParams;
  /** Theme slug to its vocabulary label. */
  themeLabels: Record<string, string>;
  cardName: string | null;
  /** The build-around card buys with no live price, by its chip: the 4e line before a row's figures land. */
  cardUnpriced?: boolean;
  /** The page's own query string, which the figures route and the paging action re-parse. */
  queryString: string;
  changeHref: string;
  /** A deck commander's oracle id to its short name, for the read's reasons. */
  deckNames?: Readonly<Record<string, string>>;
  /** A run opened from History: lines naming a deleted deck say so. */
  pastRun?: boolean;
  /** See `ChooseRow`: false after a failed deck lookup, so no line claims a deck was deleted. */
  pastReasons?: boolean;
  /** A past run's picks the search no longer lists, drawn as one group after the open picks. */
  gone?: React.ReactNode;
}) {
  const [rows, setRows] = useState<ResultRow[]>(page.rows);
  const [hasMore, setHasMore] = useState(page.hasMore);
  const [failed, setFailed] = useState(false);
  const read = useReadPhase();
  // A model read that ran in front of the reader just finished ok: sent when the phase turns "reading" to "done" in
  // this mount, so a reload, a back navigation or a past run opened from History (a phase that starts "done") sends nothing.
  const sawReading = useRef(false);
  useEffect(() => {
    if (read === "reading") sawReading.current = true;
    if (read !== "done" || !sawReading.current || view.pastRun || rows.length === 0) return;
    sawReading.current = false;
    captureEngagement("recommendation_run", { surface: "choose" });
  }, [read, view.pastRun, rows.length]);
  // The read's step 1 names how many commanders the answers allow: this list is that pool.
  const reportPool = useReportPool();
  useEffect(() => { reportPool(page.total); }, [reportPool, page.total]);
  const [pending, startTransition] = useTransition();

  // THE ROWS' OWNERSHIP FIGURES, counted a slice at a time by a request, not a Server Action: Next
  // runs a page's actions one after another, so a slice held a card's details and *Show 12 more* behind it. A row absent from the map is still counting.
  const [trials, setTrials] = useState<Record<string, Trial>>({});
  const count = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    fetchFigures(ids, queryString).then(
      (got) => setTrials((prev) => ({
        ...prev,
        ...Object.fromEntries(ids.map((id): [string, Trial] => [id, got[id] ? { state: "ready", figures: got[id]! } : { state: "failed" }])),
      })),
      () => setTrials((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id): [string, Trial] => [id, { state: "failed" }])) })),
    );
  }, [queryString]);
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    count(page.rows.map((r) => r.oracleId));
  }, [count, page.rows]);
  const retry = (id: string) => {
    setTrials((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    count([id]);
  };

  // The next slice in the order this list was drawn in: a page drawn before its read settled asks
  // without `r`, so a settle between two slices cannot cut the second from a different order.
  const moreQuery = rows.some((r) => r.reason) ? queryString : withoutRead(queryString);

  const showMore = () =>
    startTransition(async () => {
      try {
        const next = await moreRows(moreQuery, rows.length);
        const seen = new Set(rows.map((r) => r.oracleId));
        const fresh = next.rows.filter((r) => !seen.has(r.oracleId));
        setRows((prev) => [...prev, ...fresh]);
        count(fresh.map((r) => r.oracleId));
        setHasMore(next.hasMore);
        setFailed(false);
      } catch (e) {
        captureClientError("intake.results-more", e);
        setFailed(true);
      }
    });

  return (
    <ChooseResultsView
      {...view}
      page={page}
      rows={rows}
      hasMore={hasMore}
      failed={failed}
      pending={pending}
      trials={trials}
      read={read}
      retry={retry}
      showMore={showMore}
      door={cardDoor}
    />
  );
}

/**
 * The loading state stood in for the list while the read the form started is pending: the same
 * skeleton, and the pool the free search counted, which the read's step 1 names ("Scanning the N
 * commanders"). The rows themselves are not drawn (`page.tsx`, `holdList`).
 */
export function HeldResults({ total, by, figures }: { total: number; by?: string; figures?: number }) {
  const reportPool = useReportPool();
  useEffect(() => { reportPool(total); }, [reportPool, total]);
  return <ResultsSkeleton by={by} watch={false} reasons total={total} figures={figures} />;
}

/**
 * Searching (5c): the order line's heading over the shape of the results it becomes: three best fits,
 * then rows, on `ChooseRowView`'s own boxes and grids, so they land where it stood (Hugh,
 * 2026-12-22): only text that wraps differently, or the too-narrow note, moves them. They breathe (`anim-skeleton`; Hugh, 2026-10-12, superseding the STATES invariant that
 * held them still): opacity alone, no shimmer.
 * `by` names what orders the results; the route's loading screen has no labels to name it with
 * (they come from the database), so it passes none and the line's room is held until the page arrives.
 * `reasons`: the read's picks are coming, each with a line on why.
 * `figures`: how many figures each result carries, one per theme and one for the card built around (`figureCount`).
 * `total`: how many commanders the answers allow, once known: too few for best fits draws that many rows alone.
 */
// It carries `data-loading-screen` and `StallWatch` as every in-page `LoadingScreen` does: it is the
// page's own Suspense fallback and the route loader's body, so the stuck-loader diagnostic watches it.
// `HeldResults` passes `watch={false}`: there it stands in while a model read runs, which may take
// longer than the 8 seconds a stuck page is reported at, by design.
export function ResultsSkeleton({ by, watch = true, reasons = false, total, figures = 1 }: { by?: string; watch?: boolean; reasons?: boolean; total?: number; figures?: number }) {
  // The results draw best fits only from `TOO_NARROW_BELOW` rows up; under that they are rows alone.
  const best = total === undefined || total >= TOO_NARROW_BELOW;
  return (
    <div aria-busy="true" data-testid="results-searching" data-loading-screen={watch ? "" : undefined} className="flex flex-col gap-[14px] md:gap-[18px]">
      {watch ? <StallWatch /> : null}
      <div className="flex flex-col gap-[5px] max-w-[640px]">
        <h2 className="m-0 font-display font-semibold text-[16px] md:text-[18px] [text-wrap:pretty] text-[color:var(--fg)]">{copy.results.loadingHead}</h2>
        {/* The read's order line runs to two lines on a phone, so its room is held there. */}
        <p className={`m-0 min-h-[1.55em] ${reasons ? "max-md:min-h-[3.1em]" : ""} text-[12.5px] md:text-[13px] leading-[1.55] [text-wrap:pretty] text-[color:var(--fg-muted)]`}>
          {by === undefined ? null : copy.results.loadingSub(by)}
        </p>
      </div>
      {/* One wrapper carries the breath, so every part pulses together. Its gaps are the results' own. */}
      <div aria-hidden className="anim-skeleton flex flex-col gap-[14px] md:gap-[18px]">
        {best && (
          <div className="flex flex-col gap-[10px]">
            <Bar line="h-[20px] md:h-[22px]" bar="h-[13px] w-[104px]" />
            <ol className="m-0 p-0 list-none grid grid-cols-1 gap-[10px] md:grid-cols-[repeat(3,minmax(0,1fr))] md:gap-[14px]">
              {["72%", "60%", "66%"].map((w) => <BestFitSkeleton key={w} name={w} reasons={reasons} figures={figures} />)}
            </ol>
            <Bar line="h-[20px] md:h-[22px] mt-[14px]" bar="h-[13px] w-[152px]" />
          </div>
        )}
        <ol className="m-0 p-0 list-none flex flex-col gap-[10px]">
          {["44%", "36%", "40%"].slice(0, best ? undefined : total).map((w) => <RowSkeleton key={w} name={w} reasons={reasons} figures={figures} />)}
        </ol>
      </div>
    </div>
  );
}

/** One line of text to come: `line` is the height the text takes, `bar` the bar drawn inside it. */
function Bar({ line, bar, width, quiet = false }: { line: string; bar: string; width?: string; quiet?: boolean }) {
  return (
    <span className={`flex items-center ${line}`}>
      <span className={`block max-w-full rounded-[5px] ${quiet ? "bg-[color:var(--surface-raised)]" : "bg-[color:var(--elevated)]"} ${bar}`} style={{ width }} />
    </span>
  );
}

/** A best fit to come, on `ChooseRowView`'s best-fit box: the art, the name, the reason, the figure, the ownership line. */
function BestFitSkeleton({ name, reasons, figures }: { name: string; reasons: boolean; figures: number }) {
  return (
    <li className="flex flex-row md:flex-col overflow-hidden rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)]">
      <span className="block shrink-0 w-[88px] md:w-full md:aspect-[626/457] bg-[color:var(--elevated)]" />
      <span className="flex flex-col gap-[9px] min-w-0 flex-1 p-[11px_12px] md:p-[14px_15px_15px]">
        <Bar line="h-[22px] md:h-[25px]" bar="h-[13px]" width={name} />
        {reasons && (
          <span className="flex flex-col">
            <Bar line="h-[19px]" bar="h-[8px]" width="96%" quiet />
            <Bar line="h-[19px]" bar="h-[8px]" width="88%" quiet />
            {/* Three narrow cards side by side: the line runs longer there. */}
            <span className="hidden md:block lg:hidden">
              <Bar line="h-[19px]" bar="h-[8px]" width="92%" quiet />
              <Bar line="h-[20px]" bar="h-[8px]" width="84%" quiet />
            </span>
            <Bar line="h-[19px]" bar="h-[8px]" width="46%" quiet />
          </span>
        )}
        <span className="flex flex-col gap-[4px]">
          {Array.from({ length: figures }, (_, i) => <Bar key={i} line="h-[19px] md:h-[22px]" bar="h-[8px]" width="62%" quiet />)}
        </span>
        <span className="block h-px bg-[color:var(--border)]" />
        <span className="flex flex-col">
          <Bar line="h-[17px] md:h-[18px]" bar="h-[8px]" width="78%" quiet />
          <span className="hidden md:block lg:hidden"><Bar line="h-[18px]" bar="h-[8px]" width="84%" quiet /></span>
          <Bar line="h-[16px] md:h-[18px]" bar="h-[8px]" width="58%" quiet />
        </span>
      </span>
    </li>
  );
}

/** A row to come, on `ChooseRowView`'s row grid: the thumb, the name, the reason, the figure, the ownership line. */
function RowSkeleton({ name, reasons, figures }: { name: string; reasons: boolean; figures: number }) {
  return (
    <li
      className={[
        "grid items-center rounded-[10px] md:rounded-[11px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)]",
        "grid-cols-[40px_minmax(0,1fr)_14px] gap-x-[11px] gap-y-[5px] p-[10px_12px]",
        "md:grid-cols-[40px_minmax(0,1fr)_340px_14px] md:gap-x-[16px] md:gap-y-[7px] md:p-[12px_15px]",
      ].join(" ")}
    >
      <span className={`col-start-1 row-start-1 self-center block w-[40px] h-[56px] rounded-[5px] bg-[color:var(--elevated)] ${reasons ? "row-span-4 md:row-span-3" : "row-span-3 md:row-span-2"}`} />
      <span className="col-start-2 row-start-1 min-w-0"><Bar line="h-[21px] md:h-[24px]" bar="h-[12px]" width={name} /></span>
      {reasons && (
        <span className="col-start-2 row-start-2 min-w-0 flex flex-col">
          <Bar line="h-[19px]" bar="h-[8px]" width="92%" quiet />
          {/* The line wraps to a second below the width that holds it whole. */}
          <span className="lg:hidden"><Bar line="h-[19px]" bar="h-[8px]" width="54%" quiet /></span>
        </span>
      )}
      <span className={`col-start-2 md:col-start-3 md:row-start-1 self-center min-w-0 flex flex-col gap-[2px] md:gap-[5px] ${reasons ? "row-start-3 md:row-span-3" : "row-start-2 md:row-span-2"}`}>
        {Array.from({ length: figures }, (_, i) => <Bar key={i} line="h-[15px] md:h-[21px]" bar="h-[8px]" width="56%" quiet />)}
      </span>
      <span className={`col-start-2 min-w-0 flex flex-col ${reasons ? "row-start-4 md:row-start-3" : "row-start-3 md:row-start-2"}`}>
        <Bar line="h-[18px]" bar="h-[8px]" width="70%" quiet />
        <span className="hidden md:block lg:hidden"><Bar line="h-[18px]" bar="h-[8px]" width="82%" quiet /></span>
        <span className="lg:hidden"><Bar line="h-[15px] md:h-[18px]" bar="h-[8px]" width="48%" quiet /></span>
      </span>
    </li>
  );
}

/** A query string with its read `r` taken out. */
function withoutRead(queryString: string): string {
  const sp = new URLSearchParams(queryString);
  sp.delete("r");
  return sp.toString();
}
