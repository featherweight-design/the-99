"use client";

// What `/decks?view=stats` draws while Stats is read on an arrival from another page (Stats loading R1): the page's own
// shape, not the crown screen, in AnalysisSkeleton's language. Real words where the words never change (the page title,
// its two buttons, the view switch, the filter, every card's band title), breathing shapes for every figure
// (`anim-skeleton` on `BAR`). The seven cards sit where LineupView puts them (one column on a phone, three rows from md:
// the same `contents` / `order-N` grid), each in its DeckBox frame and held at the loaded card's usual height, so the
// overlay's fade lands on a page of the same shape (L2). Nothing in it is pressable; one status line for a screen reader.
//
// No busy edge on the Stats segment here (L5): the edge marks a press on the switch, and this reader pressed a link
// elsewhere. The skeleton is the one picture of the wait.

import type { ReactNode } from "react";
import { BAR } from "../../ui/tile-skeleton";
import { SegmentedSwitch } from "../../ui/segmented-switch";
import { decksStatsCopy } from "../../../lib/copy/decks-stats";
import { refreshCopy } from "../../../lib/copy/refresh";
import { ImportDeckButton } from "../import-deck-button";
import { NewDeckButton } from "../new-deck-button";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "../deck-box";
import { StallWatch } from "../../shell/nav-stall";

const copy = decksStatsCopy;
const SUNK = "rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)]";
const RAISED = "bg-[color:var(--surface-raised)]";
const HAIR = "border-x-0 border-t-0 border-b-[1px] border-solid border-b-[color:var(--border)]";
const NAMES = [104, 88, 112, 80, 96, 92];
const noop = () => {};

type CardId = "recency" | "brackets" | "colors" | "decks" | "shared" | "among" | "collection";

/**
 * Each card's height as the loaded page draws it for a usual lineup (L2; measured on six decks, phone then desktop), band
 * and foot included. Whole class strings, since Tailwind reads them as written. A lineup with more decks grows inside its
 * card once it lands; the skeleton stays at the usual size.
 */
export const STATS_CARD_HEIGHT: Record<CardId, string> = {
  recency: "h-[584px] md:h-[461px]",
  brackets: "h-[342px] md:h-[242px]",
  colors: "h-[313px] md:h-[309px]",
  decks: "h-[547px] md:h-[384px]",
  shared: "h-[793px] md:h-[636px]",
  among: "h-[636px] md:h-[595px]",
  collection: "h-[1009px] md:h-[850px]",
};

function Bar({ w, h = 10, raised = false, className = "" }: { w: number | string; h?: number; raised?: boolean; className?: string }) {
  return <span className={`${BAR} block flex-none ${raised ? RAISED : ""} ${className}`} style={{ width: typeof w === "number" ? `${w}px` : w, height: h }} />;
}
const Swatch = ({ n = 1 }: { n?: number }) => (
  <span className="flex flex-none gap-[2px]">{Array.from({ length: n }, (_, i) => <span key={i} className={`h-[8px] w-[8px] rounded-[2px] ${RAISED}`} />)}</span>
);
const Mark = () => <span className={`h-[14px] w-[14px] flex-none rotate-45 rounded-[3px] ${RAISED}`} />;
const Pills = ({ w = [104, 104] }: { w?: number[] }) => (
  <span className={`${SUNK} inline-flex w-fit gap-[4px] p-[3px]`}>{w.map((x, i) => <span key={i} className={`h-[30px] rounded-[7px] ${i === 0 ? "bg-[color:var(--elevated)]" : ""}`} style={{ width: x }} />)}</span>
);
const Label = () => <Bar w={96} h={8} raised />;
const Ends = ({ a = 72, b = 64 }: { a?: number; b?: number }) => <span className="flex flex-none flex-col items-end gap-[6px]"><Bar w={a} h={10} /><Bar w={b} h={8} raised /></span>;

function RecencyBody() {
  const group = (rows: number, at: number) => (
    <span className="flex flex-col">
      <span className="flex h-[30px] items-center gap-[8px]"><span className={`h-[8px] w-[8px] rotate-45 ${RAISED}`} /><Bar w={130} h={12} /></span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={`flex h-[52px] items-center gap-[10px] ${HAIR}`}>
          <Bar w={NAMES[(at + i) % 6]!} h={11} /><Swatch n={1 + ((at + i) % 2)} />
          <span className="flex-1" />
          <span className="hidden gap-[4px] md:flex">{Array.from({ length: 1 + ((at + i) % 3) }, (_, j) => <span key={j} className={`h-[18px] w-[18px] rounded-[4px] ${RAISED}`} />)}</span>
          <Ends />
        </span>
      ))}
    </span>
  );
  return (
    <>
      <span className="flex flex-col gap-[10px] md:flex-row md:items-end md:gap-[16px]"><Bar w={150} h={24} /><Bar w={220} h={9} raised /></span>
      <span className={`${SUNK} flex h-[76px] flex-col justify-center gap-[12px] px-[14px]`}><Bar w={110} h={11} /><span className="flex gap-[18px]"><Bar w={96} h={10} raised /><Bar w={108} h={10} raised /></span></span>
      {group(2, 0)}{group(1, 2)}{group(1, 3)}
    </>
  );
}

function BracketsBody() {
  return (
    <span className="flex flex-col gap-[14px]">
      {[2, 2, 2].map((n, i) => (
        <span key={i} className="flex items-center gap-[14px]">
          {i === 2 ? <Bar w={56} h={8} raised /> : <Mark />}
          <span className="flex min-w-0 flex-1 flex-col gap-[8px] md:flex-row">{Array.from({ length: n }, (_, j) => <span key={j} className={`${SUNK} block h-[30px] w-[150px]`} />)}</span>
          <Bar w={10} h={10} raised />
        </span>
      ))}
    </span>
  );
}

function ColorsBody() {
  return (
    <>
      <span className="flex flex-col gap-[14px]">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="flex h-[22px] items-center gap-[12px]">
            <span className={`h-[22px] w-[22px] flex-none rounded-full ${RAISED}`} />
            <span className="h-[12px] flex-1 rounded-[3px] bg-[color:var(--elevated)]" />
            <Bar w={38} h={9} raised />
          </span>
        ))}
      </span>
      <Bar w={110} h={8} raised />
    </>
  );
}

function DecksBody() {
  return (
    <>
      {/* Phone: the Sort pill, then a name row with its mark and a bar under it. */}
      <span className="flex flex-col md:hidden">
        <span className={`${SUNK} block h-[36px] w-[120px]`} />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`flex flex-col gap-[10px] py-[12px] ${HAIR}`}>
            <span className="flex items-center gap-[8px]"><Bar w={NAMES[i]!} h={11} /><Swatch n={1 + (i % 2)} /><span className="flex-1" /><Mark /></span>
            <span className="flex items-center gap-[10px]"><span className="h-[8px] rounded-[2px] bg-[color:var(--elevated)]" style={{ width: `${[86, 70, 42, 34, 28, 18][i]}%` }} /><span className="flex-1" /><Bar w={40} h={10} /></span>
          </span>
        ))}
      </span>
      {/* From md: the column heads, then one row per deck across the same columns. */}
      <span className="hidden flex-col md:flex">
        <span className={`flex h-[28px] items-center gap-[14px] ${HAIR}`}><Bar w={34} h={7} raised /><span className="flex-1" />{[48, 36, 40, 34, 120, 120, 120].map((w, j) => <Bar key={j} w={w} h={7} raised />)}</span>
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`flex h-[38px] items-center gap-[14px] ${HAIR}`}>
            <Bar w={NAMES[i]!} h={11} /><Swatch n={1 + (i % 2)} /><span className="flex-1" />
            <Mark /><Bar w={40} h={10} /><Bar w={32} h={10} /><Bar w={22} h={10} />
            {[0, 1, 2].map((j) => <span key={j} className="h-[8px] w-[120px] rounded-[2px] bg-[color:var(--elevated)]" />)}
          </span>
        ))}
      </span>
    </>
  );
}

function SharedBody() {
  return (
    <>
      <Pills w={[118, 150]} />
      <span className="flex flex-col">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={`flex h-[62px] items-center gap-[14px] md:h-[46px] ${HAIR}`}>
            <span className="flex flex-col gap-[8px] md:w-[160px] md:flex-row md:items-center"><Bar w={[86, 110, 120, 70, 116][i]!} h={11} /></span>
            <span className="flex gap-[3px]">{Array.from({ length: Math.max(2, 5 - i) }, (_, j) => <span key={j} className={`h-[12px] w-[12px] rounded-[2px] ${RAISED}`} />)}</span>
            <span className="flex-1" />
            <Ends a={56} b={60} />
          </span>
        ))}
      </span>
      <span className={`${SUNK} block h-[40px]`} />
      <Bar w={220} h={8} raised />
    </>
  );
}

function Strip() {
  return (
    <span className="flex h-[44px] items-center gap-[14px]">
      <Bar w={64} h={10} />
      <span className="h-[2px] flex-1 rounded-full bg-[color:var(--elevated)]" />
      <Ends a={52} b={60} />
    </span>
  );
}

function AmongBody() {
  return (
    <>
      <span className={`${SUNK} block h-[38px] w-[170px]`} />
      <span className="flex flex-col gap-[4px]">
        <Label />{Array.from({ length: 3 }, (_, i) => <Strip key={i} />)}
        <span className="mt-[8px]"><Label /></span>{Array.from({ length: 2 }, (_, i) => <Strip key={i} />)}
        <span className="mt-[8px]"><Label /></span><Strip />
      </span>
      <span className={`${SUNK} block h-[60px] md:h-[42px]`} />
    </>
  );
}

function CollectionBody() {
  const half = (
    <span className="flex flex-1 flex-col gap-[10px]">
      <span className="flex gap-[22px]"><Bar w={56} h={8} raised /><Bar w={72} h={8} raised /></span>
      <span className="flex gap-[22px]"><Bar w={56} h={20} /><Bar w={64} h={20} raised /></span>
      <span className={`h-[64px] rounded-[4px] ${RAISED}`} />
      <Bar w={92} h={8} raised />
    </span>
  );
  return (
    <>
      <span className="flex flex-col gap-[24px] md:flex-row md:gap-[26px]">{half}{half}</span>
      <Bar w={240} h={10} />
      <span className="mt-[6px]"><Bar w={240} h={11} /></span>
      <span className={`${SUNK} block h-[38px] w-[130px]`} />
      <Pills w={[106, 98]} />
      <span className="flex flex-col gap-[20px]">
        {Array.from({ length: 3 }, (_, i) => (
          <span key={i} className="flex items-start gap-[14px]">
            <span className="flex flex-1 flex-col gap-[8px]"><Bar w={[92, 104, 80][i]!} h={11} /><span className="flex items-center gap-[8px]"><Bar w={18} h={8} raised /><Bar w={96} h={10} /><Swatch /></span></span>
            <Bar w={150} h={9} raised className="hidden md:block" />
          </span>
        ))}
      </span>
      <Bar w={260} h={8} raised />
    </>
  );
}

const TITLE: Record<CardId, string> = {
  recency: copy.recency.title,
  brackets: copy.spread.title,
  colors: copy.spread.colorsTitle,
  decks: copy.table.title,
  shared: copy.shared.title,
  among: copy.among.title,
  collection: copy.collection.title,
};
const BODY: Record<CardId, () => ReactNode> = {
  recency: RecencyBody, brackets: BracketsBody, colors: ColorsBody, decks: DecksBody, shared: SharedBody, among: AmongBody, collection: CollectionBody,
};
/** The cards with a foot band in LineupView: See every game, and Deck by deck's sort hint and price line. */
const FOOT: Partial<Record<CardId, number>> = { recency: 72, decks: 240 };

/** `Shell`'s frame drawn still: the DeckBox, its band with the real title and a bar for the count, the body's shape. */
function CardSkeleton({ id }: { id: CardId }) {
  const Body = BODY[id];
  const foot = FOOT[id];
  return (
    <DeckBox data-stats-skeleton={id} className={`mt-0! flex flex-col overflow-hidden ${STATS_CARD_HEIGHT[id]}`}>
      <DeckBoxBand as="span" title={TITLE[id]} count={<span className="anim-skeleton inline-block align-middle"><Bar w={64} h={8} raised className="inline-block" /></span>} />
      <div className="anim-skeleton flex min-h-0 flex-1 flex-col gap-[16px] px-[14px] py-[16px] md:px-[16px]">
        <Body />
      </div>
      {foot ? <DeckBoxFoot><span className="anim-skeleton flex h-[17px] items-center justify-end md:h-[28px]"><Bar w={foot} h={9} raised /></span></DeckBoxFoot> : null}
    </DeckBox>
  );
}

/** The cart and precons cells (`CartEntry`, `PreconsEntry` paired): their box, a title bar and a meta bar. */
function HeadCell() {
  return (
    <span className="anim-skeleton flex h-[55px] min-w-0 flex-col justify-center gap-[9px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] px-[12px] sm:h-[61px] sm:px-[16px]">
      <Bar w="56%" h={12} /><Bar w="40%" h={9} raised />
    </span>
  );
}

export function StatsLoading({ watch = true }: {
  /** In the page (the shell's fallback) it carries `StallWatch`; the pending overlay passes false, as for `LoadingScreen`. */
  watch?: boolean;
}) {
  const filter = (phone: boolean) => (
    <SegmentedSwitch kind="radio" size="compact" ariaLabel={copy.filter.aria} value="all" onChange={noop} fill={phone}
      segments={[{ value: "all", label: copy.filter.all }, { value: "finished", label: copy.filter.finished }]} />
  );
  const scope = <span className="anim-skeleton flex h-[16.5px] items-center"><Bar w={150} h={9} /></span>;
  const card = (id: CardId) => <CardSkeleton id={id} />;
  return (
    <div data-testid="stats-loading" data-loading-screen={watch ? "" : undefined} className="flex min-w-0 flex-auto flex-col bg-[color:var(--bg)] font-sans text-[color:var(--fg)]">
      <span role="status" className="sr-only">{copy.loading}</span>
      {watch ? <StallWatch /> : null}
      <div inert aria-hidden="true" className="flex min-w-0 flex-auto flex-col">
        <header className="flex items-center gap-[10px] px-[16px] pt-[16px] pb-0 sm:gap-[12px] sm:border-x-0 sm:border-t-0 sm:border-b sm:border-solid sm:border-b-[color:var(--border)] sm:px-[22px] sm:pb-[16px]">
          <h1 className="m-0 font-display text-[22px] font-bold text-[color:var(--fg)] sm:text-[20px]">{refreshCopy.decks.title}</h1>
          <div className="flex-auto" />
          <div className="hidden sm:flex sm:items-center sm:gap-[10px]"><ImportDeckButton /><NewDeckButton /></div>
        </header>
        <div className="grid grid-cols-2 gap-[8px] px-[16px] pt-[12px] pb-0 sm:hidden"><NewDeckButton /><ImportDeckButton /></div>
        <div className="grid grid-cols-2 gap-[8px] px-[16px] pt-[12px] pb-[4px] sm:gap-[12px] sm:px-[22px] sm:pt-[16px] sm:pb-[16px]"><HeadCell /><HeadCell /></div>

        {/* The view row as /decks draws it: the page always passes Games, so the switch has its three segments. Stats is chosen, still,
            with no busy edge (L5). */}
        <div className="flex items-center gap-[8px] px-[16px] pt-[8px] pb-[10px] md:flex-wrap md:gap-[6px] md:border-t md:border-t-[color:var(--border)] md:px-[22px] md:py-[10px]">
          <SegmentedSwitch kind="tabs" size="compact" ariaLabel={copy.view.aria} value="stats" onChange={noop}
            segments={[{ value: "tiles", label: copy.view.tiles }, { value: "games", label: copy.view.games }, { value: "stats", label: copy.view.stats }]} />
          <span aria-hidden="true" className="mx-[6px] hidden h-[22px] w-[1px] flex-none bg-[var(--border-strong)] md:block" />
          <span className="hidden md:contents">{filter(false)}{scope}</span>
        </div>
        <div className="flex flex-col gap-[8px] px-[16px] pb-[12px] md:hidden">{filter(true)}{scope}</div>

        {/* LineupView's grid, card for card: one column in `order` on a phone, three rows from md. */}
        <div className="flex flex-col gap-[14px] px-[16px] pt-[4px] pb-[24px] md:border-t md:border-t-[color:var(--border)] md:px-[22px] md:pt-[16px]">
          <div className="contents md:grid md:grid-cols-2 md:items-start md:gap-[14px]">
            <div className="order-1 min-w-0 md:order-none">{card("recency")}</div>
            <div className="contents md:flex md:min-w-0 md:flex-col md:gap-[14px]">
              <div className="order-3 min-w-0 md:order-none">{card("brackets")}</div>
              <div className="order-4 min-w-0 md:order-none">{card("colors")}</div>
            </div>
          </div>
          <div className="order-2 min-w-0 md:order-none">{card("decks")}</div>
          <div className="contents md:grid md:grid-cols-2 md:items-start md:gap-[14px]">
            <div className="contents md:flex md:min-w-0 md:flex-col md:gap-[14px]">
              <div className="order-5 min-w-0 md:order-none">{card("shared")}</div>
              <div className="order-6 min-w-0 md:order-none">{card("among")}</div>
            </div>
            <div className="order-7 min-w-0 md:order-none">{card("collection")}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
