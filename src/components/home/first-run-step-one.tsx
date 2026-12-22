"use client";
// First run's step-1 card, the one live step. It is its own client component because the card
// changes while its review is open (first-run redesign D11, 5a; design table
// first-run-calm-replace.md §3a): on the phone the fan and the body step aside, the card goes
// left-aligned, and a mono `Reviewing · file · rows` line under the title says what is under
// review, since the review itself draws no header when embedded. From `md` the card keeps its
// rest state: 5a is drawn at 390 only, and Hugh ruled (2026-09-28) that the fan stays
// top-aligned beside a growing review.
//
// The fan is handed in from the server file rather than drawn here, so this module carries the
// state and nothing else.

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { settleCollectionWrite } from "../../app/collection/edit-actions";
import { AddCardsSheet } from "../collection/add-cards-sheet";
import { ReplaceFlow } from "../collection/replace-flow";
import { refreshCopy } from "../../lib/copy/refresh";
import { WaysGroup } from "../collection/ways-group";
import { useTarget } from "../discovery/targets-provider";
import { startInView } from "../ui/scroll-reset";
import { useIsDesktop } from "../ui/use-is-desktop";

/**
 * The no-collection entry's ways group sits under the upload (S1): `Add cards by hand` lives in the group rather than
 * the button row, so the buttons say "your file" and the group says "no file". Precons I own is always offered (S15).
 */
export function FirstRunStepOne({ fan }: { fan: React.ReactNode }) {
  const c = refreshCopy.firstRun;
  // Which way into the sheet: by hand (search) or Scan your cards (the scanner already up, landing PR 7b).
  const [adding, setAdding] = useState<"hand" | "scan" | null>(null);
  const saved = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const [reviewing, setReviewing] = useState<{ file: string; rows: number | null } | null>(null);
  // The tour's step 1 lights this card from md, and below md a box over its controls from Upload a CSV to the ways
  // group's first row, Precons I own (`PhoneLitBox`), with the fan above the fold (discovery r4, call 1).
  const tourTarget = useTarget("tour:step-one");
  const desktop = useIsDesktop();
  // A review opens (and closes) in the card, so the card's own top comes back into view when the reader was past it.
  const card = useRef<HTMLDivElement | null>(null);
  const cardRef = useCallback((el: HTMLDivElement | null) => {
    card.current = el;
    if (desktop) tourTarget(el);
  }, [desktop, tourTarget]);
  const inReview = reviewing !== null;
  const wasInReview = useRef(inReview);
  useLayoutEffect(() => {
    if (wasInReview.current === inReview) return;
    wasInReview.current = inReview;
    startInView(card.current);
  }, [inReview]);
  const openAdd = (how: "hand" | "scan") => (el: HTMLElement) => {
    trigger.current = el;
    saved.current = false;
    setAdding(how);
  };

  return (
    <>
    <div
      // While reviewing, the phone's card drops its padding and clips to its corners, so the
      // review's confirm bar runs flush to the card's sides and foot (5a, §3.3 and §3.8); the
      // title block and the review content carry the 14px inset themselves.
      // Every reviewing override stops at `md`, where the review draws its own filename line and
      // its desktop bar; below that the card carries the file itself (640px included).
      className={`flex flex-none flex-col gap-[12px] rounded-[14px] border border-[color:var(--accent)] bg-[color:var(--surface-inset)] sm:flex-row sm:items-start sm:gap-[18px] sm:text-left ${
        reviewing ? "items-start overflow-hidden p-0 text-left md:overflow-visible md:p-[18px]" : "items-center p-[18px_16px] text-center sm:p-[18px]"
      }`}
      data-reviewing={reviewing ? "" : undefined}
      // The nav's "Go to step 1" lands here when the review has replaced the upload entry.
      data-step1-card=""
      ref={cardRef}
      tabIndex={-1}
    >
      {/* `sm:items-start` on the card above keeps this pinned while the text
          column grows by a paste panel or a whole review screen. The
          handoff's `align-items: center` was drawn for the rest state only;
          Hugh ruled on 2026-09-28 that the fan stays top-aligned throughout. */}
      <div className={reviewing ? "hidden md:contents" : "contents"}>{fan}</div>
      <div
        data-step1-controls=""
        className={`relative flex w-full min-w-0 flex-col gap-[12px] sm:w-auto sm:flex-auto sm:items-stretch sm:gap-[7px] ${
          reviewing ? "items-stretch" : "items-center"
        }`}
      >
        <div className={`flex flex-col ${reviewing ? "px-[14px] pt-[14px] md:p-0" : ""}`}>
          {/* 17px on the phone while reviewing (5a, §3.5); 19px everywhere else. */}
          <span className={`font-display font-semibold text-[color:var(--fg)] ${reviewing ? "text-[17px] md:text-[19px]" : "text-[19px]"}`}>
            {c.step1Title}
          </span>
          {reviewing && (
            <span className="mt-[4px] font-mono text-[10px] tracking-[0.04em] uppercase [overflow-wrap:anywhere] text-[color:var(--fg-faint)] md:hidden">
              {c.step1Reviewing(reviewing.file, reviewing.rows)}
            </span>
          )}
        </div>
        {/* One paragraph, two strings: the phone gets the copy file's own
            short variant rather than a second copy of the subtree. While a
            review is open the phone's gives way to the REVIEWING line. */}
        <p className={`m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-muted)] sm:text-[13px] ${reviewing ? "hidden md:block" : ""}`}>
          {/* The short body leaves Add cards by hand to the ways group, which names it. */}
          <span className="sm:hidden">{c.step1BodyShort}</span>
          <span className="hidden sm:inline">{c.step1Body}</span>
        </p>
        {/* ReplaceFlow rather than UploadEntry: preview and confirm are its
            steps to own, and first run reaches them by the same route the
            replace page does.

            The wrapper undoes this card's centring for everything the flow
            draws after its buttons. The card is `items-center` and, on the
            phone, `text-center`, both drawn for the rest state; left to leak,
            they shrank the paste panel to its content (a narrow textarea) and
            centred the review screen's `Unmatched` / `Parse errors` headings
            over lists that are not. Prod walk 2026-09-28, items 9 and 10. */}
        {desktop ? null : <PhoneLitBox target={tourTarget} />}
        <div className="w-full self-stretch text-left">
          <ReplaceFlow
            currentCardCount={0}
            entry="buttons"
            embedded
            history
            onReviewing={setReviewing}
            ways={(pending) => <WaysGroup surface="step1" precons onAddCards={openAdd("hand")} onScan={openAdd("scan")} disabled={pending} />}
          />
        </div>
      </div>
    </div>
      {adding ? (
        <AddCardsSheet
          mode="add"
          returnFocusRef={trigger}
          totalCards={0}
          // Scan has its own row on the first run, so the hand sheet's search carries no Scan press; the Scan row's sheet
          // keeps one, for the way back from the scanner.
          scan={adding === "scan"}
          initialScan={adding === "scan"}
          // The first save turns Home from first run into the dashboard, which would unmount the
          // sheet and its saved state; the refresh waits for the close.
          onSaved={() => {
            saved.current = true;
          }}
          onClose={() => {
            setAdding(null);
            if (saved.current) void settleCollectionWrite();
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Step 1's lit box below md (discovery r4, call 1, `step-geometry.md`): the controls column's x and width, from Upload a
 * CSV's top to the foot of the ways group's first row, Precons I own. So the two ways the tour card names and what sits
 * between them are lit, and the rows after Precons I own stay under the scrim. An empty box laid over the column, kept on
 * those two controls as the column reflows; with either missing (a review open in their place) it covers the column.
 */
function PhoneLitBox({ target }: { target: (el: HTMLElement | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const column = box?.parentElement;
    if (!box || !column) return;
    target(box);
    const place = () => {
      const col = column.getBoundingClientRect();
      const top = column.querySelector("[data-step1-upload]")?.getBoundingClientRect().top;
      const foot = column.querySelector("[data-ways-rows] > *")?.getBoundingClientRect().bottom;
      const lit = top !== undefined && foot !== undefined && foot > top;
      box.style.top = `${lit ? top - col.top : 0}px`;
      box.style.height = `${lit ? foot - top : col.height}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(column);
    return () => {
      ro.disconnect();
      target(null);
    };
  }, [target]);
  return (
    <div
      ref={ref}
      aria-hidden
      data-step1-lit=""
      className="pointer-events-none absolute inset-x-0"
    />
  );
}
