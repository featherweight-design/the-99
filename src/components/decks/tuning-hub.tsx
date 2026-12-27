"use client";

// The Tuning hub (tuning hub handoff R1, canvas A; design table `TuningHub`, `ToolTile`, `Tool
// switch`). The Tuning tab's panel (tool discovery B2): a tile per tool, in a fixed order, each saying
// what it does and what it costs, and a tool opening in place of the tiles with no route change.
// `openTool` lives HERE, so it resets whenever the Tuning tabpanel unmounts, which it does on
// every tab switch (`builder-shell.tsx`), on leaving the page and on a reload (A6). Runs are read
// from the ledger on mount, so a run still in flight reappears on its tile.

import { captureClientError } from "../../lib/sentry/capture-client";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { readTuningHub } from "../../app/decks/tuning-hub-actions";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { tuningHubCopy as copy } from "../../lib/copy/tuning-hub";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { noteAppScroll, reveal } from "../../lib/ui/reveal";
import { deckBarFoot, HUB_GAP_PX, jumpUnderDeckBar, marginUnderDeckBar } from "./reveal-tab";
import { isPriorResult, visitBaseline } from "../../lib/decks/visit";
import { runHold } from "../../lib/tuning/v2/hold";
import { HoldWays, HubHoldProvider } from "./suggested-hold";
import type { Allowance } from "../../lib/model/allowance-rule";
import type { HubTileRun, HubTiles } from "../../lib/tuning/hub-tiles";
import { historyPress, type HistoryRow, type HistoryTool } from "../../lib/tuning/history";
import { BandTitle } from "./deck-box";
import { OpenHistoryProvider, OpenLandingProvider, OpenRunProvider, ReviewRunProvider, type OpenRun, type ReviewRun } from "./review-run";
import { historyDate, summaryText, TuningHistory, v2RunningWords } from "./tuning-history";
import { TuningToolMark, type TuningTool } from "./tuning-tool-mark";
import { ToolPickerSheet, ToolPickerTrigger, type PickerView } from "./tuning-tool-picker";
import { useTarget } from "../discovery/targets-provider";
import type { TargetId } from "../../lib/discovery/targets";
import { ArrowLabel } from "../ui/chevron";

/** While a run is in flight the landing re-reads at the tools' own cadence. */
const WATCH_MS = 3000;
/** How long an opening waits for the hub to be shown and the tool's heading to draw before giving up. */
const SHOWN_WAIT_MS = 10_000;

export type HubToolSpec =
  /** Consider (tool discovery B2): the shipped Consider list, opened in place. `toolbar` rides the desktop tab row's right
   *  end while it is open (READINESS G5); the phone keeps the panel's own. `counts` is the list's owned and to-buy split. */
  | { tool: "consider"; panel: ReactNode; toolbar: ReactNode | null; counts: { owned: number; toBuy: number } | null }
  /** Refine strategy (`STRATEGY_IDEAS_ENABLED`): the commander's strategies measured against this deck. Free to read, never inert. */
  | { tool: "refine"; panel: ReactNode }
  | {
    tool: "suggested"; panel: ReactNode | null;
    /** No panel yet because the stored reading's peek has not answered: the tile waits, dimmed, on its own purpose rather
     *  than saying the deck needs an analysis it may already have. */
    pending?: boolean;
    /** Suggested changes v2 on (plan 2026-10-27, UI PR 5a): the deck's count on the tool's 99 scale, how far it is from its
     *  body size (over positive, under negative), and the way to Top off on Your deck. Off, the tile is as shipped. */
    v2?: { at: number; over: number; onTopOff?: () => void } | null;
    /** 8.6 R2: the way to the Analysis tab, drawn under the tile's needs-a-reading line. */
    onAnalysis?: () => void;
  }
  /** Free and read on every open: no run in flight, never inert. */
  | { tool: "mana"; panel: ReactNode }
  | { tool: "cuts"; panel: ReactNode; over: number; total: number }
  /** History is part of the hub: drawn last whenever the hub draws, and its panel is the hub's own. */
  | { tool: "history" };

/** A shortcut's ask: open `tool`, or with `tool: null` return to the tiles (N1 lands on Suggested changes' tile, so a
 *  tool left open must close first). `nonce` makes a second press of the same shortcut count. */
export type HubRequest = {
  tool: TuningTool | null; nonce: number;
  /** An element inside the tool to land on in place of its heading (the role strip's `consider →`: that role's shelf). The
   *  hub waits for it as it waits for a heading, since a tool draws its own content only once its first read lands. */
  focusId?: string;
};

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Each tool's own, stable heading: the one focus moves to on opening. A tool draws a temporary
 *  heading while its first read is pending, which is replaced when it lands, so the first heading
 *  found is not the one to take. */
const HEADING_IDS: Partial<Record<TuningTool, string>> = {
  consider: "consider-heading", refine: "refine-heading", suggested: "tuning-heading", mana: "mana-heading", cuts: "cuts-heading", history: "history-heading",
};

const NAMES: Record<TuningTool, string> = {
  consider: copy.tools.consider.name,
  refine: strategyIdeasCopy.refine.name,
  suggested: copy.tools.suggested.name,
  mana: copy.tools.mana.name,
  cuts: copy.tools.cuts.name,
  history: copy.tools.history.name,
};

type TileView = {
  tool: TuningTool;
  purpose: string;
  cost: string;
  /** Desktop status; the phone drops the outcome (canvas A1b). */
  status: string;
  statusPhone: string;
  running: boolean;
  /** The figure that explains an offer (`this deck is 6 over`), in muted ink, never `--warning`. */
  offer: boolean;
  inert: boolean;
  /** An inert tile's one control (Suggested changes v2 off 99, Not-At-99 A and B): the tool that fixes it. */
  link?: { label: string; go: "topOff" | "cuts" | "analysis" } | null;
  /** Suggested changes, inert because no credits can start a run: what the reader holds, for the ways on. */
  held?: Allowance;
};

function runStatus(run: HubTileRun | null, words: string, outcome: (run: Extract<HubTileRun, { kind: "ok" }>) => string, now: number) {
  if (!run) return { status: "", statusPhone: "", running: false };
  if (run.kind === "running") {
    const s = copy.running(words, clock(now - Date.parse(run.startedAt)));
    return { status: s, statusPhone: s, running: true };
  }
  const date = shortDate(run.at);
  const said = run.kind === "ok" ? outcome(run) : run.kind === "failed" ? copy.outcome.failed : copy.outcome.stopped;
  return { status: copy.lastRun(date, said), statusPhone: copy.lastRun(date), running: false };
}

function tileOf(spec: HubToolSpec, tiles: HubTiles | null, now: number, hasCuts = false, resultWaiting = false): TileView {
  if (spec.tool === "consider") {
    // The list's own split (README Q2). No counts yet (still reading, or the read failed) draws no status (Y2); a list with
    // nothing in it says so, and a single zero side still draws.
    const c = spec.counts;
    const status = !c ? "" : c.owned + c.toBuy === 0 ? copy.tools.consider.none : copy.tools.consider.status(c.owned, c.toBuy);
    return { tool: "consider", purpose: copy.tools.consider.purpose, cost: copy.tools.consider.cost, status, statusPhone: status, running: false, offer: false, inert: false };
  }
  if (spec.tool === "refine") {
    const { purpose, cost } = strategyIdeasCopy.refine;
    return { tool: "refine", purpose, cost, status: "", statusPhone: "", running: false, offer: false, inert: false };
  }
  if (spec.tool === "history") {
    const h = tiles?.history;
    const status = h ? copy.tools.history.runs(h.runs, h.running) : "";
    return { tool: "history", purpose: copy.tools.history.purpose, cost: "", status, statusPhone: status, running: false, offer: false, inert: false };
  }
  if (spec.tool === "suggested") {
    const t = copy.tools.suggested;
    const v2 = spec.v2 ?? null;
    // v2 runs 99 to 99 (README item 1): under or over, the tile goes inert the shipped way and its line links the tool
    // that fixes it. Under: Top off, on Your deck. Over: Proposed cuts, opened in place, when this hub draws it.
    if (v2 && v2.over !== 0) {
      const tile = suggestedChangesV2Copy.tile;
      const under = v2.over < 0;
      const link = under
        ? (v2.onTopOff ? { label: tile.topOff, go: "topOff" as const } : null)
        : (hasCuts ? { label: tile.proposedCuts, go: "cuts" as const } : null);
      return {
        tool: "suggested", purpose: under ? tile.under(v2.at) : tile.over(v2.over), cost: "", status: "", statusPhone: "",
        running: false, offer: false, inert: true, link,
      };
    }
    if (spec.panel === null && spec.pending) {
      return { tool: "suggested", purpose: v2 ? suggestedChangesV2Copy.tile.purpose : t.purpose, cost: "", status: "", statusPhone: "", running: false, offer: false, inert: true };
    }
    if (spec.panel === null) {
      // 8.6 R2: the line says where the reading comes from, and the tile links straight there (Hugh, 2026-12-02).
      return { tool: "suggested", purpose: t.needsReading, cost: "", status: "", statusPhone: "", running: false, offer: false, inert: true,
        link: spec.onAnalysis ? { label: addPanelCopy.tabs.analysis, go: "analysis" as const } : null };
    }
    const last = tiles?.suggested_changes ?? null;
    // A v2 run says which list it is on (Wait A: `choosing cuts · 0:41`); v10's reads the deck as shipped.
    const words = last?.kind === "running" && last.phase ? v2RunningWords(last.phase) : copy.runningWords.suggested;
    const run = runStatus(last, words,
      (r) => (r.total === 0 ? copy.outcome.nothing : copy.outcome.applied(r.accepted, r.total)), now);
    // A run no credits can start (Hugh, 2026-12-25): inert, so nobody fills in a form they cannot send. Never over a run in
    // flight or one that finished this visit: its lists are paid for, and this tile is the way to them.
    const hold = v2 && tiles?.allowance && !run.running && !resultWaiting ? runHold(tiles.allowance) : null;
    if (hold) {
      return {
        tool: "suggested", purpose: suggestedChangesV2Copy.hold.line[hold], cost: "", status: "", statusPhone: "",
        running: false, offer: false, inert: true, held: tiles!.allowance,
      };
    }
    // In flight, v2's tile is the accent edge, the dot and the clock, with no cost beside them (Wait A, the landing).
    // `v2` is present whenever the deck page draws the hub (`builder-shell.tsx`; SUGGESTED_CHANGES_V2_ENABLED retired
    // 2026-12-21), and a v2 run costs 1 or 2 credits, so its cost line says so.
    const cost = v2 ? (run.running ? "" : t.costV2) : t.cost;
    return { tool: "suggested", purpose: v2 ? suggestedChangesV2Copy.tile.purpose : t.purpose, cost, ...run, offer: false, inert: false };
  }
  if (spec.tool === "mana") {
    // Its last count's date and nothing more: a free count has no outcome to report (R3: no verdict).
    const status = tiles?.mana ? copy.lastRun(shortDate(tiles.mana)) : "";
    return { tool: "mana", purpose: copy.tools.mana.purpose, cost: copy.tools.mana.cost, status, statusPhone: status, running: false, offer: false, inert: false };
  }
  const t = copy.tools.cuts;
  const run = runStatus(tiles?.proposed_cuts ?? null, copy.runningWords.deeper,
    (r) => (r.total === 0 ? copy.outcome.nothing : copy.outcome.cut(r.accepted, r.total)), now);
  // At 100 or under the tile is inert whatever else is true (design table, ToolTile inert): a run
  // still in flight then (the list trimmed elsewhere mid-run) is shown by the panel if it is open,
  // never by making the tile pressable. Over 100, a run in flight is the deck's live fact, and
  // otherwise the figure that explains the offer wins over the last run (A1).
  if (spec.over <= 0) {
    return { tool: "cuts", purpose: t.notOffered, cost: "", status: "", statusPhone: "", running: false, offer: false, inert: true };
  }
  if (run.running) return { tool: "cuts", purpose: t.purpose, cost: t.cost, ...run, offer: false, inert: false };
  const over = t.over(spec.over);
  return { tool: "cuts", purpose: t.purpose, cost: t.cost, status: over, statusPhone: over, running: false, offer: true, inert: false };
}

/** The width from which Consider's toolbar shares the tab row's line; under it the toolbar takes the next one. */
const ROW_AT = {
  lg: {
    shell: "flex-wrap lg:flex-nowrap lg:[border-bottom:1px_solid_var(--border)]",
    tabs: "max-lg:w-full max-lg:[border-bottom:1px_solid_var(--border)]",
    toolbar: "max-lg:w-full max-lg:justify-between max-lg:pb-0 max-lg:pt-[10px]",
  },
  xl: {
    shell: "flex-wrap xl:flex-nowrap xl:[border-bottom:1px_solid_var(--border)]",
    tabs: "max-xl:w-full max-xl:[border-bottom:1px_solid_var(--border)]",
    toolbar: "max-xl:w-full max-xl:justify-between max-xl:pb-0 max-xl:pt-[10px]",
  },
};

/** The landing's "Tools" heading id, fixed so the Tuning intro's `Tools ↓` can scroll to it. */
export const TUNING_TOOLS_HEAD_ID = "tuning-tools-head";

export function TuningHub({
  deckId,
  tools,
  drawn,
  request,
  onRequestAnswered,
  strategy,
  intro,
}: {
  deckId: string;
  tools: HubToolSpec[];
  /** Whether the section draws: over a reading, or for a deck over 100 that has none. Mounted
   *  either way, so its first read still settles the tab's opening loader. */
  drawn: boolean;
  request?: HubRequest | null;
  /** Told when a request has been answered, so its owner can drop it: the hub remounts on every
   *  visit to the tab, and a request still held then would reopen the tool over the landing. */
  onRequestAnswered?: (nonce: number) => void;
  /** The Strategy box drawn above the tiles on the landing; it is handed the press that opens Suggested changes. */
  strategy?: (openSuggested: () => void) => ReactNode;
  /** The how-to-tune intro, drawn first on the landing (Tuning intro R5c). It is handed whether a Suggested changes run
   *  settled ok here (null while the first read is out) and the presses that open Proposed cuts and History. */
  intro?: (hub: { suggestedRan: boolean | null; openCuts: () => void; openHistory: () => void }) => ReactNode;
}) {
  // What is open, and how it was opened: a tile or a shortcut moves focus to the tool's heading,
  // a shortcut also brings the Tuning heading to the top, and a tab keeps focus on the tab row so
  // the arrow keys keep working. `seq` makes every opening its own event.
  const [opening, setOpening] = useState<{ tool: TuningTool; focus: boolean; scroll: boolean; early?: boolean; focusId?: string; back?: boolean; jump?: boolean; seq: number } | null>(null);
  const openTool = opening?.tool ?? null;
  const [tiles, setTiles] = useState<HubTiles | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sectionRef = useRef<HTMLElement>(null);
  const toolRef = useRef<HTMLDivElement>(null);
  // The past run History has open: the hub's, so the phone's switch slot can say `‹ History`.
  const [past, setPast] = useState<HistoryRow | null>(null);
  // Before `useArrival`, whose first measurement would let the browser clamp the page to the tool's empty box.
  useOpenAtTop(sectionRef, opening, past);
  // The tool's arrival plays when its content lands, on a tab press as on a tile press (Hugh,
  // 2026-10-12): a tool draws its loading shape, if any, until its first read answers.
  // A shortcut's opening has already moved the page here, so it shows the tool's own counting state
  // while the read is out rather than holding blank.
  useArrival(toolRef, openTool, opening?.early === true);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  // A tool opened before the hub's first read lands (a shortcut opens one in the first render, and
  // a tile can be pressed while the status lines load) waits for it: the read records the visit's
  // baseline, and a tool reading first would record its own, which can already hold a run that
  // settled since arrival and would then be hidden as a prior one.
  const [baselineRead, setBaselineRead] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const toolsRef = useRef<TuningTool[]>([]);
  useEffect(() => { toolsRef.current = tools.map((t) => t.tool); });
  // Reads overlap (the mount read, the watch and a return to the tiles), so only the newest one
  // asked for is applied: an older answer landing late would put a finished run back to running.
  const latest = useRef(0);
  const read = useCallback(() => {
    const ask = ++latest.current;
    readTuningHub(deckId)
      .then((t) => {
        // The visit's baseline, recorded here first (`visitBaseline` keeps the first it is given):
        // a run in flight now that settles before its tool is opened is then this visit's, not
        // a prior one. Not after the hub has gone: the reader may have left the deck.
        if (t?.seen && mountedRef.current) {
          for (const tool of ["suggested", "cuts"] as const) {
            if (toolsRef.current.includes(tool)) visitBaseline(deckId, tool, t.seen[tool]);
          }
        }
        if (ask === latest.current) setTiles(t);
      })
      // A failed read leaves the tiles without a status line; every tool still opens.
      .catch((e) => { captureClientError("tuning.tiles", e); })
      .finally(() => { setBaselineRead(true); });
  }, [deckId]);

  // On mount, whether or not a shortcut opened a tool in the first render (the tab's opening
  // loader waits on this read). And on leaving a tool, for the tiles or for another tool: at once,
  // and once more a moment later, because a run or an Apply pressed in the tool just left can still
  // be in its preflight, so the first read may not see its pending row yet; the second does, and a
  // run it finds starts the watch below. Opening a tool from the tiles reads nothing.
  const readOnce = useRef(false);
  const lastTool = useRef<TuningTool | null>(null);
  useEffect(() => {
    const left = lastTool.current;
    lastTool.current = openTool;
    const first = !readOnce.current;
    readOnce.current = true;
    if (!first && left === null) return;
    read();
    if (first) return;
    const again = setTimeout(read, WATCH_MS);
    return () => clearTimeout(again);
  }, [openTool, read]);

  const running = !!tiles && [tiles.suggested_changes, tiles.proposed_cuts].some((t) => t?.kind === "running");
  useEffect(() => {
    if (!running) return;
    const watch = setInterval(read, WATCH_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(watch); clearInterval(tick); };
  }, [running, read]);

  // Back on the landing, focus returns to the tile of the tool just left: the control that took
  // the reader there (All tools, or the phone's back) is gone with the tool.
  const [leftTool, setLeftTool] = useState<TuningTool | null>(null);
  // A run History reopened in its own tool (re-review, Hugh 2026-10-12): the tool reads it through
  // `ReviewRunProvider`, and the hub draws the note above it. Any other opening drops it.
  // `left`: the reader ran the tool again from the reopened run, so it reads as ordinary now.
  // `v2`: a Suggested changes v2 run (History B and C), which draws its own way back and meta line, so no note goes over it.
  const [review, setReview] = useState<{ run: ReviewRun; row: HistoryRow; left: boolean; v2?: boolean } | null>(null);
  const leaveReview = useCallback(() => setReview((r) => (r ? { ...r, left: true } : r)), []);
  // The History row to focus on the way back from a reviewed run.
  const [returnRow, setReturnRow] = useState<string | null>(null);
  // A tab press back to All tools brings the hub up too, as every other switch does.
  const returnScroll = useRef<false | "glide" | "jump">(false);
  // `jump`: the phone's picker, whose sheet puts the page back where it stood for a few frames after it closes and would
  // hold a glide still. A jump in the press's own commit is the place it puts back.
  const open = useCallback((tool: TuningTool | null, how: { focus: boolean; scroll?: boolean; jump?: boolean } = { focus: true }) => {
    setPast(null);
    setReview(null);
    setReturnRow(null);
    if (tool === null) {
      setLeftTool(openTool);
      returnScroll.current = how.scroll ? (how.jump ? "jump" : "glide") : false;
    }
    setOpening((prev) => (tool === null ? null : { tool, focus: how.focus, scroll: how.scroll ?? false, jump: how.jump, seq: (prev?.seq ?? 0) + 1 }));
  }, [openTool]);
  useEffect(() => {
    if (openTool !== null || leftTool === null) return;
    // The tile the reader left, or, when that tool went inert while it was open (the last cut
    // brought the deck to 100), the Tuning heading: focus never falls to the document.
    const tile = sectionRef.current?.querySelector<HTMLElement>(`button[data-tool-tile="${leftTool}"]`);
    const heading = sectionRef.current?.querySelector<HTMLElement>("#tuning-hub-heading");
    const scroll = returnScroll.current;
    returnScroll.current = false;
    if (scroll === "jump") jumpUnderDeckBar(sectionRef.current);
    else if (scroll) revealUnderBar(sectionRef.current);
    if (tile) tile.focus({ preventScroll: scroll !== false });
    else heading?.focus({ preventScroll: scroll !== false });
  }, [openTool, leftTool]);

  // A shortcut on Your deck, answered once per nonce and during render rather than in an effect,
  // so the tool is open in the same paint the tab arrives with.
  const [drawnThisVisit, setDrawnThisVisit] = useState(drawn);
  if (drawn && !drawnThisVisit) setDrawnThisVisit(true);

  const [answered, setAnswered] = useState<number | null>(null);
  if (request && request.nonce !== answered) {
    setAnswered(request.nonce);
    const asked = request.tool;
    if (asked === null) {
      // Back to the tiles, with nothing focused or scrolled: the landing that asked brings its own target into view.
      setPast(null);
      setReview(null);
      setReturnRow(null);
      // No tile to hand focus back to: the tile the reader last left belongs to an earlier open, not this one.
      setLeftTool(null);
      setOpening(null);
    } else if (tools.some((t) => t.tool === asked)) {
      setReview(null);
      setOpening((prev) => ({ tool: asked, focus: true, scroll: true, early: true, focusId: request.focusId, seq: (prev?.seq ?? 0) + 1 }));
    }
  }

  const answeredRef = useRef(onRequestAnswered);
  useEffect(() => { answeredRef.current = onRequestAnswered; });
  useEffect(() => {
    if (answered !== null) answeredRef.current?.(answered);
  }, [answered]);

  useEffect(() => {
    if (!opening) return;
    // A shortcut lands on the tab while its opening loader still hides the body under a `hidden`
    // ancestor (`analysis-panel`), and a hidden box can be neither scrolled to nor focused; and both
    // tools draw at most a loading shape until their own first read lands, so their heading arrives later still.
    // So a focus waits for the section to be shown AND the tool's heading to exist (a tool whose heading
    // draws before its first rows, History, marks that wait `data-tool-waiting`); past the wait it happens
    // anyway rather than never. The page itself moves as soon as the section is shown: `useOpenAtTop`
    // holds a screen's height for it, so the first scroll reaches the top with the tool still empty. Once
    // the tool has drawn, or its own loading shape (as tall as what it becomes, so the page settles then and not again when
    // the content lands), the hold is let go, so a short tool leaves no blank space under it; a shortcut's
    // stays while its tool is open, which is what keeps the hub put, and the Other tools row fills it.
    const shown = () => !!sectionRef.current && !sectionRef.current.closest("[hidden]");
    let moved = false;
    let held = !opening.early;
    const letGo = () => {
      if (!held || !sectionRef.current) return;
      held = false;
      noteAppScroll();
      sectionRef.current.style.minHeight = "";
    };
    const step = (late = false) => {
      if (!shown()) return false;
      // The press moves the page at once, to the hub the tool is opening in, and the tool fills in under it
      // (Hugh, 2026-12-23: the tool appeared part way down the page and then slid up).
      if (opening.scroll && !moved) {
        moved = true;
        // Lifted out of the effect so a shortcut's hub can fill the held space (Cuts short, Small items 7).
        if (opening.early) setHolding(true);
        revealUnderBar(sectionRef.current);
      }
      if (toolRef.current?.querySelector(WAITING)) letGo();
      // The tool's own heading keeps its landmark (README, other decisions 2); focus moves to it.
      const id = opening.focusId ?? HEADING_IDS[opening.tool];
      const heading = id ? toolRef.current?.querySelector<HTMLElement>(`#${id}`) : null;
      if (opening.focus && !heading) return false;
      // A tab switch focuses nothing, and is done only once the tool has its content.
      if (!late && opening.scroll && !(toolRef.current && toolDrew(toolRef.current))) return false;
      letGo();
      // A request for a target inside the tool brings that target up once it has drawn. Nothing else moves the
      // page twice: a second reveal would pull a reader who has scrolled on back.
      if (opening.focusId && heading) revealUnderBar(heading);
      if (!opening.focus || !heading) return true;
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      return true;
    };
    const giveUp = Date.now() + SHOWN_WAIT_MS;
    let frame = 0;
    if (!step()) {
      frame = requestAnimationFrame(function wait() {
        if (step()) return;
        if (Date.now() < giveUp) frame = requestAnimationFrame(wait);
        else step(true);
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      setHolding(false);
    };
  }, [opening]);

  // Whether the section is holding a screen's height for a shortcut's opening, and whether the open
  // tool ends above that height, which is what leaves the blank space the Other tools row fills.
  const [holding, setHolding] = useState(false);
  const [short, setShort] = useState(false);
  const openedTool = openTool;
  const otherToolsRef = useRef<HTMLDivElement>(null);
  const otherToolsLabelId = useId();
  const toolsHeadId = TUNING_TOOLS_HEAD_ID;
  useLayoutEffect(() => {
    const panel = toolRef.current;
    const section = sectionRef.current;
    // The row going away while focus is inside it would drop focus to the body: it goes to the open tool instead.
    const hide = () => {
      const row = otherToolsRef.current;
      if (row && document.activeElement && row.contains(document.activeElement)) {
        const target = panel?.querySelector<HTMLElement>("h1, h2, h3") ?? panel;
        if (target) {
          if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      }
      setShort(false);
    };
    if (!holding || openedTool !== "cuts" || !panel || !section || typeof ResizeObserver === "undefined") {
      hide();
      return;
    }
    // The panel's bottom against the held height: the row sits below the panel, so it never moves the figure it is judged by.
    // Not before the tool has drawn: a loading panel is short, and the row would pop in and out as the content lands.
    const measure = () => {
      if (!toolDrew(panel)) { hide(); return; }
      setShort(panel.getBoundingClientRect().bottom - section.getBoundingClientRect().top < window.innerHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(panel);
    const mo = new MutationObserver(measure);
    mo.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-busy"] });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [holding, openedTool]);

  // A History row's press: its tool with that run loaded, its tool on the deck as it is now (a free
  // count, a run in flight), or the read-only past view for a run with nothing to load.
  const openFromHistory = (row: HistoryRow | null) => {
    if (row === null) { setPast(null); return; }
    const press = historyPress(row);
    // A tool with no panel to draw (Suggested changes before a reading) cannot take the run: History's
    // read-only view shows its lines instead.
    const spec = tools.find((t) => t.tool === row.tool);
    if (press.kind === "past" || !spec || ("panel" in spec && spec.panel === null)) { setPast(row); return; }
    // A run still in flight is the tool's own newest run: the tool as any opening shows it, no note.
    // A tool that is inert now (Proposed cuts on a deck back at 100) draws nothing for a run in flight
    // or a count: History's own view shows it instead, as it does a run with nothing to load.
    if (press.kind === "live" && views.find((v) => v.tool === row.tool)?.inert) { setPast(row); return; }
    if (press.kind === "live" && !press.counted) { open(row.tool, { focus: true }); return; }
    setPast(null);
    setReturnRow(null);
    const run: ReviewRun = press.kind === "review" ? { tool: row.tool, runId: press.runId }
      : press.kind === "manaHelp" ? { tool: row.tool, runId: press.countId, color: press.color }
        : { tool: row.tool, runId: null };
    setReview({ run, row, left: false, v2: row.tool === "suggested" && !!row.ask });
    setOpening((prev) => ({ tool: row.tool, focus: true, scroll: false, seq: (prev?.seq ?? 0) + 1 }));
  };
  // A tool reopening one of its own runs in place, as a History press does (Suggested changes v2's same-request confirm,
  // `Open Oct 26’s run`): the run read-only under the hub's note, with the way back to History.
  const openRun: OpenRun = useCallback((tool, runId, at, tier = "credit") => {
    setPast(null);
    setReturnRow(null);
    const row: HistoryRow = { id: `run:${runId}`, tool, tier, outcome: "ok", at, summary: { kind: "none" } };
    // Only Suggested changes v2's confirm reopens a run this way.
    setReview({ run: { tool, runId }, row, left: false, v2: true });
    setOpening((prev) => ({ tool, focus: true, scroll: false, seq: (prev?.seq ?? 0) + 1 }));
  }, []);
  // A tool's own way to History (Suggested changes v2's footer link): the History tab, as its tab press opens it.
  const openHistory = useCallback(() => open("history", { focus: true, scroll: false }), [open]);
  const openLanding = useCallback(() => open(null, { focus: true, scroll: true }), [open]);
  const backToHistory = () => {
    const from = review?.row.id ?? null;
    setReview(null);
    setPast(null);
    setReturnRow(from);
    setOpening((prev) => ({ tool: "history", focus: false, scroll: false, back: true, seq: (prev?.seq ?? 0) + 1 }));
  };
  const hasCuts = tools.some((t) => t.tool === "cuts");
  // A Suggested changes result that landed this visit, which the tool opens on (`isPriorResult` reads the same way there).
  const seen = tiles?.seen?.suggested;
  const resultWaiting = !!seen && seen.okKey !== null && !isPriorResult(visitBaseline(deckId, "suggested", seen), seen.okKey);
  const views = tools.map((spec) => tileOf(spec, tiles, now, hasCuts, resultWaiting));
  const openConsider = tools.some((t) => t.tool === "consider") ? () => open("consider", { focus: true, scroll: true }) : null;
  const hubHold = { held: views.find((v) => v.held)?.held ?? null, openConsider };
  const [pickerOpen, setPickerOpen] = useState(false);
  // A run in flight reads as its tile does (READINESS 4); an inert tool says why; otherwise the last run, else the price.
  const pickerViews: PickerView[] = views.map((v) => ({
    tool: v.tool, name: NAMES[v.tool], status: v.statusPhone, running: v.running, inert: v.inert,
    line: v.running ? v.statusPhone : v.inert ? v.purpose : v.statusPhone || v.cost,
  }));
  // An inert tile's link: Top off is the shell's (Your deck), Proposed cuts opens here in place, as its own tile would.
  const suggestedSpec = tools.find((t): t is Extract<HubToolSpec, { tool: "suggested" }> => t.tool === "suggested");
  const onTopOff = suggestedSpec?.v2?.onTopOff;
  const followLink = (go: "topOff" | "cuts" | "analysis") => {
    if (go === "topOff") onTopOff?.();
    else if (go === "analysis") suggestedSpec?.onAnalysis?.();
    else open("cuts", { focus: true, scroll: true });
  };
  // History's chips: the run-making tools this hub draws.
  // How many runs History's loading rows stand for. A zero read before another tool was opened may be out of date (a free
  // count is recorded on opening), so it is only trusted when History is the first tool opened from the tiles.
  const countedRuns = tiles?.history?.runs || ((opening?.seq ?? 1) > 1 ? null : tiles?.history?.runs ?? null);
  const historyTools = tools.flatMap((t): HistoryTool[] => (t.tool === "history" || t.tool === "consider" || t.tool === "refine" ? [] : [t.tool]));
  // A tool that stopped being offered while it was open finishes in place (C8); one that is not
  // drawn at all (its switch is off) never opens.
  const opened = openTool ? tools.find((t) => t.tool === openTool) ?? null : null;
  const openedView = opened ? views.find((v) => v.tool === opened.tool)! : null;
  const toolbarOn = opened?.tool === "consider" && Boolean(opened.toolbar);
  // Six tools' tabs drop their marks on a tablet, and Consider's toolbar keeps the line under them until the row holds both.
  const crowded = tools.length > 5;
  const row = crowded ? ROW_AT.xl : ROW_AT.lg;
  const reviewed = review && opened?.tool === review.run.tool ? review : null;
  const reviewing = reviewed && !reviewed.left ? reviewed : null;

  // The keys step over an inert tool's tab, as a press cannot open it either (it is disabled), so
  // focus never lands on a control that cannot take it.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const ids: (TuningTool | null)[] = [null, ...tools.map((t) => t.tool)];
    const live = (i: number) => ids[i] === null || ids[i] === openTool || !views.find((v) => v.tool === ids[i])?.inert;
    const step = e.key === "ArrowRight" || e.key === "Home" ? 1 : e.key === "ArrowLeft" || e.key === "End" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    let next = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : (index + step + ids.length) % ids.length;
    while (!live(next)) next = (next + step + ids.length) % ids.length;
    const id = ids[next];
    tabRefs.current.get(id ?? "all")?.focus();
    // A key that lands back on the tool already open (End on the last tab) switches nothing.
    if (id !== openTool) open(id, { focus: false, scroll: true });
  };

  // Once drawn, the hub stays for the rest of this visit to the tab: the last cut on a deck that
  // was never read brings it to 100 with no reading, and the tool must still finish in place (C8)
  // rather than vanish with focus inside it. The tabpanel's unmount resets this on the next visit.
  if (!drawn && !drawnThisVisit) return null;
  if (tools.length === 0) return null;
  return (
    <section
      ref={sectionRef}
      aria-labelledby="tuning-hub-heading"
      data-tuning-hub=""
      className={`flex flex-col gap-[12px] ${opened ? "md:gap-[14px]" : ""}`}
    >
      {/* The Tuning tab names the panel (tool discovery B2), so the heading is for screen readers and focus alone. */}
      <h2 id="tuning-hub-heading" tabIndex={-1} className="sr-only">
        {copy.title}
      </h2>
      {opened && openedView ? (
        <>
          {/* DESKTOP: an underline tab row, deliberately unlike the deck tabs' filled pills. */}
          {/* With Consider's toolbar on a tablet the tabs take the whole row, rule and all, and the toolbar the line under them. */}
          <div className={`anim-gentle-in hidden items-end gap-x-[16px] md:flex ${toolbarOn ? row.shell : "[border-bottom:1px_solid_var(--border)]"}`}>
          <div role="tablist" aria-label={copy.title} className={`flex gap-[22px] ${crowded ? "whitespace-nowrap max-lg:gap-[16px]" : ""} ${toolbarOn ? row.tabs : ""}`}>
            {[null, ...tools.map((t) => t.tool)].map((id, i) => {
              const active = id === opened.tool;
              const view = id ? views.find((v) => v.tool === id) : null;
              return (
                <button
                  key={id ?? "all"}
                  ref={(el) => { if (el) tabRefs.current.set(id ?? "all", el); else tabRefs.current.delete(id ?? "all"); }}
                  type="button"
                  role="tab"
                  id={`tuning-tab-${id ?? "all"}`}
                  aria-controls={active ? "tuning-tool-panel" : undefined}
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  disabled={!!view?.inert && !active}
                  // Every switch brings the tab row up (Hugh, 2026-10-12), with the press (2026-12-23);
                  // pressing the tool already open switches nothing, so it moves nothing either.
                  onClick={() => { if (id !== opened.tool) open(id, { focus: false, scroll: true }); }}
                  onKeyDown={(e) => onTabKey(e, i)}
                  className={`-mb-px flex items-center gap-[7px] border-b-2 px-0 pt-[4px] pb-[10px] text-[13px] disabled:cursor-default ${
                    active
                      ? "border-[var(--accent)] font-semibold text-[var(--fg)]"
                      : `border-transparent font-medium ${view?.inert ? "text-[var(--fg-locked)]" : "text-[var(--fg-muted)]"}`
                  }`}
                >
                  {id ? (
                    // The mark's own ink by state (design table `TuningToolMark`), apart from its label's.
                    <span className={crowded ? "max-lg:hidden" : undefined} style={{ color: active ? "var(--accent-text)" : view?.inert ? "var(--fg-locked)" : "var(--fg-body)" }}>
                      <TuningToolMark tool={id} size={14} />
                    </span>
                  ) : null}
                  {id ? NAMES[id] : copy.allTools}
                  {view?.running ? <span aria-hidden="true" className="anim-dots h-[6px] w-[6px] rounded-full" style={{ background: "var(--accent)" }} /> : null}
                </button>
              );
            })}
          </div>
          {/* Consider's sort and counts ride the row's right end (READINESS G5): a peer of the tablist, never inside it. */}
          {opened.tool === "consider" && opened.toolbar ? (
            <div data-hub-toolbar="" className={`ml-auto flex items-center gap-[12px] whitespace-nowrap pb-[8px] ${row.toolbar}`}>{opened.toolbar}</div>
          ) : null}
          </div>
          {/* PHONE: the tool alone under a picker row; its sheet is the switcher, and its All tools row the way back to the landing. */}
          <div className="anim-gentle-in flex items-center md:hidden">
            {/* A reopened v2 run carries its own `‹ History` (History B and C): the phone keeps the picker off here. */}
            {(opened.tool === "history" && past) || (reviewing && !reviewing.v2) ? (
              <button type="button" data-history-back="" onClick={() => (reviewing ? backToHistory() : setPast(null))} className="flex h-[44px] items-center text-[13px] font-medium text-[var(--fg-muted)]">
                {copy.history.back}
              </button>
            ) : (
              <ToolPickerTrigger view={pickerViews.find((v) => v.tool === opened.tool) ?? pickerViews[0]} open={pickerOpen} onOpen={() => setPickerOpen(true)} />
            )}
          </div>
          {pickerOpen ? (
            <ToolPickerSheet
              views={pickerViews}
              openTool={opened.tool}
              onDismiss={() => setPickerOpen(false)}
              onPick={(tool) => { setPickerOpen(false); open(tool, { focus: true, scroll: true, jump: true }); }}
            />
          ) : null}
          {/* Keyed on the tool, so a tab press arrives gently too, not only the first open. The tab
              row above is not keyed: it stays put while the panel under it changes. */}
          <div key={opened.tool} ref={toolRef} id="tuning-tool-panel" role="tabpanel" className="anim-gentle-in" aria-labelledby={`tuning-tab-${opened.tool}`} data-tuning-tool={opened.tool}>
            {opened.tool === "history" ? (
              <TuningHistory deckId={deckId} tools={historyTools} past={past} onOpenPast={openFromHistory} focusRow={returnRow} runs={countedRuns} />
            ) : baselineRead ? (
              <>
                {reviewing && !reviewing.v2 ? <ReviewNote row={reviewing.row} counted={reviewing.run.runId === null} onBack={backToHistory} /> : null}
                {/* Keyed on the run, so a tool reopened on another run, or back on its own read, reads afresh. */}
                <Fragment key={reviewed ? reviewed.row.id : "live"}>
                  <ReviewRunProvider value={reviewing ? {
                    ...reviewing.run,
                    leave: leaveReview,
                    ...(reviewing.v2 ? { past: { at: reviewing.row.at, tier: reviewing.row.tier, back: backToHistory } } : {}),
                  } : null}>
                    <OpenRunProvider value={openRun}>
                      <OpenHistoryProvider value={openHistory}>
                        <OpenLandingProvider value={openLanding}>
                          <HubHoldProvider value={hubHold}>{opened.panel}</HubHoldProvider>
                        </OpenLandingProvider>
                      </OpenHistoryProvider>
                    </OpenRunProvider>
                  </ReviewRunProvider>
                </Fragment>
              </>
            ) : null}
          </div>
          {holding && short && opened.tool === "cuts" ? (
            <div ref={otherToolsRef} data-other-tools="" role="group" aria-labelledby={otherToolsLabelId} className="flex flex-col gap-[10px] pt-[16px]" style={{ borderTop: "1px solid var(--border)" }}>
              <span id={otherToolsLabelId} className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>{copy.otherTools}</span>
              <div className="grid grid-cols-1 gap-[8px] md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] md:gap-[10px] md:[&>*]:min-h-[96px]">
                {views.filter((v) => v.tool !== "cuts").map((v) => <ToolTile key={v.tool} view={v} onOpen={() => open(v.tool, { focus: true, scroll: true })} onLink={followLink} onConsider={openConsider} />)}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="anim-gentle-in flex flex-col gap-[12px] md:gap-[14px]">
          {intro?.({
            suggestedRan: tiles ? tiles.seen?.suggested.okKey != null : null,
            openCuts: () => open("cuts", { focus: true, scroll: true }),
            openHistory: () => open("history", { focus: true, scroll: true }),
          })}
          {strategy?.(() => open("suggested", { focus: true, scroll: true }))}
          <div role="group" aria-labelledby={toolsHeadId} className="flex flex-col gap-[10px]">
            {/* The bare head over the tiles: a diamond, the word and the count, with no box (R2-Tuning). */}
            <h3 id={toolsHeadId} tabIndex={-1} className="m-0 mt-[10px] flex items-center px-[2px] md:mt-[14px]"><BandTitle title={copy.toolsHead} count={String(views.length)} /></h3>
            <div className="grid grid-cols-1 gap-[8px] md:grid-cols-2 md:gap-[10px]">
          {/* A tile can sit below the fold, and the tool opens in its place starting at the tab row:
              bring the hub's top into view, as a shortcut does (Hugh, 2026-10-11), smoothly unless the
              reader asks for reduced motion (`reveal`). */}
          {views.map((v, i) => <ToolTile key={v.tool} view={v} wide={i === 0 && views.length % 2 === 1} onOpen={() => open(v.tool, { focus: true, scroll: true })} onLink={followLink} onConsider={openConsider} />)}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Above a tool History reopened: which run it is, and the way back to History (desktop; the phone's
 *  is the switch slot). A free count's note keeps what it found, since the tool reads the deck now. */
function ReviewNote({ row, counted, onBack }: { row: HistoryRow; counted: boolean; onBack: () => void }) {
  const date = historyDate(row.at);
  const r = copy.history.review;
  const text = counted
    ? r.counted(date, summaryText(row))
    : row.tool === "cuts" ? r.note.cuts(date) : row.tool === "mana" ? r.note.mana(date) : r.note.suggested(date);
  return (
    <div data-review-note={row.id} className="mb-[2px] flex flex-col gap-[6px] md:flex-row md:items-baseline md:justify-between md:gap-[14px]">
      <p className="rounded-[9px] px-[12px] py-[9px] text-[12.5px] leading-[1.55] md:flex-1" style={{ color: "var(--fg-muted)", border: "1px dashed var(--border-dashed)" }}>
        {text}
      </p>
      <button type="button" onClick={onBack} className="hidden flex-none text-[12.5px] font-medium text-[var(--fg-muted)] md:block">
        {copy.history.back}
      </button>
    </div>
  );
}

/** A credit tool's landing target is its tile, never its run press (discovery R2, E11). History is no tool of C2's. */
const TILE_TARGETS: Partial<Record<TuningTool, TargetId>> = {
  suggested: "suggested-changes", mana: "mana-balance", cuts: "proposed-cuts",
};

function ToolTile({ view, onOpen, onLink, onConsider = null, wide = false }: {
  view: TileView; onOpen: () => void; onLink?: (go: "topOff" | "cuts" | "analysis") => void; onConsider?: (() => void) | null; wide?: boolean;
}) {
  const name = NAMES[view.tool];
  const targetRef = useTarget(TILE_TARGETS[view.tool] ?? null);
  const markInk = view.running ? "var(--accent-text)" : view.inert ? "var(--fg-locked)" : "var(--fg-body)";
  const body = (
    <>
      <span className="flex items-center gap-[10px]">
        <span style={{ color: markInk }}><TuningToolMark tool={view.tool} size={20} /></span>
        <span className="text-[14px] font-semibold" style={{ color: view.inert ? "var(--fg-faint)" : "var(--fg)" }}>{name}</span>
        <span className="flex-1" />
        {view.inert ? null : <span aria-hidden="true" className="font-mono text-[14px]" style={{ color: "var(--fg-faint)" }}>›</span>}
      </span>
      <span className="text-[12.5px] leading-[1.5]" style={{ color: view.inert ? "var(--fg-faint)" : "var(--fg-body)", textWrap: "pretty" }}>
        {view.purpose}
      </span>
      {view.inert && view.link && onLink ? (
        <button
          type="button"
          data-tile-link={view.link.go}
          onClick={() => onLink(view.link!.go)}
          className="mt-[4px] flex min-h-[44px] w-fit items-center font-mono text-[11.5px] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-shadow)] underline-offset-[4px] md:min-h-[32px]"
        >
          <ArrowLabel>{view.link.label}</ArrowLabel>
        </button>
      ) : null}
      {view.held ? <HoldWays allowance={view.held} onConsider={onConsider} /> : null}
      {view.inert ? null : (
        <>
          <span className="flex-1" />
          <span className="flex flex-wrap items-center gap-[8px] font-mono text-[10.5px]">
            {view.cost ? (
              <span className="rounded-full" style={{ color: "var(--fg-faint)", border: "1px solid var(--border-strong)", padding: "1px 8px" }}>{view.cost}</span>
            ) : null}
            {view.running ? (
              <span aria-hidden="true" data-tile-dot="" className="anim-dots h-[7px] w-[7px] rounded-full" style={{ background: "var(--accent)", boxShadow: "0 0 0 3px color-mix(in oklab, var(--accent) 25%, transparent)" }} />
            ) : null}
            {view.status ? (
              <span style={{ color: view.running ? "var(--accent-text)" : view.offer ? "var(--fg-muted)" : "var(--fg-faint)" }}>
                <span className="hidden md:inline">{view.status}</span>
                <span className="md:hidden">{view.statusPhone}</span>
              </span>
            ) : null}
          </span>
        </>
      )}
    </>
  );
  // The landing's first tile spans both columns from md when the count is odd, so no row ends in a gap; the Other tools row gives every tile one cell.
  const shell = `flex min-h-[44px] flex-col gap-[6px] rounded-[10px] px-[14px] py-[12px] text-left md:min-h-[112px] md:px-[16px] md:py-[14px] ${wide ? "md:col-span-2" : ""}`;
  if (view.inert) {
    return (
      <div ref={targetRef} data-tool-tile={view.tool} data-inert="" className={shell} style={{ background: "transparent", border: "1px dashed var(--border-dashed)" }}>
        {body}
      </div>
    );
  }
  return (
    <button
      ref={targetRef}
      type="button"
      data-tool-tile={view.tool}
      data-running={view.running || undefined}
      aria-label={copy.tileLabel(name, view.status)}
      onClick={onOpen}
      className={`${shell} border bg-[var(--surface)] ${view.running ? "border-[var(--accent)]" : "border-[var(--border)]"}`}
    >
      {body}
    </button>
  );
}

/**
 * What a tool draws while its first read is out: each tool's own shape (`WAITING`),
 * `aria-busy`, and nothing at all for the tools whose body waits on the hub's own read. A box
 * drawing none of these, at some height, has its content; so has one holding a control, which a
 * tool busy for another reason at mount (a run in flight, with its Stop) always does.
 */
const PENDING = '[aria-busy="true"]';
/** A control a reader can reach: a box holding one is shown, whatever else it is still reading. */
const CONTROL = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
/** A tool's own shape, drawn while it reads (`suggested-waiting.tsx`, `mana-waiting.tsx`, `cuts-waiting.tsx`, History's rows): shown at once, but not yet the tool's content. */
const WAITING = "[data-tool-waiting]";
/** The box holds the tool's content: something drawn, and no loading state unless a control is there. */
function toolDrew(el: HTMLElement): boolean {
  return el.querySelector(WAITING) === null && !!el.textContent?.trim() && (el.querySelector(PENDING) === null || el.querySelector(CONTROL) !== null);
}
/** `reveal` to the top, clear of the deck's tab bar, which is pinned over whatever is brought there. */
function revealUnderBar(el: HTMLElement | null) {
  marginUnderDeckBar(el, HUB_GAP_PX);
  reveal(el, "start");
}

/**
 * A tool takes the tiles' place, or another tool's, and draws no content until its first read answers. The page
 * would shrink to that empty box and the browser clamp the reader's scroll, then the content arrive around them part way
 * down (Hugh, 2026-12-23; docs/agents/open-at-top.md). So, before the first paint:
 *
 * - the section holds a screen's height until the tool has drawn, so the page never collapses under the reader;
 * - a hub whose top is above the pinned tab bar jumps to just under it, since what the reader had scrolled past is gone.
 *   One already below the bar stays for `scroll` to glide up, unless the opening asks to `jump`.
 *
 * A past run (`past`) that History opens in place takes the list's place the same way. The way back to that list
 * (`opening.back`, or `past` closing) jumps nowhere: the row the reader left brings itself into view.
 */
function useOpenAtTop(ref: RefObject<HTMLElement | null>, opening: { back?: boolean; jump?: boolean } | null, past: HistoryRow | null) {
  useLayoutEffect(() => {
    const hub = ref.current;
    if (!hub || !opening) return;
    hub.style.minHeight = `${window.innerHeight}px`;
    if (!opening.back) startUnderBar(hub, opening.jump);
    return () => { hub.style.minHeight = ""; };
  }, [ref, opening]);
  useLayoutEffect(() => {
    if (past) startUnderBar(ref.current);
  }, [ref, past]);
}

/** Jumps a hub scrolled above the pinned bar to just under it; `always`, one below it too. */
function startUnderBar(hub: HTMLElement | null, always = false) {
  // A hidden tab body has no box to bring.
  if (!hub || hub.getClientRects().length === 0) return;
  if (always || hub.getBoundingClientRect().top < deckBarFoot()) jumpUnderDeckBar(hub);
}

/** How long a box holds for content before it shows anyway: a slow read must not leave it unseen. */
const ARRIVAL_CAP_MS = 2500;

/**
 * Plays `.anim-gentle-in` when the panel's content lands rather than when the panel mounts. Keyed on
 * the tool, so every switch replays it. Measured before the fix: switching History to Mana Balance
 * ran the fade on an empty box (0px) that had finished by the time the tool's body arrived (450ms
 * for its counting line, 900ms for the rest), so the content snapped in. The panel holds
 * transparent (`.gentle-hold`, never under reduced motion) while it is empty or still draws a
 * loading state (`PENDING`), then takes the arrival class afresh. A read slower than
 * `ARRIVAL_CAP_MS` shows its loading state and then its content without a second fade. A panel
 * whose content is there at mount keeps the mount's own arrival. Classes, not state: the hold has
 * to land before the first paint, and nothing else reads it. A shortcut's opening (`showLoading`) holds
 * nothing: the page has already moved to the panel, so its loading state is what the reader sees.
 */
function useArrival(ref: RefObject<HTMLDivElement | null>, key: string | null, showLoading: boolean) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || key === null || typeof ResizeObserver === "undefined") return;
    // A shortcut pressed over a tool already open and still counting lets go of the hold it was given.
    if (showLoading) { el.classList.remove("gentle-hold"); return; }
    // A box holding a control has content worth showing, busy or not: a held panel must never hide
    // something a reader can focus or press (a running Proposed cuts panel's Stop, say).
    // A tool that draws its own shape while it reads is shown too, whenever that shape mounts: it answers the press.
    const landed = () => el.querySelector(WAITING) !== null || (el.getBoundingClientRect().height > 0 && toolDrew(el));
    if (landed()) return;
    el.classList.remove("anim-gentle-in");
    el.classList.add("gentle-hold");
    let settled = false;
    const arrive = () => {
      if (settled) return;
      settled = true;
      el.classList.remove("gentle-hold");
      el.classList.add("anim-gentle-in");
    };
    // A loading state giving way to content almost always changes the box's size; a change that does
    // not (a placeholder swapped for rows of the same height) is caught by the mutation.
    const check = () => { if (landed()) arrive(); };
    const ro = new ResizeObserver(check);
    ro.observe(el);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-busy"] });
    const cap = setTimeout(arrive, ARRIVAL_CAP_MS);
    return () => {
      ro.disconnect();
      mo.disconnect();
      clearTimeout(cap);
    };
  }, [ref, key, showLoading]);
}
