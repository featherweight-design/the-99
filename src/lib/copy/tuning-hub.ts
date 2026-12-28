// The Tuning hub's landing and shortcuts. ONE exported object so it can go to /copy-review as a
// block. PLACEHOLDERS owed to /copy-review, carried from the handoff's copy file
// (design/design_handoff_the99_tuning_hub, `tuning-hub · copy strings.ts`, the `hub` and
// `shortcuts` blocks, with the R2 Proposed cuts purpose). US English, no em dashes, and never the
// words AI, model or LLM: tier 2 is "a deeper look". Engineering additions are marked.

import { deckStatsCopy } from "./deck-stats";
import { suggestedChangesV2Cost } from "./suggested-changes-v2-price";
import { tuningHubShortcutsCopy } from "./tuning-hub-shortcuts";

export const tuningHubCopy = {
  title: "Tuning",
  allTools: "All tools",
  /** Engineering addition (Small items 7, item 4): the label over the tile row that fills a short tool's held space. Owed to /copy-review. */
  otherTools: "Other tools",
  /** The bare head over the landing's tiles (deck refresh R2-Tuning). */
  toolsHead: "Tools",
  /** The phone's tool picker (deck refresh R1-ToolPicker): the row that replaces `‹ Tuning`, and the sheet it opens. */
  picker: {
    sheetTitle: "Tuning",
    allToolsLine: "The strategy and every tool",
    close: "Close",
    /** The sheet's label for screen readers; the visible title stays `Tuning`. */
    sheetLabel: "Tuning tools",
  },
  tools: {
    /** The hub's first tile (tool discovery B2, the handoff's `tuningTabCopy.consider`): the shipped Consider list, opened in place. */
    consider: {
      name: "Consider",
      purpose: "Cards that fill what this deck is short of, the ones you own first.",
      cost: "free",
      status: (owned: number, toBuy: number) => `${owned} you own · ${toBuy} to buy`,
      none: "nothing to consider",
    },
    suggested: {
      name: "Suggested changes",
      purpose: "Up to five swaps, read from your games, their notes and the list.",
      cost: "1 credit per run",
      /** Engineering (Hugh 2026-10-30): the cost of a v2 run (every reader's since its switch retired, 2026-12-21). A v2 run costs 2
       *  credits at any count. Chosen where it draws: the hub's tile, the Tools card. */
      costV2: suggestedChangesV2Cost,
      /** Engineering (plan 2026-10-11): Suggested changes reads the deck's reading, and a deck
       *  over 100 has none, so its tile is inert there and says why. */
      // 8.6 (new copy, owed to /copy-review): the line points at where the reading is made.
      needsReading: "Works from the deck’s analysis. Cut the deck to 99, then press Analyze on the Analysis tab.",
    },
    mana: {
      name: "Mana Balance",
      purpose: "Counts every source of each color against the mana costs of your cards.",
      /** Mana Balance has no Look deeper (tier 2 is a later sub-project), so the pill says free. */
      cost: "free",
    },
    cuts: {
      name: "Proposed cuts",
      purpose: "Counts where the deck runs long. Name the cuts to see which cards.",
      cost: "free · name the cuts 1 credit",
      over: (cardCount: number) => `this deck is ${cardCount} over`,
      /** The inert tile and the picker's inert row (deck refresh R1c): the one line, with no count. */
      notOffered: "Offered once the deck passes 100 cards.",
    },
    history: {
      name: "History",
      purpose: "Every run of every tool on this deck, newest first.",
      runs: (runCount: number, running: number) => `${runCount} ${runCount === 1 ? "run" : "runs"}${running ? ` · ${running} running` : ""}`,
    },
  },
  /** Dates are US short form, month first: `Oct 7`. */
  lastRun: (date: string, outcome?: string) => `last run ${date}${outcome ? ` · ${outcome}` : ""}`,
  /** Engineering: what came of the last run, on the desktop tile (the phone drops it, canvas A1b). */
  outcome: {
    applied: (accepted: number, total: number) => `${accepted} of ${total} applied`,
    cut: (accepted: number, total: number) => `${accepted} of ${total} cut`,
    nothing: "nothing to change",
    failed: "didn’t finish",
    stopped: "stopped",
  },
  /** The tool's own live-region words, then the elapsed `m:ss`. */
  running: (strategyName: string, elapsed: string) => `${strategyName} · ${elapsed}`,
  runningWords: { suggested: "reading your deck", deeper: "naming the cuts" },
  /** The tile's accessible name: tool, then its status. */
  tileLabel: (name: string, status: string) => (status ? `${name}, ${status}` : name),
  // The shortcuts live in `tuning-hub-shortcuts.ts`, which the deck spine imports without this module.
  shortcuts: tuningHubShortcutsCopy,
  /** History (handoff `history` block, canvas C H1 to H4b). Engineering additions are marked. */
  history: {
    sub: "every run of every tool · newest first",
    /** Engineering: the empty state's sub as canvas H2b draws it, with nothing to order. */
    subEmpty: "every run of every tool",
    filterAll: "All",
    /** Engineering: the chip row's and the scroll region's accessible names. */
    filterLabel: "Show runs of",
    regionLabel: "Runs",
    tool: { suggested: "Suggested", mana: "Mana", cuts: "Cuts" },
    /** `refunded` (Suggested changes v2, History A): the tier struck, its credit back. */
    /** `credit2`: a run that cost 2: every Suggested changes run since 2026-12-25, and before it one of more than 10 changes. */
    tier: { free: "free", credit: "1 credit", credit2: "2 credits", deeper: "proposed cuts", refunded: "refunded" },
    /** `short` (Suggested changes v2, History A): a list came back under the count asked. */
    outcome: { ok: "ok", short: "short", refused: "refused", failed: "failed", stopped: "stopped", running: "running" },
    /** A month's box (deck refresh R2, History): its run count, and what its runs cost, in its band. */
    month: {
      runs: (n: number) => `${n} ${n === 1 ? "run" : "runs"}`,
      credits: (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`,
      free: "free",
    },
    more: "Show 20 more",
    foot: "Kept for as long as the deck is. A free count is recorded once per version of the list.",
    empty: { head: "No runs yet", body: "Every run of every Tuning tool on this deck lands here, newest first. Open one to see it again." },
    emptyFiltered: "No runs of this tool yet",
    back: "‹ History",
    pastMeta: (date: string, version: number, tier: string) => `${date} · version ${version} · ${tier}`,
    /** Engineering: a run that read a deck with no committed version. */
    pastMetaNoVersion: (date: string, tier: string) => `${date} · ${tier}`,
    pastNote: (cardCount: number) => `A past run, read-only. The list has changed by ${cardCount} cards since; nothing here can be applied now.`,
    /** Engineering: the note when the list has not moved, or the version it read is gone. */
    pastNoteUncounted: "A past run, read-only. Nothing here can be applied now.",
    /** Engineering (re-review, Hugh 2026-10-12): the note above a tool History reopened. A paid
     *  run's lines, and an Improve-my-mana help read's trades (`mana`), are re-checked one by one;
     *  a free count that named no card (the cuts count, the Mana Balance totals) reopens its tool
     *  on the deck as it is now, and `counted` keeps what it found. /copy-review, 2026-10-12. */
    review: {
      note: { cuts: (date: string) => `From a run on ${date}. Each cut is checked against the deck as it is now.`, suggested: (date: string) => `From a run on ${date}. Each change is checked against the deck as it is now.`, mana: (date: string) => `From ${date}. Each trade is checked against the deck as it is now.` },
      counted: (date: string, summary: string) => `Counted ${date}: ${summary}. Below is the deck as it is now.`,
    },
    /** Engineering: a past run that returned no lines, and a free count's own body. */
    pastNothing: "This run returned nothing to change.",
    loadFailed: { tag: "Couldn’t load", body: "This deck’s history didn’t load. The runs are kept; only the list failed to arrive." },
    /** Engineering: the failed state's retry and a past run that will not open. */
    retry: "Try again",
    pastFailed: "This run didn’t load. Try again from History.",
    /** Engineering: each row's summary, from the canvas fixtures (§5 of the build spec). */
    summary: {
      running: { suggested: "Reading your deck", cuts: "Naming the cuts", mana: "Looking deeper" },
      suggestedOk: (inCount: number, outCount: number, added: number, cut: number, rejected: number) => {
        const answered = [
          ...(added || cut ? [`${added} added, ${cut} cut`] : []),
          ...(rejected ? [`${rejected} rejected`] : []),
        ].join(", ");
        return `${inCount} in, ${outCount} out${answered ? ` · ${answered}` : ""}`;
      },
      cutsDeeperOk: (named: number, asked: number, cut: number, kept: number) => {
        const answered = [...(cut ? [`${cut} cut`] : []), ...(kept ? [`${kept} kept`] : [])].join(", ");
        // A run that named more than the deck needed (prompt v5) says so as the result's foot does.
        return `${named > asked ? `${named} named for ${asked} ${asked === 1 ? "cut" : "cuts"}` : `${named} of ${asked} named`}${answered ? ` · ${answered}` : ""}`;
      },
      cutsFree: (over: number, roles: readonly { label: string; over: number }[]) =>
        `${over} over${roles.length ? ` · ${roles.map((r) => `${r.label} ${r.over} over`).join(", ")}` : ""}`,
      failed: "didn’t finish · credit back",
      refused: "found nothing it could check · credit back",
      /** One that kept 1 of its 2 credits (`tuning/v2/misses.ts`). */
      refusedPart: "found nothing it could check · 1 credit back",
      stopped: { suggested: "stopped while reading · credit back", deeper: "stopped while naming · credit back" },
      /** Engineering (Mana Balance PR 3): the Colors card's own totals, as the tool's sub-line
       *  states them. The canvas fixtures (`green short by 3`, `every color covered`) are R1
       *  verdicts, which R3 retired. */
      manaFree: (pips: number, sources: number) => deckStatsCopy.colors.denom(pips, sources),
      /** Engineering (re-review PR 3): an Improve my mana help read, named by its color. */
      manaHelp: (color: string, trades: number) => `help for ${color} · ${trades === 0 ? "no trades" : trades === 1 ? "1 trade" : `${trades} trades`}`,
      counted: "counted",
    },
  },
} as const;
