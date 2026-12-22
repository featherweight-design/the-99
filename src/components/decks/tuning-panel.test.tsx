import { act, cleanup, fireEvent, render as rtlRender, screen, waitFor, within, type RenderOptions } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveDeckLimits } from "../../app/decks/tuning-actions";
import { lockedCardsCopy } from "../../lib/copy/locked-cards";

import { creditsCopy } from "../../lib/copy/credits";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { noteDeckRoute, resetDeckVisitForTests, visitBaseline } from "../../lib/decks/visit";
import type { LineItem, TuningItem, TuningState } from "../../lib/tuning/state";
import { manifestRows, readSteps, runReads, runSteps, TuningPanel, type TuningDeps, type TuningFacts } from "./tuning-panel";
import { ReviewRunProvider } from "./review-run";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { creditLine } from "../ui/credit-line-matcher";
import { CreditUsesContext } from "../credits/credit-uses-context";

vi.mock("../../app/decks/tuning-actions", () => ({
  applySuggestion: vi.fn(), dismissSuggestion: vi.fn(),
  readTuningPanel: vi.fn(), restoreSuggestion: vi.fn(), runTuning: vi.fn(), saveDeckIntent: vi.fn(),
  saveDeckLimits: vi.fn(async () => ({ ok: true })), undoSuggestion: vi.fn(),
}));
vi.mock("../../app/cards/tag-actions", () => ({
  searchTagCards: async () => [{ oracleId: "c0ffee00-0000-4000-8000-000000000001", name: "Sol Ring", typeLine: "Artifact", imageUri: null, commanderLegal: true, flavorName: null }],
}));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetail: () => ({ open: vi.fn() }), useCardIntent: () => ({}) }));
vi.mock("../cards/card-detail-context", async () => (await import("../../test/card-detail-mock")).withSplitHooks({
  useCardDetail: () => ({ open: vi.fn() }), useCardIntent: () => ({}),
  CardSet: ({ children }: { children: React.ReactNode }) => children, useCardSet: () => () => null,
}));

const copy = deckTuningCopy.panel;
const copy_lists = deckTuningCopy.lists;
const at = new Date("2026-09-23T12:00:00Z");

const fresh: TuningState = {
  run: null,
  items: [],
  itemsValidationReport: null,
  lastOkFingerprint: null,
  lastOkAt: null,
  stale: true,
  modelVersionMoved: false,
  retired: null,
  allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null },
  gameCount: 0,
  newestPriceAsOf: null,
};

const item: TuningItem = {
  id: "i1", addOracleId: "a", addName: "Rhystic Study", addTypeLine: "Enchantment", cutOracleId: "c",
  cutName: "Divination", rationale: "Why.", rationaleShort: "Why.", evidence: [{ kind: "decklist", value: "4 of 99 draw" }],
  position: 0, verdict: "pending", addImageUri: null, cutImageUri: null, owned: true, ownedQuantity: 1,
  availability: null, price: null, bracketAfter: null, applies: true, cutInDeck: true, addInDeck: false, cutLocked: false,
};

const okRun = { id: "r1", status: "ok" as const, errorClass: null, createdAt: at, droppedCount: 0 };
const results: TuningState = {
  ...fresh, run: okRun, items: [item], lastOkFingerprint: "fp", lastOkAt: at, stale: false, gameCount: 5,
};

const facts: TuningFacts = {
  gameCount: 0, noteCount: 0, fix: null, marked: 0, cards: 99, intent: "go wide",
  limits: { capCents: null, sets: [], ownedOnly: false },
};

function deps(states: TuningState[], over: Partial<TuningDeps> = {}): TuningDeps {
  const queue = [...states];
  const ok = async () => ({ ok: true as const });
  return {
    read: vi.fn(async () => (queue.length > 1 ? queue.shift()! : queue[0])),
    run: vi.fn(ok),
    card: { apply: ok, undo: ok, reject: ok, restore: ok },
    ...over,
  };
}

async function draw(d: TuningDeps, f: TuningFacts = facts) {
  await act(async () => {
    render(<TuningPanel deckId="d1" permits={[3]} facts={f} onLogGame={vi.fn()} deps={d} />);
  });
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

// Every test below but the visit's own models a result produced DURING this visit to the deck:
// the visit began, and its baseline was recorded, before anything was stored (`lib/decks/visit`).
// The "a visit to the deck" block resets without this, to model a result from a previous visit.
beforeEach(() => {
  resetDeckVisitForTests();
  visitBaseline("d1", "suggested", { okKey: null, runId: null });
});

import { searchTagCards } from "../../app/cards/tag-actions";
import { DeckRowWiringProvider, type DeckRowWiring } from "./deck-row-wiring";
import { TAG_A_CARD_WORDS } from "../../lib/copy/card-tags";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";

// The notes box's `[[` lookup comes through the deck wiring, as the builder shell mounts it: only that member is real here.
const wiring = { searchTuningNotesCards: (query: string) => searchTagCards("tuning", query) } as unknown as DeckRowWiring;
const loadUses = async () => ({ suggestedTwo: true, upgradeUnits: 2, lot: null, standing: null, payments: false, sheet: null });
const render = (ui: React.ReactElement, options?: Omit<RenderOptions, "wrapper">) =>
  rtlRender(ui, { wrapper: ({ children }) => <CreditUsesContext.Provider value={loadUses}><DeckRowWiringProvider value={wiring}>{children}</DeckRowWiringProvider></CreditUsesContext.Provider>, ...options });

describe("TuningPanel", () => {
  // The tab's opening holds its loader until this read settles, so Suggested changes and its
  // credit line never arrive after the rest of the tab: told once the read answers, and once it
  // fails, since a failure must not hold the loader either.
  it("says when its first read has settled, answered or failed", async () => {
    const answered = vi.fn();
    await act(async () => {
      render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} onSettled={answered} />);
    });
    expect(answered).toHaveBeenCalledTimes(1);
    const failed = vi.fn();
    await act(async () => {
      render(
        <TuningPanel deckId="d2" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh], { read: vi.fn(async () => { throw new Error("down"); }) })} onSettled={failed} />,
      );
    });
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it("opens at zero games rather than gating, and says the list alone will be read", async () => {
    await draw(deps([fresh]));
    expect(screen.getByText(copy.noGamesLead)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.suggest })).not.toHaveAttribute("aria-disabled");
    expect(screen.getByText(deckTuningCopy.manifest.noneLogged)).toBeInTheDocument();
  });

  it("names the strongest marked axis when games have marked one", async () => {
    await draw(deps([{ ...fresh, gameCount: 9 }]), { ...facts, gameCount: 9, marked: 8, fix: { key: "card_flow", hurt: 7 } });
    expect(screen.getByText(copy.readyLead("Nine", "cards in hand", 7, 9))).toBeInTheDocument();
  });

  it("says the games are unmarked when none carries a mark", async () => {
    await draw(deps([{ ...fresh, gameCount: 4 }]), { ...facts, gameCount: 4 });
    expect(screen.getByText(copy.unmarkedLead("Four"))).toBeInTheDocument();
  });

  it("runs, ticks the manifest on a pure client stagger, and shows the results", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let resolveRun!: (v: { ok: true }) => void;
      const run = vi.fn(() => new Promise<{ ok: true }>((resolve) => { resolveRun = resolve; }));
      const d = deps([fresh, results], { run });
      await draw(d);
      await press(copy.suggest);
      expect(d.run).toHaveBeenCalledWith("d1", { runId: expect.stringMatching(/^[0-9a-f-]{36}$/), notes: "" });
      const total = runSteps(facts, "go wide").length;
      // Nothing ticked yet, and the model has not been asked to resolve.
      expect(screen.getAllByTestId("manifest-row").filter((r) => r.dataset.done === "true")).toHaveLength(0);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(total * 350);
      });
      // Every read row has ticked, by the stagger alone — the run is still pending.
      expect(screen.getAllByTestId("manifest-row").filter((r) => r.dataset.kind === "read" && r.dataset.done === "true")).toHaveLength(total);
      expect(document.querySelector('[data-kind="writing"][data-active]')).not.toBeNull();
      await act(async () => {
        resolveRun({ ok: true });
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByRole("heading", { name: copy.heading })).toBeInTheDocument();
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(deckTuningCopy.announce.ready(1));
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the checklist going while the server finishes the run, then draws the result", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      // The action answers at once (the run is reserved; the server finishes it after the response),
      // so the closing read is what waits. Held, the rows stay mid-stagger rather than all ticking,
      // since the result has not landed; released, the result is drawn.
      let releaseRead!: (s: TuningState) => void;
      const reads = [async () => fresh, () => new Promise<TuningState>((r) => { releaseRead = r; })];
      let n = 0;
      const d = deps([fresh], { read: vi.fn(() => reads[Math.min(n++, reads.length - 1)]()) });
      await draw(d);
      await press(copy.suggest);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
        await Promise.resolve();
        await Promise.resolve();
      });
      const total = runSteps(facts, "go wide").length;
      const done = screen.getAllByTestId("manifest-row").filter((r) => r.dataset.kind === "read" && r.dataset.done === "true");
      expect(done.length).toBeLessThan(total);
      await act(async () => {
        releaseRead(results);
      });
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads again while the run it started is still pending, and draws it once it settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let seenRun = "";
      const run = vi.fn(async (_id: string, o?: { runId?: string }) => { seenRun = o?.runId ?? ""; return { ok: true } as const; });
      const pendingOf = (): TuningState => ({ ...fresh, run: { id: seenRun, status: "pending", errorClass: null, createdAt: new Date(), droppedCount: 0 } as never });
      const reads = [() => Promise.resolve(fresh), () => Promise.resolve(pendingOf()), () => Promise.resolve(results)];
      let n = 0;
      const d = deps([fresh], { run, read: vi.fn(() => reads[Math.min(n++, reads.length - 1)]()) });
      await draw(d);
      await press(copy.suggest);
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      expect(vi.mocked(d.read).mock.calls.length).toBeGreaterThanOrEqual(3);
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops reading once the panel is left, while the run it started is still pending", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let seenRun = "";
      const run = vi.fn(async (_id: string, o?: { runId?: string }) => { seenRun = o?.runId ?? ""; return { ok: true } as const; });
      const pendingOf = (): TuningState => ({ ...fresh, run: { id: seenRun, status: "pending", errorClass: null, createdAt: new Date(), droppedCount: 0 } as never });
      let n = 0;
      const d = deps([fresh], { run, read: vi.fn(() => Promise.resolve(n++ === 0 ? fresh : pendingOf())) });
      await draw(d);
      await press(copy.suggest);
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      cleanup();
      const before = vi.mocked(d.read).mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
      expect(vi.mocked(d.read).mock.calls.length).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });

  // H35, PR 3: the stagger ticks rows on its own timer, but `announced` must only ever move at
  // the run's start and its end — never once per tick, with or without reduced motion (this
  // suite runs with no media-query override, i.e. motion allowed).
  it("announces only the run's start and its end, never once per tick", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let resolveRun!: (v: { ok: true }) => void;
      const run = vi.fn(() => new Promise<{ ok: true }>((resolve) => { resolveRun = resolve; }));
      const d = deps([fresh, results], { run });
      await draw(d);
      await press(copy.suggest);
      expect(screen.getByRole("status")).toHaveTextContent(deckTuningCopy.announce.started);
      const total = runSteps(facts, "go wide").length;
      for (let i = 0; i < total; i++) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(350);
        });
        expect(screen.getByRole("status")).toHaveTextContent(deckTuningCopy.announce.started);
      }
      await act(async () => {
        resolveRun({ ok: true });
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByRole("status")).toHaveTextContent(deckTuningCopy.announce.ready(1));
    } finally {
      vi.useRealTimers();
    }
  });

  it("grows a mono long-wait line past 20 seconds, and offers no Stop", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const run = vi.fn(() => new Promise<{ ok: true }>(() => {}));
      const d = deps([fresh, results], { run });
      await draw(d);
      await press(copy.suggest);
      expect(screen.queryByText(deckDescriptionCopy.manifest.writingLong)).toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000);
      });
      expect(screen.getByText(deckDescriptionCopy.manifest.writingLong)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws the unchanged state on a press over an unchanged deck, and Suggest again anyway runs", async () => {
    const d = deps([results]);
    await draw(d);
    await press(copy.again);
    expect(screen.getByTestId("tuning-unchanged")).toBeInTheDocument();
    expect(d.run).not.toHaveBeenCalled();
    await press(copy.unchangedCta);
    expect(d.run).toHaveBeenCalledWith("d1", { anyway: true, runId: expect.any(String), notes: "" });
  });

  // "Additional notes" (H35, PR 4b, review round 2): notes are new input the model has never
  // seen, so an otherwise-unchanged deck still has something new to read — the player should
  // never see "Nothing has changed" just because they typed a note.
  it("skips the unchanged state and runs directly when the player has typed a note", async () => {
    const d = deps([results]);
    await draw(d);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "more removal" } });
    await press(copy.again);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalledWith("d1", { runId: expect.any(String), notes: "more removal" });
  });

  // Copilot review, previously missed: a run already pending when the panel opens (a reload, or
  // another tab) must still animate the checklist — reconstructed from the run's own
  // `createdAt`, since the stagger otherwise only ever starts inside `pressRun`.
  it("reconstructs the stagger from a run already pending on open, old enough to be past it", async () => {
    const longAgo = { ...okRun, id: "r2", status: "pending" as const, createdAt: new Date("2020-01-01T00:00:00Z") };
    await draw(deps([{ ...fresh, run: longAgo }]));
    const total = runSteps(facts, "go wide").length;
    expect(screen.getAllByTestId("manifest-row").filter((r) => r.dataset.kind === "read" && r.dataset.done === "true")).toHaveLength(total);
    expect(document.querySelector('[data-kind="writing"][data-active]')).not.toBeNull();
  });

  it("draws no Stop button while a run is pending", async () => {
    const pending: TuningState = { ...fresh, run: { ...okRun, id: "r2", status: "pending" } };
    await draw(deps([pending]));
    expect(screen.getByText(copy.reading)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
  });

  it("draws an old cancelled run as it always did: no failure, and the press offered", async () => {
    await draw(deps([{ ...fresh, run: { ...okRun, id: "r2", status: "cancelled" } }]));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: copy.suggest })).toBeInTheDocument();
  });

  it("keeps the standing set on screen under an old cancelled re-run", async () => {
    await draw(deps([{ ...results, run: { ...okRun, id: "r2", status: "cancelled" } }]));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
  });

  it("renders an interrupted run with its own copy, and no suggestions", async () => {
    await draw(deps([{ ...fresh, run: { ...okRun, status: "failed", errorClass: "interrupted" } }]));
    expect(screen.getByText(deckTuningCopy.failure.interrupted.tag)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: deckTuningCopy.failure.retry })).toBeInTheDocument();
  });

  it("clears a set retired by a commit and reopens the press", async () => {
    await draw(deps([{ ...results, retired: { from: 3, to: 4 } }]));
    expect(screen.getByText(copy.retiredLead(3, 4))).toBeInTheDocument();
    expect(screen.queryByText("Rhystic Study")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.suggest })).toBeInTheDocument();
  });

  it("disables the primary when every credit is out and says when the next comes back", async () => {
    const next = new Date("2026-09-24T14:20:00Z");
    await draw(deps([{ ...results, stale: true, allowance: { used: 5, limit: 5, reopensAt: next, nextAt: next } }]));
    expect(screen.getByRole("button", { name: copy.again })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(creditLine(creditsCopy.spent(5, next)))).toBeInTheDocument();
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
  });

  it("disables the owner's press once their testing share is used, with its own note", async () => {
    const d = deps([{ ...results, stale: true, allowance: { used: 1, limit: 10, reopensAt: null, nextAt: null, ownerShare: true } }]);
    await draw(d);
    expect(screen.getByRole("button", { name: copy.again })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(creditsCopy.ownerShare(new Date()))).toBeInTheDocument();
    await press(copy.again);
    expect(d.run).not.toHaveBeenCalled();
  });

  it("names no feature in the spent line, and links to what uses credits", async () => {
    const out = { used: 5, limit: 5, reopensAt: null, nextAt: null };
    await draw(deps([{ ...results, stale: true, allowance: out }]));
    expect(screen.getByText(creditLine("0 of 5 left · What uses credits?"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "What uses credits?" })).toBeInTheDocument();
  });

  it("names the owner's share over spent credits", async () => {
    const next = new Date("2026-09-24T14:20:00Z");
    const spentOut = { used: 5, limit: 5, reopensAt: next, nextAt: next };
    await draw(deps([{ ...results, stale: true, allowance: { ...spentOut, ownerShare: true } }]));
    expect(screen.getByText(creditsCopy.ownerShare(new Date()))).toBeInTheDocument();
    expect(screen.queryByText(creditLine(creditsCopy.spent(5, next)))).toBeNull();
  });

  it("names the next credit while credits remain", async () => {
    const next = new Date("2026-09-24T09:05:00Z");
    await draw(deps([{ ...fresh, allowance: { used: 2, limit: 5, reopensAt: null, nextAt: next } }]));
    expect(screen.getByText(creditsCopy.first(3, 5, next))).toBeInTheDocument();
  });

  it("keeps the last set on screen under a failed re-run, with Try again replacing it", async () => {
    const failed = { ...okRun, id: "r2", status: "failed" as const, errorClass: "timeout" };
    await draw(deps([{ ...results, run: failed, stale: true }]));
    expect(screen.getByTestId("tuning-failure")).toHaveTextContent(deckTuningCopy.failure.timeout.heading);
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(deckTuningCopy.failure.timeout.note))).toBeInTheDocument();
  });

  // H35, PR 4a (pre-open review, round 0; presentation per review round 3/STATES §3 state 9): a
  // run with a MIX of a locked cut and some other dropped rule (e.g. the new price/set/owned
  // filters) is not all-`neverCut`, so `runTuning` classifies it `ungrounded`, not `locked_only`
  // — and the refusal sentence must still name the lock, in AnalysisBanner's "note" frame, never
  // the generic `Failure` body.
  it("names a locked card in AnalysisBanner's note frame, for an ungrounded run with a mixed cause", async () => {
    const failed = {
      ...okRun, id: "r2", status: "failed" as const, errorClass: "ungrounded",
      validationReport: { askedCount: 8, survivedCount: 0, keptCount: 0, refusal: { reason: "locked" as const, name: "Sol Ring" } },
    };
    await draw(deps([{ ...results, run: failed, stale: true }]));
    expect(screen.queryByTestId("tuning-failure")).toBeNull();
    const banner = screen.getByTestId("analysis-banner");
    expect(banner).toHaveAttribute("data-mode", "note");
    expect(banner).toHaveTextContent(deckDescriptionCopy.refusal.locked("Sol Ring"));
  });

  it("names several locked cards in AnalysisBanner's note frame, for an ungrounded run with a mixed cause", async () => {
    const failed = {
      ...okRun, id: "r2", status: "failed" as const, errorClass: "ungrounded",
      validationReport: { askedCount: 8, survivedCount: 0, keptCount: 0, refusal: { reason: "lockedMany" as const, count: 3 } },
    };
    await draw(deps([{ ...results, run: failed, stale: true }]));
    expect(screen.getByTestId("analysis-banner")).toHaveTextContent(deckDescriptionCopy.refusal.lockedMany(3));
  });

  // H35, PR 4a, review round 3: the "tooMany" caption must show at BOTH widths, in AnalysisBanner's
  // note frame — a `desktopOnly` Lead silently hid it from every phone-width reader.
  it("names tooMany in AnalysisBanner's note frame, with no width restriction", async () => {
    const run = { ...okRun, validationReport: { askedCount: 8, survivedCount: 7, keptCount: 5 } };
    await draw(deps([{ ...results, run }]));
    const banner = screen.getByTestId("analysis-banner");
    expect(banner).toHaveAttribute("data-mode", "note");
    expect(banner).toHaveTextContent(deckDescriptionCopy.refusal.tooMany);
    expect(banner.className).not.toMatch(/\bhidden\b/);
  });

  // Owned-only with nothing owned that fits: the additions are cards to buy, said before the lists
  // (Hugh, 2026-10-11). The same note frame as tooMany, so it shows at both widths.
  it("says nothing in the collection fit when the run fell back to cards to buy, and not otherwise", async () => {
    const run = { ...okRun, validationReport: { askedCount: 8, survivedCount: 8, keptCount: 8, ownedNone: true as const } };
    await draw(deps([{ ...results, run }]));
    const banner = screen.getByTestId("analysis-banner");
    expect(banner).toHaveAttribute("data-mode", "note");
    expect(banner).toHaveTextContent(deckDescriptionCopy.refusal.ownedNone);
    expect(banner.className).not.toMatch(/\bhidden\b/);
    cleanup();
    await draw(deps([{ ...results, run: { ...okRun, validationReport: { askedCount: 8, survivedCount: 8, keptCount: 8 } } }]));
    expect(screen.queryByText(deckDescriptionCopy.refusal.ownedNone)).toBeNull();
  });

  // Too few held up (`refundsCredit`): the suggestions are shown and the note says the credit is back.
  it("says this one is on us for a refunded run, in the note frame, and not otherwise", async () => {
    const run = { ...okRun, validationReport: { askedCount: 11, survivedCount: 2, keptCount: 2, refunded: true as const } };
    await draw(deps([{ ...results, run }]));
    const banner = screen.getByTestId("analysis-banner");
    expect(banner).toHaveAttribute("data-mode", "note");
    expect(banner).toHaveTextContent(deckDescriptionCopy.refusal.refunded("two"));
    expect(banner.className).not.toMatch(/\bhidden\b/);
    cleanup();
    await draw(deps([{ ...results, run: { ...okRun, validationReport: { askedCount: 8, survivedCount: 3, keptCount: 3 } } }]));
    expect(screen.queryByText(deckDescriptionCopy.refusal.refunded("three"))).toBeNull();
  });

  // H35, PR 4a, review round 4: "your limits" is read off the LIVE deck setting (`facts.limits`),
  // which only still describes the shown run while nothing has changed since it ran — exactly
  // what `state.stale` already tracks, since the tuning fingerprint includes limits.
  it("reads your limits only for a fresh result, never a stale one with the same live setting", async () => {
    const withCap: TuningFacts = { ...facts, limits: { capCents: 500, sets: [], ownedOnly: false } };
    await draw(deps([results]), withCap);
    expect(screen.getByText((text) => text.includes(deckDescriptionCopy.manifest.readLimits))).toBeInTheDocument();
    cleanup();
    await draw(deps([{ ...results, stale: true }]), withCap);
    expect(screen.queryByText((text) => text.includes(deckDescriptionCopy.manifest.readLimits))).toBeNull();
  });

  // "Additional notes" (H35, PR 4b): the same staleness rule as limits, since `facts.intent` is
  // the LIVE deck value and a stale result predates the player's latest edit to it.
  it("reads your description only for a fresh result, never a stale one with the same live value", async () => {
    await draw(deps([results]));
    expect(screen.getByText((text) => text.includes(deckDescriptionCopy.manifest.readDescription))).toBeInTheDocument();
    cleanup();
    await draw(deps([{ ...results, stale: true }]));
    expect(screen.queryByText((text) => text.includes(deckDescriptionCopy.manifest.readDescription))).toBeNull();
  });

  it("reads no description when the deck has none", async () => {
    await draw(deps([results]), { ...facts, intent: null });
    expect(screen.queryByText((text) => text.includes(deckDescriptionCopy.manifest.readDescription))).toBeNull();
  });

  // "Additional notes" (H35, PR 4b): the field is never saved, so only the report belonging to
  // the run that produced the shown items (`itemsValidationReport`) can say whether it carried
  // text — never `state.run`'s own, which describes the NEWEST run of any status and can be a
  // failed retry that produced none of what is shown (review round 1).
  it("reads your notes only when the report for the shown items says it carried any", async () => {
    const withNotes = { ...results, itemsValidationReport: { askedCount: 8, survivedCount: 8, keptCount: 5, hadNotes: true } };
    await draw(deps([withNotes]));
    expect(screen.getByText((text) => text.includes(deckDescriptionCopy.manifest.readNotes))).toBeInTheDocument();
    cleanup();
    await draw(deps([results]));
    expect(screen.queryByText((text) => text.includes(deckDescriptionCopy.manifest.readNotes))).toBeNull();
  });

  // The defect review flagged: a failed retry must not borrow its own (possibly notes-bearing)
  // report for items that came from an earlier, different successful run.
  it("never reads your notes off a failed retry's own report, only the shown items' run", async () => {
    const failedRetry = {
      ...results,
      run: { ...okRun, id: "r2", status: "failed" as const, errorClass: "timeout", validationReport: { askedCount: 8, survivedCount: 0, keptCount: 0, hadNotes: true } },
      itemsValidationReport: { askedCount: 8, survivedCount: 8, keptCount: 5, hadNotes: false },
    };
    await draw(deps([failedRetry]));
    expect(screen.queryByText((text) => text.includes(deckDescriptionCopy.manifest.readNotes))).toBeNull();
  });

  it("disables the press when every credit is out even on an unchanged deck", async () => {
    const next = new Date("2026-09-24T14:20:00Z");
    const d = deps([{ ...results, allowance: { used: 5, limit: 5, reopensAt: next, nextAt: next } }]);
    await draw(d);
    expect(screen.getByRole("button", { name: copy.again })).toHaveAttribute("aria-disabled", "true");
    await press(copy.again);
    expect(d.run).not.toHaveBeenCalled();
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
  });

  // The in-panel ask is gone (H35): the description's one door before a first reading is now
  // the empty-state field (`deck-description-field.test.tsx`), with the pencil as its second.
  // The four tests that lived here covered that door and are retired with it.

  it("says a run failed even over a set retired by a commit", async () => {
    const failed = { ...okRun, id: "r2", status: "failed" as const, errorClass: "timeout" };
    await draw(deps([{ ...results, run: failed, retired: { from: 1, to: 2 } }]));
    expect(screen.getByTestId("tuning-failure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: deckTuningCopy.failure.retry })).toBeInTheDocument();
  });

  it("names when a credit comes back, not when the first counted one leaves", async () => {
    const first = new Date("2026-09-24T09:05:00Z");
    const back = new Date("2026-09-24T15:40:00Z");
    await draw(deps([{ ...fresh, allowance: { used: 6, limit: 5, reopensAt: back, nextAt: first } }]));
    expect(screen.getByText(creditLine(creditsCopy.spent(5, back)))).toBeInTheDocument();
  });

  it("retries a failed run over a kept set as an explicit anyway", async () => {
    const d = deps([{ ...results, run: { ...okRun, id: "r2", status: "failed", errorClass: "timeout" } }, results]);
    await draw(d);
    await press(deckTuningCopy.failure.retry);
    expect(screen.queryByTestId("tuning-unchanged")).not.toBeInTheDocument();
    expect(d.run).toHaveBeenCalledWith("d1", { anyway: true, runId: expect.any(String), notes: "" });
  });

  it("leaves the reading state with a refusal when the run itself rejects", async () => {
    const d = deps([fresh, fresh], {
      run: vi.fn(() => Promise.reject(new Error("network"))),
    });
    await draw(d);
    await press(copy.suggest);
    expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(deckTuningCopy.run.refused);
  });

  // A run the server persisted and a closing read that then fails are two different things: the
  // run itself is `ok`, but without this, `next` lands null, no failure is computed from it, and
  // the panel falls back to whatever `state` was BEFORE the press — the bare form, on a deck's
  // first run — with no chrome explaining why. The reader who waited through "taking longer than
  // expected" then sees the press silently undone.
  it("shows a refusal rather than silently reverting to the form when the closing read fails", async () => {
    const reads = [async () => fresh, () => Promise.reject(new Error("network"))];
    let n = 0;
    const d = deps([fresh], { read: vi.fn(() => reads[Math.min(n++, reads.length - 1)]()) });
    await draw(d);
    await press(copy.suggest);
    expect(screen.getByRole("alert")).toHaveTextContent(deckTuningCopy.run.refused);
  });

  it("shows the refusal and keeps the panel when the server refuses the run", async () => {
    const d = deps([fresh, fresh], { run: vi.fn(async () => ({ ok: false as const, message: "no" })) });
    await draw(d);
    await press(copy.suggest);
    expect(screen.getByRole("alert")).toHaveTextContent("no");
    expect(screen.getByText(copy.noGamesLead)).toBeInTheDocument();
  });
});

describe("manifestRows", () => {
  it("shows the page's own figures unticked before a run", () => {
    const f = { ...facts, gameCount: 9, noteCount: 2, marked: 8, fix: { key: "speed", hurt: 5 } };
    const rows = manifestRows(f, "go wide", null, readSteps(f, "go wide"));
    expect(rows.every((r) => r.kind !== "read" || !r.done)).toBe(true);
    expect(rows[0]).toMatchObject({ key: "games", count: "9 games" });
    expect(rows[1]).toMatchObject({ key: "notes", count: "on 2 of 9 games" });
  });

  it("says the games carry no marks when none does", () => {
    const f = { ...facts, gameCount: 4 };
    expect(manifestRows(f, null, null, readSteps(f, null))[0]).toMatchObject({ count: "4 games · no marks" });
  });

  it("ticks a row only once the stagger has added it to the ticked set", () => {
    const f = { ...facts, gameCount: 9 };
    const rows = manifestRows(f, null, new Set(["games"]), readSteps(f, null));
    expect(rows.find((r) => r.kind === "read" && r.key === "games")).toMatchObject({ done: true, count: null });
    expect(rows.find((r) => r.kind === "read" && r.key === "decklist")).toMatchObject({ done: false, count: null });
  });

  it("carries no secondary text on any running row, ticked or not — not even a games count", () => {
    const f = { ...facts, gameCount: 9, marked: 8, fix: { key: "speed", hurt: 5 } };
    const rows = manifestRows(f, null, new Set(["games", "decklist"]), readSteps(f, null));
    expect(rows.every((r) => r.kind !== "read" || r.count === null)).toBe(true);
  });

  it("draws the dashed games row, unread, when there are no games", () => {
    const rows = manifestRows(facts, null, null, readSteps(facts, null));
    expect(rows[0]).toEqual({ kind: "noGames", key: "games" });
    expect(rows.some((r) => r.kind === "read" && r.key === "notes")).toBe(false);
  });

  it("always includes a description row in the preview, dashed with its own link when there is none", () => {
    const rows = manifestRows(facts, null, null, readSteps(facts, null));
    const row = rows.find((r) => r.kind !== "writing" && r.key === "description");
    expect(row).toMatchObject({ kind: "absent", caption: deckDescriptionCopy.description.rowNone, actionLabel: deckDescriptionCopy.description.rowOpen });
  });

  it("shows the description row as an ordinary filled row once there is one", () => {
    const rows = manifestRows(facts, "go wide", null, readSteps(facts, "go wide"));
    const row = rows.find((r) => r.kind !== "writing" && r.key === "description");
    expect(row?.kind).toBe("read");
    expect(row && row.kind === "read" ? row.count : undefined).not.toBe(deckDescriptionCopy.description.rowNone);
  });

  it("runSteps adds limits and notes rows, only once a run is reading", () => {
    const preview = readSteps(facts, "go wide");
    const run = runSteps(facts, "go wide");
    expect(preview).not.toContain("limits");
    expect(preview).not.toContain("playerNotes");
    expect(run).toContain("limits");
    expect(run).toContain("playerNotes");
    expect(run.length).toBe(preview.length + 2);
  });
});

describe("TuningPanel: Locked (never cut)", () => {
  // Every card but the commander locked: the lead says so, the press is disabled, and the note says
  // no credit is used, in place of the credit line (the design's STATES row).
  it("draws the all-locked lead with the primary disabled and no credit spent", async () => {
    const d = deps([{ ...fresh, allLocked: "Kykar, Wind's Fury" }]);
    await draw(d);
    expect(screen.getByText(lockedCardsCopy.tuning.allLocked("Kykar, Wind's Fury"))).toBeInTheDocument();
    expect(screen.getByText(lockedCardsCopy.tuning.allLockedNote)).toBeInTheDocument();
    const primary = screen.getByRole("button", { name: copy.suggest });
    expect(primary).toHaveAttribute("aria-disabled", "true");
    await press(copy.suggest);
    expect(d.run).not.toHaveBeenCalled();
  });

  // Over an existing set, the sentence joins the note (the lead is the set's), and only the
  // credit line gives way: the press stays disabled.
  it("says why the press is disabled over an existing set too", async () => {
    await draw(deps([{ ...results, allLocked: "Kykar" }]));
    const sentence = lockedCardsCopy.tuning.allLocked("Kykar");
    expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.getByText(lockedCardsCopy.tuning.allLockedNote)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.again })).toHaveAttribute("aria-disabled", "true");
  });

  // F10: a run whose every suggestion cut a locked card says that, not ungrounded's three causes.
  it("names the lock when every suggestion cut a locked card", async () => {
    await draw(deps([{ ...fresh, run: { ...okRun, status: "failed", errorClass: "locked_only" } }]));
    expect(screen.getByText(lockedCardsCopy.tuning.lockedOnlyBody)).toBeInTheDocument();
    expect(screen.queryByText(deckTuningCopy.failure.ungrounded.body)).not.toBeInTheDocument();
    // And its note names the fix, not "log another game" (Hugh, 2026-09-25).
    expect(screen.getByText((t) => t.includes(lockedCardsCopy.tuning.lockedOnlyNote))).toBeInTheDocument();
    expect(screen.queryByText((t) => t.includes(deckTuningCopy.failure.ungrounded.note))).not.toBeInTheDocument();
  });

  // "Kept for this deck" (H35, PR 2): two keystrokes in one pause must reach the server as ONE
  // write carrying the latest value, never two unsequenced writes racing each other.
  it("debounces saveDeckLimits to one write per pause, carrying only the latest value", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      const input = screen.getByLabelText(deckDescriptionCopy.limits.capLabel);
      fireEvent.change(input, { target: { value: "1" } });
      fireEvent.change(input, { target: { value: "15" } });
      expect(saveDeckLimits).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledTimes(1);
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { capDollars: 15 });
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 2: each control submits ONLY the field it changed — a cap edit and an
  // owned-only edit in the same pause must merge into one request carrying both, never two
  // separate writes where the second could carry the first's stale value for the OTHER field.
  it("merges edits to different fields made within one pause into a single request", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledTimes(1);
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { capDollars: 15, ownedOnly: true });
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 2: a non-empty invalid cap must cancel its OWN pending save without
  // dropping a sibling field's edit queued in the same patch.
  it("cancels only the cap's own pending save when the draft goes invalid, keeping a sibling edit", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      const input = screen.getByLabelText(deckDescriptionCopy.limits.capLabel);
      fireEvent.change(input, { target: { value: "10000" } });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      fireEvent.change(input, { target: { value: "100001" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledTimes(1);
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true });
    } finally {
      vi.useRealTimers();
    }
  });

  // Hugh, 2026-10-12: "Cards to add" flipped back to "Any card" for a moment after its save. The
  // save answered and the panel's own re-read landed, but the page's `facts` prop had not yet
  // caught up, so clearing the dirty marker on the ack let the stale prop redraw the old choice.
  it("holds a saved choice until the page's facts catch up, never flipping back to the stale prop", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      const d = deps([fresh]);
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true, capDollars: 15 });
      // The save and its re-read have both landed; the prop is still the old one.
      expect(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn })).toHaveAttribute("aria-checked", "true");
      expect(screen.getByLabelText(deckDescriptionCopy.limits.capLabel)).toHaveValue("15");
      // The prop catches up: still the choice made.
      const caught: TuningFacts = { ...facts, limits: { capCents: 1500, sets: [], ownedOnly: true } };
      await act(async () => {
        utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={caught} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      expect(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn })).toHaveAttribute("aria-checked", "true");
      // And a LATER change from elsewhere (another tab) is followed again.
      const later: TuningFacts = { ...facts, limits: { capCents: null, sets: [], ownedOnly: false } };
      await act(async () => {
        utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={later} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      expect(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })).toHaveAttribute("aria-checked", "true");
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open pass: a revert queued behind a slower save must take "the page's value" when it
  // LEAVES, after the first save's revalidation, or that revalidation reads as a move from
  // elsewhere and releases the revert's hold at once.
  it("holds a revert queued behind an earlier save until the page reads the revert", async () => {
    vi.useFakeTimers();
    try {
      let resolveFirst!: (v: { ok: true }) => void;
      let resolveSecond!: (v: { ok: true }) => void;
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      (saveDeckLimits as ReturnType<typeof vi.fn>)
        .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
        .mockImplementationOnce(() => new Promise((resolve) => { resolveSecond = resolve; }));
      const d = deps([fresh]);
      let utils!: ReturnType<typeof render>;
      const draw = async (f: TuningFacts) => { await act(async () => { utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={f} onLogGame={vi.fn()} deps={d} printedInSets={[]} />); }); };
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      fireEvent.click(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny }));
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      // The first save answers and its revalidation lands; the revert's own save then leaves.
      await act(async () => { resolveFirst({ ok: true }); await vi.advanceTimersByTimeAsync(0); });
      await draw({ ...facts, limits: { capCents: null, sets: [], ownedOnly: true } });
      await act(async () => { resolveSecond({ ok: true }); await vi.advanceTimersByTimeAsync(0); });
      expect(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })).toHaveAttribute("aria-checked", "true");
      await draw({ ...facts, limits: { capCents: null, sets: [], ownedOnly: false } });
      expect(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })).toHaveAttribute("aria-checked", "true");
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 2: a REVERT while an earlier save for the same field is still in
  // flight must not be overwritten once that earlier save's response lands and revalidates the
  // page — an equality check against the old prop would wrongly call the revert "unedited".
  it("keeps a revert that lands while the first save for that field is still in flight", async () => {
    vi.useFakeTimers();
    try {
      let resolveFirst!: (v: { ok: true }) => void;
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockImplementationOnce(
        () => new Promise((resolve) => { resolveFirst = resolve; }),
      );
      const d = deps([fresh]);
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true });
      // The first save is now in flight (its promise unresolved). Revert before it lands.
      fireEvent.click(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny }));
      // A revalidation reflecting the FIRST save's value arrives, under a new object reference,
      // while the revert's own request has not even been scheduled yet.
      const revalidated: TuningFacts = { ...facts, limits: { capCents: null, sets: [], ownedOnly: true } };
      await act(async () => {
        utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={revalidated} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      // The revert must still read as chosen — not reverted back to "Only cards I own" by the
      // revalidation.
      expect(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })).toHaveAttribute("aria-checked", "true");
      resolveFirst({ ok: true });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 3: the round-2 fix only checked whether the field was still sitting
  // in the UNSENT `pendingLimits` patch — it missed a revert whose OWN send had already been
  // dispatched and was itself queued behind the first, slower send in `limitsChain`.
  it("keeps a revert through the WHOLE queue, not just the first send still in flight", async () => {
    vi.useFakeTimers();
    try {
      let resolveFirst!: (v: { ok: true }) => void;
      let resolveSecond!: (v: { ok: true }) => void;
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      (saveDeckLimits as ReturnType<typeof vi.fn>)
        .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
        .mockImplementationOnce(() => new Promise((resolve) => { resolveSecond = resolve; }));
      const d = deps([fresh]);
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn })); // true
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledTimes(1); // the first send, unresolved
      fireEvent.click(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })); // revert: false
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      // The revert's OWN send is now scheduled, but chained behind the first — not yet called.
      expect(saveDeckLimits).toHaveBeenCalledTimes(1);
      resolveFirst({ ok: true });
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      // The first settling released the chain — the revert's send has now actually dispatched.
      expect(saveDeckLimits).toHaveBeenCalledTimes(2);
      expect(saveDeckLimits).toHaveBeenLastCalledWith("d1", { ownedOnly: false });
      // A revalidation reflecting the FIRST save's value (true) arrives while the revert's own
      // send is still unresolved.
      const revalidated: TuningFacts = { ...facts, limits: { capCents: null, sets: [], ownedOnly: true } };
      await act(async () => {
        utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={revalidated} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      expect(screen.getByRole("radio", { name: deckDescriptionCopy.limits.ownAny })).toHaveAttribute("aria-checked", "true");
      resolveSecond({ ok: true });
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 2: a limit edited moments before the press must be flushed and its
  // fresh fingerprint read BEFORE the gate decides "unchanged" — the save's own 500ms debounce
  // must not let a press slip through on the pre-edit fingerprint.
  it("flushes a pending limit edit and reads fresh before evaluating the run gate", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      // The server's own read now answers "unchanged" (a successful prior run, stale:false),
      // reflecting the save that is about to land — press() must see THIS, not the stale
      // `fresh` the panel mounted with.
      const d = deps([fresh, { ...results, stale: false }]);
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      expect(saveDeckLimits).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.suggest }));
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true });
      // The gate read "unchanged" from the fresh read the flush forced, not from the stale
      // mount-time read — so the run never dispatched.
      expect(d.run).not.toHaveBeenCalled();
      expect(screen.getByText(deckTuningCopy.announce.unchanged)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  // Review round 3: `press` awaits a pending limit save (and a possible re-read) before it
  // reads the typed note, and the field stays editable through that whole wait — a plain
  // closure over `notes`, captured when the press STARTED, would send what was typed before
  // the wait rather than what is on screen when the wait ends.
  it("sends the note as it reads when the press finishes, not as it read when the press started", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      const d = deps([fresh, { ...results, stale: true }]);
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.suggest }));
        // Typed WHILE the limit save's 500ms debounce is still pending — before press() has
        // read anything.
        fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "typed during the wait" } });
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(d.run).toHaveBeenCalledWith("d1", { runId: expect.any(String), notes: "typed during the wait" });
    } finally {
      vi.useRealTimers();
    }
  });

  // pre-open review round 1: the sync-while-unedited check used to compare the whole `limits`
  // object by reference, so ANY revalidation (even one that hands back the same, still-unsaved
  // content under a new object) overwrote every field — including one mid-edit.
  it("keeps a field mid-edit when facts.limits re-renders with a new reference but the same content", async () => {
    const d = deps([fresh]);
    const utils = await (async () => {
      let out!: ReturnType<typeof render>;
      await act(async () => {
        out = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      return out;
    })();
    fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
    expect(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn })).toHaveAttribute("aria-checked", "true");
    const revalidated: TuningFacts = { ...facts, limits: { capCents: null, sets: [], ownedOnly: false } };
    await act(async () => {
      utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={revalidated} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
    });
    expect(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn })).toHaveAttribute("aria-checked", "true");
  });

  // pre-open review round 1: `saveLimits` used to `void` its call, discarding both an
  // `{ ok: false }` refusal and a rejection — the controls kept showing an unsaved value as if
  // it had landed.
  it("shows the limits save failure near the box rather than discarding it", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: false, message: "Nope." });
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(screen.getByText("Nope.")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  // pre-open review round 1: the fingerprint moves server-side on a successful limits save, so
  // a prior "unchanged" reading of this exact gate no longer applies — the panel must re-read
  // rather than wait for an unrelated navigation to revalidate the page.
  it("re-reads tuning state after a successful limits save", async () => {
    vi.useFakeTimers();
    try {
      const d = deps([fresh]);
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      expect(d.read).toHaveBeenCalledTimes(1);
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(d.read).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  // pre-open review round 1: switching tabs within the 500ms pause unmounted this panel and
  // cancelled its only pending save with no record of the choice.
  it("flushes a pending limits save on unmount instead of dropping it", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      expect(saveDeckLimits).not.toHaveBeenCalled();
      await act(async () => {
        utils.unmount();
        // The flush is serialized behind `limitsChain` (even an already-resolved chain costs one
        // microtask), so give it a tick to actually reach `saveDeckLimits`.
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { capDollars: 15 });
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 3: `flushLimitsNow` used to report only the LATEST chain link's own
  // result — a later, different-field send's success erased an EARLIER field's unresolved
  // failure, letting a press through on an unsaved cap.
  it("blocks the press over an earlier failed save even once a later, different field has since succeeded", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({ ok: false as const, message: "Nope." }));
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(screen.getByText("Nope.")).toBeInTheDocument();
      // A different field saves fine afterward.
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.suggest }));
        await vi.advanceTimersByTimeAsync(500);
      });
      // The cap's own failure is still unresolved — the run must not have started.
      expect(screen.getByText(deckDescriptionCopy.limits.refused)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 3: a second press during the flush-and-gate-check preamble (before
  // `reading` disables the button) used to start a SECOND `press`, racing `token`/`ownRun`
  // against the first.
  it("ignores a second press while the first is still preparing", async () => {
    vi.useFakeTimers();
    try {
      const d = deps([fresh, results]);
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      const button = screen.getByRole("button", { name: copy.suggest });
      // Fire two presses back to back, before the first's flush (empty, but still an await) has
      // had a chance to resolve.
      fireEvent.click(button);
      fireEvent.click(button);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(d.run).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 4 (previously missed): the sync block marked `facts.limits` as SEEN
  // even for a field it skipped applying because that field was dirty. Once the dirty marker
  // later cleared with no FURTHER prop change, nothing re-ran this block, so a newer server
  // value that had already arrived (and was correctly skipped then) was never applied.
  it("applies an already-seen-but-skipped authoritative value once the dirty marker clears, with no further prop change", async () => {
    vi.useFakeTimers();
    try {
      let resolveSave!: (v: { ok: true }) => void;
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockImplementationOnce(
        () => new Promise((resolve) => { resolveSave = resolve; }),
      );
      const d = deps([fresh]);
      let utils!: ReturnType<typeof render>;
      await act(async () => {
        utils = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "50" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(screen.getByLabelText(deckDescriptionCopy.limits.capLabel)).toHaveValue("50");
      // Another tab's write lands while this cap edit is still dirty — correctly skipped.
      const fromAnotherTab: TuningFacts = { ...facts, limits: { capCents: 7500, sets: [], ownedOnly: false } };
      await act(async () => {
        utils.rerender(<TuningPanel deckId="d1" permits={[3]} facts={fromAnotherTab} onLogGame={vi.fn()} deps={d} printedInSets={[]} />);
      });
      expect(screen.getByLabelText(deckDescriptionCopy.limits.capLabel)).toHaveValue("50");
      // This tab's own save acknowledges. No FURTHER prop change follows.
      resolveSave({ ok: true });
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByLabelText(deckDescriptionCopy.limits.capLabel)).toHaveValue("75");
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 4 (previously missed): cancelling an invalid cap draft removed it
  // from the pending patch, but left the field DIRTY — so nothing ever reconciled the display
  // back to the authoritative value, and the cancelled, never-saved draft sat there looking
  // saved indefinitely.
  it("redraws the authoritative cap once a draft that went invalid is cancelled", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      const withCap: TuningFacts = { ...facts, limits: { capCents: 2500, sets: [], ownedOnly: false } };
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={withCap} onLogGame={vi.fn()} deps={deps([fresh])} printedInSets={[]} />);
      });
      const input = screen.getByLabelText(deckDescriptionCopy.limits.capLabel);
      expect(input).toHaveValue("25");
      fireEvent.change(input, { target: { value: "15" } });
      fireEvent.change(input, { target: { value: "0" } });
      expect(saveDeckLimits).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      // Nothing saved — and the field reads the authoritative $25 again, not "15" sitting
      // unsaved-but-displayed.
      expect(saveDeckLimits).not.toHaveBeenCalled();
      expect(input).toHaveValue("25");
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 4 (previously missed): a save that succeeded but whose own re-read
  // failed left `stateRef` on the PRE-SAVE fingerprint — a gate check right after could read
  // "unchanged" from state the save had already retired.
  it("retries the gate's fresh read when the save's own re-read failed", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      let readCalls = 0;
      const read = vi.fn(async () => {
        readCalls += 1;
        // Call 1: the mount read. Call 2: the save's own re-read — fails. Call 3: press's retry.
        if (readCalls === 2) throw new Error("down");
        return readCalls === 1 ? fresh : { ...results, stale: false };
      });
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh], { read })} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.suggest }));
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true });
      expect(readCalls).toBeGreaterThanOrEqual(3);
      // The retried read answered "unchanged" (a successful prior run) — the run never started.
      expect(screen.getByText(deckTuningCopy.announce.unchanged)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  // Pre-open review round 5: the round-4 fix only retried the stale read when THIS press's own
  // flush had something pending or in flight — a press made AFTER the save and its failed
  // re-read had already settled saw `touched: false` and skipped the retry entirely, despite
  // the flag itself still being set.
  it("retries the stale read on a press made after the save and its failed re-read already settled", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockClear();
      let readCalls = 0;
      const read = vi.fn(async () => {
        readCalls += 1;
        // Call 1: the mount read. Call 2: the save's own re-read — fails. Call 3: the LATER
        // press's retry, made once the save has already fully settled.
        if (readCalls === 2) throw new Error("down");
        return readCalls === 1 ? fresh : { ...results, stale: false };
      });
      await act(async () => {
        render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh], { read })} printedInSets={[]} />);
      });
      fireEvent.click(screen.getByRole("radio", { name: helpMeChooseCopy.intake.poolOwn }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(saveDeckLimits).toHaveBeenCalledWith("d1", { ownedOnly: true });
      expect(readCalls).toBe(2); // mount + the save's own failed re-read; nothing pending now.
      // A LATER press, with nothing of its own to flush (`touched` will read false).
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.suggest }));
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(readCalls).toBe(3);
      expect(screen.getByText(deckTuningCopy.announce.unchanged)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("TuningPanel: Additional notes (H35, PR 3)", () => {
  it("mounts the field above the action row, hidden while reading", async () => {
    await draw(deps([fresh]));
    expect(screen.getByLabelText(deckDescriptionCopy.manifest.notes)).toBeInTheDocument();
  });

  // Hugh, 2026-10-29: the box takes Suggested changes' framed foot (the `[[ ]]` button, "tag a card", the counter).
  it("draws the framed foot Suggested changes uses: the tag button, its words and the counter", async () => {
    await draw(deps([fresh]));
    const frame = screen.getByLabelText(deckDescriptionCopy.manifest.notes).closest("[data-framed-box]") as HTMLElement;
    expect(frame).not.toBeNull();
    expect(within(frame).getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria })).toBeInTheDocument();
    expect(within(frame).getByText(TAG_A_CARD_WORDS)).toBeInTheDocument();
    expect(within(frame).getByText("0 / 500")).toBeInTheDocument();
  });

  it("keeps its visible label and the card-tag tip above the frame", async () => {
    await draw(deps([fresh]));
    const box = screen.getByLabelText(deckDescriptionCopy.manifest.notes);
    expect(document.querySelector(`label[for="${box.id}"]`)).toHaveTextContent(deckDescriptionCopy.manifest.notes);
    const tip = document.querySelector(`button[aria-describedby="${box.id}-info"]`);
    expect(tip).not.toBeNull();
    expect(box).toHaveAttribute("aria-describedby", `${box.id}-info`);
    const frame = document.querySelector("[data-framed-box]");
    const label = document.querySelector(`label[for="${box.id}"]`);
    expect(frame).not.toBeNull();
    expect(label!.compareDocumentPosition(frame!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tip!.compareDocumentPosition(frame!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // "Additional notes" (H35, PR 4b): the typed text rides into the run it starts.
  it("sends the typed note to deps.run", async () => {
    const d = deps([fresh, results]);
    await draw(d);
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "more removal" } });
    await press(copy.suggest);
    expect(d.run).toHaveBeenCalledWith("d1", { runId: expect.any(String), notes: "more removal" });
  });

  it("clears the note once a successful run lands", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const d = deps([fresh, results]);
      await draw(d);
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "more removal" } });
      await press(copy.suggest);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(runSteps(facts, "go wide").length * 350);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByLabelText(deckDescriptionCopy.manifest.notes)).toHaveValue("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a typed note over a run that fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const d = deps([fresh, fresh], { run: vi.fn(async () => ({ ok: false as const, message: "no" })) });
      await draw(d);
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "more removal" } });
      await press(copy.suggest);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(runSteps(facts, "go wide").length * 350);
        await Promise.resolve();
      });
      expect(screen.getByLabelText(deckDescriptionCopy.manifest.notes)).toHaveValue("more removal");
    } finally {
      vi.useRealTimers();
    }
  });

  // Copilot review: `runTuning` answers `{ ok: true }` for a run it PERSISTED even when the run
  // itself failed (upstream_busy, locked_only, ungrounded, ...) — `result.ok` alone is never
  // proof a set of suggestions landed.
  it("keeps the note over a run the server accepted but that itself came back failed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const failed: TuningState = { ...fresh, run: { ...okRun, status: "failed", errorClass: "timeout" } };
      const d = deps([fresh, failed], { run: vi.fn(async () => ({ ok: true as const })) });
      await draw(d);
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.manifest.notes), { target: { value: "more removal" } });
      await press(copy.suggest);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(runSteps(facts, "go wide").length * 350);
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByLabelText(deckDescriptionCopy.manifest.notes)).toHaveValue("more removal");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("TuningPanel: Describing in place (H35, PR 3)", () => {
  const noDescription: TuningFacts = { ...facts, intent: null };

  it("opens the editor from the dashed description row's link, and Cancel reverts it", async () => {
    await draw(deps([fresh]), noDescription);
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(deckDescriptionCopy.description.label)).toBeNull();
    expect(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen })).toBeInTheDocument();
  });

  it("draws the editor in a tag-a-card foot, the accent edge at rest, and a 72 floor", async () => {
    await draw(deps([fresh]), noDescription);
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    const field = screen.getByLabelText(deckDescriptionCopy.description.label);
    expect(field).not.toHaveAttribute("aria-label");
    expect((field as HTMLElement).style.minHeight).toBe("72px");
    const frame = field.closest("[data-framed-box]") as HTMLElement;
    // Scoped to the editor's own frame: the Additional notes box draws the same foot beside it.
    expect(within(frame).getByText(TAG_A_CARD_WORDS)).toBeInTheDocument();
    expect(within(frame).getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria })).toBeInTheDocument();
    expect(frame.className).toContain("border-[color:var(--accent)]");
  });

  it("grows the editor with its words past the 72 floor, as the empty state's field does", async () => {
    const tall = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockReturnValue(110);
    try {
      await draw(deps([fresh]), noDescription);
      fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
      const field = screen.getByLabelText(deckDescriptionCopy.description.label) as HTMLTextAreaElement;
      expect(field.style.height).toBe("110px");
      expect(field.className.split(/\s+/)).toContain("overflow-hidden");
    } finally {
      tall.mockRestore();
    }
  });

  it("Escape also reverts the editor to the dashed row", async () => {
    await draw(deps([fresh]), noDescription);
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.keyDown(screen.getByLabelText(deckDescriptionCopy.description.label), { key: "Escape" });
    expect(screen.queryByLabelText(deckDescriptionCopy.description.label)).toBeNull();
  });

  // Copilot review: Escape cancels an IME composition candidate first — it must not also
  // discard the open editor in the same keystroke.
  it("ignores Escape while an IME composition is active", async () => {
    await draw(deps([fresh]), noDescription);
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.keyDown(screen.getByLabelText(deckDescriptionCopy.description.label), { key: "Escape", isComposing: true });
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toBeInTheDocument();
  });

  it("saves a tagged description as its body, and the row fills", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    await act(async () => {
      render(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Rocks: [[Sol" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: /Sol Ring/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(onSaveDescription).toHaveBeenCalledWith("Rocks: [[c0ffee00-0000-4000-8000-000000000001|Sol Ring]] ");
    expect(screen.queryByText(deckDescriptionCopy.description.rowNone)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(deckDescriptionCopy.announce.descriptionSaved);
  });

  it("saves through onSaveDescription and shows the row filled, with an announcement", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    await act(async () => {
      render(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Go wide, win late." } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(onSaveDescription).toHaveBeenCalledWith("Go wide, win late.");
    expect(screen.queryByLabelText(deckDescriptionCopy.description.label)).toBeNull();
    expect(screen.queryByText(deckDescriptionCopy.description.rowNone)).toBeNull();
    expect(screen.queryByRole("button", { name: deckDescriptionCopy.description.rowOpen })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(deckDescriptionCopy.announce.descriptionSaved);
  });

  // Copilot review round 2: a REJECTED promise (a network/transport failure, not a `{ok:false}`
  // answer) must not escape as an unhandled rejection — it gets the same refusal copy.
  it("shows the refusal rather than an unhandled rejection when the save itself rejects", async () => {
    const onSaveDescription = vi.fn(() => Promise.reject(new Error("network")));
    await act(async () => {
      render(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(screen.getByText(deckDescriptionCopy.description.refused)).toBeInTheDocument();
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toBeInTheDocument();
  });

  it("shows the refusal and keeps the editor open when the save fails", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: false as const, message: "Nope." }));
    await act(async () => {
      render(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(screen.getByText("Nope.")).toBeInTheDocument();
    expect(screen.getByLabelText(deckDescriptionCopy.description.label)).toBeInTheDocument();
  });

  // Copilot review round 2: the optimistic state must be NORMALIZED the same way `saveIntent`
  // stores it (trimmed) — comparing the raw draft against the server's normalized `facts.intent`
  // would never match, blocking a LATER external edit (the header pencil) from ever syncing in.
  it("normalizes the saved draft so a later external edit still syncs in", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    let utils!: ReturnType<typeof render>;
    await act(async () => {
      utils = render(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "  Go wide.  " } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(onSaveDescription).toHaveBeenCalledWith("  Go wide.  ");
    expect(screen.queryByRole("button", { name: deckDescriptionCopy.description.rowOpen })).toBeNull();
    // The server's own revalidation echoes back the TRIMMED value it actually stored.
    await act(async () => {
      utils.rerender(
        <TuningPanel deckId="d1" permits={[3]} facts={{ ...noDescription, intent: "Go wide." }} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    // A LATER external edit (the header pencil clearing it) now syncs in, proving the earlier
    // optimistic value was released rather than permanently blocking this sync.
    await act(async () => {
      utils.rerender(
        <TuningPanel deckId="d1" permits={[3]} facts={noDescription} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />,
      );
    });
    expect(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen })).toBeInTheDocument();
  });

  // Card tags: the draft is a body (`[[id|Name]]`) and the server stores the name, so the optimistic value is the
  // DRAWN text. Normalizing the raw body would never match the plain value the revalidation brings back.
  it("releases a tagged draft's optimistic value when the revalidation brings its plain name", async () => {
    const onSaveDescription = vi.fn(async () => ({ ok: true as const }));
    let utils!: ReturnType<typeof render>;
    const panel = (facts: typeof noDescription) => (
      <TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={deps([fresh])} onSaveDescription={onSaveDescription} />
    );
    await act(async () => { utils = render(panel(noDescription)); });
    fireEvent.click(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen }));
    fireEvent.change(screen.getByLabelText(deckDescriptionCopy.description.label), { target: { value: "Rocks: [[Sol" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: /Sol Ring/ }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
    await act(async () => { utils.rerender(panel({ ...noDescription, intent: "Rocks: Sol Ring" })); });
    await act(async () => { utils.rerender(panel(noDescription)); });
    expect(screen.getByRole("button", { name: deckDescriptionCopy.description.rowOpen })).toBeInTheDocument();
  });

  describe("the two lists", () => {
    const line = (over: Partial<LineItem>): LineItem => ({
      side: "add", id: "l1", cardOracleId: "a", cardName: "Three Visits", cardTypeLine: "Sorcery", cardImageUri: null,
      rationale: "Why add.", rationaleShort: "Why.", evidence: [{ kind: "decklist", value: "4 of 99 draw" }],
      position: 0, verdict: "pending", owned: true, ownedQuantity: 1, availability: null, price: null,
      bracketAfter: null, applies: true, inDeck: false, locked: false, ...over,
    });
    const a1 = line({ id: "a1", cardName: "Three Visits" });
    const a2 = line({ id: "a2", cardName: "Nature's Lore", cardOracleId: "a2" });
    const c1 = line({ id: "c1", side: "cut", cardName: "Rampant Growth", cardOracleId: "c1", inDeck: true, rationale: "Why cut." });
    const withLines = (items: LineItem[], over: Partial<TuningState> = {}): TuningState => ({ ...results, gameCount: 5, items, ...over });

    it("draws Additions and Cuts with the count, and the tally from the deck size", async () => {
      await draw(deps([withLines([a1, a2, c1])]));
      expect(screen.getByRole("region", { name: copy_lists.additions })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: copy_lists.cuts })).toBeInTheDocument();
      expect(screen.getByText(copy_lists.count(2, 1))).toBeInTheDocument();
      expect(screen.getByText(copy_lists.tally(2, 1, 100, 99))).toBeInTheDocument();
      expect(screen.getByText(copy_lists.resultsLead)).toBeInTheDocument();
      expect(screen.queryByText("Swap Rampant Growth for Three Visits")).toBeNull();
    });

    it("says stays at N when the open lines balance", async () => {
      await draw(deps([withLines([a1, c1])]));
      expect(screen.getByText(copy_lists.tally(1, 1, 99, 99))).toBeInTheDocument();
    });

    it("applies every open line in order on Apply all, then reads once", async () => {
      const order: string[] = [];
      const apply = vi.fn(async (id: string) => { order.push(id); return { ok: true as const }; });
      const d = deps([withLines([a1, a2, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      await draw(d);
      const reads = (d.read as ReturnType<typeof vi.fn>).mock.calls.length;
      await press(copy_lists.applyAll);
      expect(order).toEqual(["a1", "a2", "c1"]);
      expect((d.read as ReturnType<typeof vi.fn>).mock.calls.length).toBe(reads + 1);
    });

    it("keeps every line's buttons disabled until the re-read after Apply all lands", async () => {
      const apply = vi.fn(async () => ({ ok: true as const }));
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => { release = r; });
      const base = deps([withLines([a1, a2, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      let calls = 0;
      const d = { ...base, read: vi.fn(async () => { calls += 1; if (calls > 1) await gate; return withLines([a1, a2, c1]); }) };
      await draw(d);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: copy_lists.applyAll })); });
      // The read is still pending: a line's own Reject is disabled, so it cannot race the bulk apply.
      expect(screen.getAllByRole("button", { name: copy_lists.reject })[0]).toBeDisabled();
      await act(async () => { release(); });
      expect(screen.getAllByRole("button", { name: copy_lists.reject })[0]).not.toBeDisabled();
    });

    it("re-reads after a bulk press refused on its first row, so the stale row is replaced", async () => {
      const apply = vi.fn(async () => ({ ok: false as const, message: "Refused." }));
      const d = deps([withLines([a1, a2, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      await draw(d);
      const reads = (d.read as ReturnType<typeof vi.fn>).mock.calls.length;
      await press(copy_lists.applyAll);
      expect((d.read as ReturnType<typeof vi.fn>).mock.calls.length).toBe(reads + 1);
    });

    it("flips a line at once, and holds its own control through the re-read after the press", async () => {
      const apply = vi.fn(async () => ({ ok: true as const }));
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => { release = r; });
      const base = deps([withLines([a1, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      let calls = 0;
      const d = { ...base, read: vi.fn(async () => { calls += 1; if (calls > 1) await gate; return withLines([a1, c1]); }) };
      await draw(d);
      await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: copy_lists.reject })[0]); });
      expect(screen.getByRole("button", { name: copy_lists.showAgain })).toBeDisabled();
      await act(async () => { release(); });
      // The re-read landed and still reads the line as open (the fixture never moves): it is the server's again.
      expect(screen.getAllByRole("button", { name: copy_lists.reject })[0]).not.toBeDisabled();
    });

    it("never lets an older re-read land over a newer one when two lines are answered together", async () => {
      const apply = vi.fn(async () => ({ ok: true as const }));
      const d = deps([withLines([a1, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      await draw(d);
      const reads: Array<(p: ReturnType<typeof withLines>) => void> = [];
      vi.mocked(d.read).mockImplementation(() => new Promise((r) => { reads.push(r); }));
      await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: copy_lists.reject })[0]); });
      await waitFor(() => expect(reads).toHaveLength(1));
      await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: copy_lists.reject })[0]); });
      await waitFor(() => expect(reads).toHaveLength(2));
      // The newer read lands first, with both lines rejected; the older one lands last, from before.
      await act(async () => { reads[1](withLines([{ ...a1, verdict: "dismissed" }, { ...c1, verdict: "dismissed" }])); });
      await act(async () => { reads[0](withLines([a1, c1])); });
      expect(screen.getAllByRole("button", { name: copy_lists.showAgain })).toHaveLength(2);
      expect(screen.queryAllByRole("button", { name: copy_lists.reject })).toHaveLength(0);
    });

    it("stops at the first refusal and shows it", async () => {
      const apply = vi.fn(async (id: string) => (id === "a2" ? { ok: false as const, message: "Refused." } : { ok: true as const }));
      const d = deps([withLines([a1, a2, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      await draw(d);
      await press(copy_lists.applyAll);
      expect(apply).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Refused.")).toBeInTheDocument();
    });

    it("reads Apply the rest once something is answered, and skips the answered", async () => {
      const apply = vi.fn(async () => ({ ok: true as const }));
      const d = deps([withLines([{ ...a1, verdict: "dismissed" }, a2, c1])], { card: { apply, undo: apply, reject: apply, restore: apply } });
      await draw(d);
      expect(screen.queryByRole("button", { name: copy_lists.applyAll })).toBeNull();
      expect(screen.getByText(copy_lists.tally(1, 1, 99, 99))).toBeInTheDocument();
      await press(copy_lists.applyRest);
      expect(apply.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["a2", "c1"]);
      // The announcement counts the whole set: two applied of three, one rejected earlier.
      expect(screen.getAllByText(copy_lists.tallyOf(2, 3, 1)).length).toBeGreaterThan(0);
    });

    it("hides Apply all when nothing is open", async () => {
      await draw(deps([withLines([{ ...a1, verdict: "accepted" }, { ...c1, verdict: "dismissed" }])]));
      expect(screen.queryByRole("button", { name: copy_lists.applyAll })).toBeNull();
      expect(screen.queryByRole("button", { name: copy_lists.applyRest })).toBeNull();
      expect(screen.getByText(copy_lists.allDoneLead(1, 1))).toBeInTheDocument();
    });

    it("draws a quiet line for an empty list", async () => {
      await draw(deps([withLines([a1])]));
      expect(screen.getByText(copy_lists.emptyCuts)).toBeInTheDocument();
      expect(screen.queryByText(copy_lists.emptyAdditions)).toBeNull();
    });

    it("keeps drawing an older pair through the swap card", async () => {
      await draw(deps([{ ...results, gameCount: 5 }]));
      expect(screen.getByRole("article", { name: deckTuningCopy.card.swap("Divination", "Rhystic Study") })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: copy_lists.additions })).toBeNull();
    });

    it("announces the lists after a run", async () => {
      const run = vi.fn(async () => ({ ok: true as const }));
      const d = deps([fresh, withLines([a1, a2, c1])], { run });
      await draw(d);
      await press(copy.suggest);
      expect(screen.getByText(deckTuningCopy.announce.readyLists(2, 1))).toBeInTheDocument();
    });
  });
});


// The deck visit (`lib/decks/visit`, Hugh 2026-10-11): a set stays for the visit, and the next
// visit opens on the offer. Each test resets the visit WITHOUT the file's seed, so the first read
// records whatever is stored as a prior visit's.
describe("TuningPanel: a visit to the deck", () => {
  const D1 = "11111111-1111-4111-8111-111111111111";
  const later = new Date("2026-10-11T12:00:00Z");
  const newSet: TuningState = { ...results, run: { ...okRun, id: "r2", createdAt: later }, lastOkAt: later };
  const drawOn = async (d: TuningDeps, freshEachVisit = true) => {
    await act(async () => {
      render(<TuningPanel deckId={D1} permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} freshEachVisit={freshEachVisit} />);
    });
  };
  beforeEach(() => {
    resetDeckVisitForTests();
    noteDeckRoute(`/decks/${D1}`);
  });

  it("opens on the offer over a set stored by a previous visit", async () => {
    await drawOn(deps([results]));
    expect(screen.queryByText("Rhystic Study")).toBeNull();
    expect(screen.getByText(copy.noGamesLead)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.suggest })).toBeInTheDocument();
  });

  it("on its own, outside the hub (no History to reach it from), still shows the stored set", async () => {
    await drawOn(deps([results]), false);
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
  });

  it("hides a previous visit's failed run too", async () => {
    await drawOn(deps([{ ...results, run: { ...okRun, id: "r2", status: "failed", errorClass: "timeout" } }]));
    expect(screen.queryByTestId("tuning-failure")).toBeNull();
    expect(screen.getByRole("button", { name: copy.suggest })).toBeInTheDocument();
  });

  it("a press over a hidden set that is still current runs anew, past the unchanged gate", async () => {
    const d = deps([results, newSet]);
    await drawOn(d);
    await press(copy.suggest);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalledWith(D1, { anyway: true, runId: expect.any(String), notes: "" });
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
  });

  it("a second press on this visit's own unchanged set still draws the unchanged note", async () => {
    const d = deps([results, newSet]);
    await drawOn(d);
    await press(copy.suggest);
    expect(d.run).toHaveBeenCalledTimes(1);
    await press(copy.again);
    expect(screen.getByTestId("tuning-unchanged")).toBeInTheDocument();
    expect(d.run).toHaveBeenCalledTimes(1);
  });

  it("a run already going when the visit began shows as running, and its set when it finishes", async () => {
    vi.useFakeTimers();
    try {
      const pending: TuningState = { ...results, run: { ...okRun, id: "r2", status: "pending", createdAt: new Date() } };
      await drawOn(deps([pending, newSet]));
      expect(screen.getByText(copy.loadingHeading)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(screen.queryByText(copy.loadingHeading)).toBeNull();
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a set from this visit survives a remount within it, and a new visit opens on the offer", async () => {
    await drawOn(deps([fresh, newSet]));
    await press(copy.suggest);
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    cleanup();
    // A tab switch and a sub-page, then back: the same visit.
    noteDeckRoute(`/decks/${D1}/changes`);
    noteDeckRoute(`/decks/${D1}`);
    await drawOn(deps([newSet]));
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    cleanup();
    // Away and back: a new visit.
    noteDeckRoute("/collection");
    noteDeckRoute(`/decks/${D1}`);
    await drawOn(deps([newSet]));
    expect(screen.queryByText("Rhystic Study")).toBeNull();
    expect(screen.getByRole("button", { name: copy.suggest })).toBeInTheDocument();
  });
});

describe("TuningPanel: a past run History reopened (re-review)", () => {
  const D1 = "11111111-1111-4111-8111-111111111111";
  const RUN = "33333333-3333-4333-8333-333333333333";
  // Stored by a previous visit, and retired by a commit since: the ordinary panel hides both.
  const reviewed: TuningState = { ...results, retired: { from: 3, to: 4 }, review: { runId: RUN, at } };
  const drawReview = async (d: TuningDeps, leave = vi.fn()) => {
    await act(async () => {
      render(
        <ReviewRunProvider value={{ tool: "suggested", runId: RUN, leave }}>
          <TuningPanel deckId={D1} permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} freshEachVisit />
        </ReviewRunProvider>,
      );
    });
    return leave;
  };
  beforeEach(() => {
    resetDeckVisitForTests();
    noteDeckRoute(`/decks/${D1}`);
  });

  it("reads the named run and draws its set, over a prior visit and a commit since", async () => {
    const d = deps([reviewed]);
    await drawReview(d);
    expect(d.read).toHaveBeenCalledWith(D1, RUN);
    expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    expect(screen.queryByText(copy.retiredLead(3, 4))).toBeNull();
  });

  it("draws the reopened run over a newer run that is pending or failed", async () => {
    for (const status of ["pending", "failed"] as const) {
      await drawReview(deps([{ ...reviewed, run: { ...okRun, id: "r9", status, errorClass: status === "failed" ? "upstream_busy" : null } }]));
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
      expect(screen.queryByText(copy.loadingHeading)).toBeNull();
      // Not the newer run's failure: the press stays Suggest again, never Try again.
      expect(screen.queryByRole("button", { name: deckTuningCopy.failure.retry })).toBeNull();
      cleanup();
    }
  });

  it("says the reopened run did not load when its read fails, under its own heading", async () => {
    await drawReview(deps([], { read: vi.fn(async () => { throw new Error("down"); }) }));
    expect(screen.getByRole("heading", { name: copy.heading })).toBeInTheDocument();
    expect(screen.getByText(tuningHubCopy.history.pastFailed)).toBeInTheDocument();
  });

  it("records no visit baseline from the reopened run: the next ordinary read does", async () => {
    await drawReview(deps([reviewed]));
    expect(visitBaseline(D1, "suggested", { okKey: "ordinary", runId: null }).okKey).toBe("ordinary");
  });

  it("draws a swap the deck has moved past as no longer applying", async () => {
    await drawReview(deps([{ ...reviewed, items: [{ ...item, applies: false, cutInDeck: false }] }]));
    expect(screen.getByText(deckTuningCopy.card.noLongerApplies)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: deckTuningCopy.card.apply })).toBeNull();
  });

  it("a press refused before any run starts (an unsaved limit) stays on the reopened run", async () => {
    vi.useFakeTimers();
    try {
      (saveDeckLimits as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => ({ ok: false as const, message: "Nope." }));
      const d = deps([reviewed]);
      const leave = await drawReview(d);
      fireEvent.change(screen.getByLabelText(deckDescriptionCopy.limits.capLabel), { target: { value: "15" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.again }));
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(screen.getByText(deckDescriptionCopy.limits.refused)).toBeInTheDocument();
      expect(leave).not.toHaveBeenCalled();
      expect(d.run).not.toHaveBeenCalled();
      expect(screen.getByText("Rhystic Study")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a new run pressed from it leaves the review: the hub is told, and the panel reads its newest run", async () => {
    const d = deps([reviewed, { ...results, review: null }]);
    const leave = await drawReview(d);
    await press(copy.again);
    expect(leave).toHaveBeenCalledTimes(1);
    expect(d.read).toHaveBeenLastCalledWith(D1, null);
  });
});

describe("the strategy focus in Suggested changes", () => {
  const focused: TuningFacts = { ...facts, focus: "tokens" };

  it("reads the deck's focus as one accent row before what you own, and not without one", () => {
    const rows = manifestRows(focused, "go wide", null, readSteps(focused, "go wide"));
    const keys = rows.flatMap((r) => (r.kind === "read" ? [r.key] : []));
    expect(keys.slice(-2)).toEqual(["focus", "collection"]);
    expect(rows.find((r) => r.kind === "read" && r.key === "focus")).toMatchObject({ label: deckTuningCopy.manifest.focus, count: "Tokens", accent: true });
    expect(readSteps(facts, "go wide")).not.toContain("focus");
  });

  it("adds one lead sentence before a run, aimed at the focus", async () => {
    render(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={deps([fresh])} />);
    expect(await screen.findByText((t) => t.includes(copy.focusLead("Tokens")))).toBeInTheDocument();
  });

  it("names the run's own focus in its read-from line, whatever the deck's focus is now", async () => {
    const aimed = { ...results, itemsValidationReport: { askedCount: 8, survivedCount: 8, keptCount: 5, focus: "lifegain" } };
    render(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={deps([aimed])} />);
    expect(await screen.findByText((t) => t.includes(deckTuningCopy.manifest.readFocus("Life gain")))).toBeInTheDocument();
  });

  it("re-reads its gate when the focus the server holds moves", async () => {
    const d = deps([fresh]);
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await waitFor(() => expect(d.read).toHaveBeenCalled());
    const before = (d.read as ReturnType<typeof vi.fn>).mock.calls.length;
    rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    await waitFor(() => expect((d.read as ReturnType<typeof vi.fn>).mock.calls.length).toBe(before + 1));
  });

  // Review round 1: a focus change is new input, as a limits save is, so it retires an "unchanged"
  // reading, retries a refresh that did not land before the next press, and is never overwritten
  // by the panel's own older first read.
  const moved: TuningState = { ...results, stale: true };

  it("clears the unchanged state when the focus moves", async () => {
    const d = deps([results, moved]);
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await screen.findByRole("button", { name: copy.again });
    await press(copy.again);
    expect(screen.getByTestId("tuning-unchanged")).toBeInTheDocument();
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect(screen.queryByTestId("tuning-unchanged")).toBeNull());
  });

  it("re-reads before judging a press when the focus refresh failed", async () => {
    let call = 0;
    const read = vi.fn(async () => {
      call += 1;
      if (call === 1) return results;
      if (call === 2) throw new Error("dropped");
      return moved;
    });
    const d = deps([results], { read });
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await screen.findByRole("button", { name: copy.again });
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await press(copy.again);
    expect(read.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalled();
  });

  it("does not let its first read, landing last, overwrite a focus refresh", async () => {
    let releaseFirst: (s: TuningState) => void = () => {};
    let call = 0;
    const read = vi.fn(() => {
      call += 1;
      if (call === 1) return new Promise<TuningState>((resolve) => { releaseFirst = resolve; });
      return Promise.resolve(moved);
    });
    const d = deps([results], { read });
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await act(async () => {
      releaseFirst(results);
    });
    await press(copy.again);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalled();
  });

  // Review round 2: the first read is kept when the newer refresh fails, and a press made while the
  // refresh is still out re-reads rather than judging the snapshot from before the focus moved.
  it("draws its first read when the newer focus refresh failed, and re-reads before a press", async () => {
    let releaseFirst: (s: TuningState) => void = () => {};
    let call = 0;
    const read = vi.fn(() => {
      call += 1;
      if (call === 1) return new Promise<TuningState>((resolve) => { releaseFirst = resolve; });
      if (call === 2) return Promise.reject(new Error("dropped"));
      return Promise.resolve(moved);
    });
    const d = deps([results], { read });
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await act(async () => {
      releaseFirst(results);
    });
    await screen.findByRole("button", { name: copy.again });
    await press(copy.again);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalled();
    // The press's own re-read (the third) came before the run it started.
    expect(read.mock.invocationCallOrder[2]).toBeLessThan((d.run as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]);
  });

  it("re-reads a press made while the focus refresh is still out", async () => {
    let call = 0;
    const read = vi.fn(() => {
      call += 1;
      if (call === 1) return Promise.resolve(results);
      if (call === 2) return new Promise<TuningState>(() => {});
      return Promise.resolve(moved);
    });
    const d = deps([results], { read });
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={facts} onLogGame={vi.fn()} deps={d} />);
    await screen.findByRole("button", { name: copy.again });
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={focused} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await press(copy.again);
    expect(screen.queryByTestId("tuning-unchanged")).toBeNull();
    expect(d.run).toHaveBeenCalled();
    // The press's own re-read (the third) came before the run it started.
    expect(read.mock.invocationCallOrder[2]).toBeLessThan((d.run as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]);
  });

  // Review round 3: a focus write that settles back onto the value already shown (A, B, A) still re-reads the gate.
  it("re-reads when the focus settles again on the same value", async () => {
    const d = deps([results, moved]);
    const at = (revision: number) => ({ ...focused, focusRevision: revision });
    const { rerender } = render(<TuningPanel deckId="d1" permits={[3]} facts={at(1)} onLogGame={vi.fn()} deps={d} />);
    await screen.findByRole("button", { name: copy.again });
    const before = (d.read as ReturnType<typeof vi.fn>).mock.calls.length;
    await act(async () => {
      rerender(<TuningPanel deckId="d1" permits={[3]} facts={at(2)} onLogGame={vi.fn()} deps={d} />);
    });
    await waitFor(() => expect((d.read as ReturnType<typeof vi.fn>).mock.calls.length).toBe(before + 1));
  });
});

// The read-from line names what the shown run read. A v2 run's own Apply moves the list and marks the result stale, so the
// line reads the run's own record (its restrictions, `hadDescription`), not the live deck, or it dropped "your
// description · your limits" the moment the set went in.
describe("runReads", () => {
  const limits = { capCents: 200, sets: [], ownedOnly: false };
  const v2Report = (extra: Record<string, unknown> = {}) => ({
    askedCount: 0, survivedCount: 0, keptCount: 0, ...extra,
    v2: { requestHash: "h", restrictions: limits, in: { add: true, cut: true }, refilling: { add: false, cut: false } },
  });
  it("keeps a v2 run's description and limits over a stale result", () => {
    expect(runReads({ stale: true, itemsValidationReport: v2Report({ hadDescription: true }) }, { intent: "Go wide", limits }))
      .toEqual({ description: true, limits: true });
  });
  it("says only what the run itself read, whatever the deck holds now", () => {
    const none = { capCents: null, sets: [], ownedOnly: false };
    expect(runReads(
      { stale: false, itemsValidationReport: { ...v2Report({ hadDescription: false }), v2: { ...v2Report().v2, restrictions: none } } },
      { intent: "Go wide", limits },
    )).toEqual({ description: false, limits: false });
  });
  it("falls back to the live deck over a fresh result only, with no record of its own", () => {
    const own = { askedCount: 0, survivedCount: 0, keptCount: 0 };
    expect(runReads({ stale: false, itemsValidationReport: own }, { intent: "Go wide", limits })).toEqual({ description: true, limits: true });
    expect(runReads({ stale: true, itemsValidationReport: own }, { intent: "Go wide", limits })).toEqual({ description: false, limits: false });
  });
});
