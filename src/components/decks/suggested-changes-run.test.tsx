import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pullCardFromDeck } from "../../app/decks/actions";
import { cardFactName, cardMarkCopy } from "../../lib/copy/card-mark";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { DECK_GROUPING_ARIA, DECK_GROUPING_KEY, DECK_GROUPING_LABELS } from "../../lib/copy/deck-sort";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import type { LineItem, TuningLive, V2Ask } from "../../lib/tuning/state";
import type { ValidationReport } from "../../lib/tuning/validate";
import { WHY_MIN_N } from "../../lib/tuning/v2/results";
import type { V2Why } from "../../lib/tuning/v2/why";
import { v2Line } from "../../lib/tuning/v2/results-fixture";
import { maybeCopy } from "../../lib/copy/maybe";
import { DeckMaybeProvider } from "./deck-maybe-context";
import { afterStaged, NEW_MARK_MS, SLOW_NOTE_MS, SuggestedChangesRun, type SuggestionSetActions } from "./suggested-changes-run";
import { historyDay } from "./tuning-history";

const openCard = vi.hoisted(() => vi.fn());
vi.mock("../cards/card-detail-provider", async (importActual) => (await import("../../test/card-detail-mock")).withSplitHooks({
  // The rest of the module as shipped: the confirmation's Pull (Small items 4, item 2) names the row's card trigger.
  ...(await importActual<typeof import("../cards/card-detail-provider")>()),
  useCardDetail: () => ({ open: openCard, registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  useCardIntent: () => ({}),
  // The source picker's phone sheet names its card with this trigger, which reads the provider itself: a plain button
  // with the shipped name stands in, as no provider is mounted here.
  CardDetailTrigger: ({ name, ariaLabel, children }: { name: string; ariaLabel?: string; children?: React.ReactNode }) => (
    <button type="button" aria-label={ariaLabel ?? `View details for ${name}`}>{children ?? name}</button>
  ),
}));
vi.mock("../cards/card-detail-context", async (importActual) => (await import("../../test/card-detail-mock")).withSplitHooks({
  // The rest of the module as shipped: the confirmation's Pull (Small items 4, item 2) names the row's card trigger.
  ...(await importActual<typeof import("../cards/card-detail-context")>()),
  useCardDetail: () => ({ open: openCard, registerSheet: () => () => {}, openOracleId: null, revealing: false }),
  useCardIntent: () => ({}),
  // The source picker's phone sheet names its card with this trigger, which reads the provider itself: a plain button
  // with the shipped name stands in, as no provider is mounted here.
  CardDetailTrigger: ({ name, ariaLabel, children }: { name: string; ariaLabel?: string; children?: React.ReactNode }) => (
    <button type="button" aria-label={ariaLabel ?? `View details for ${name}`}>{children ?? name}</button>
  ),
}));
vi.mock("../../app/decks/actions", () => ({ pullCardFromDeck: vi.fn() }));
const maybeStub = vi.hoisted(() => ({ park: vi.fn(), out: vi.fn(), unpark: vi.fn(), promote: vi.fn(), undo: vi.fn() }));
vi.mock("../../app/decks/maybe-actions", () => ({
  parkCard: maybeStub.park, sendCardOut: maybeStub.out, unparkCard: maybeStub.unpark, promoteMaybeCard: maybeStub.promote, undoMaybeMove: maybeStub.undo,
}));
// A why side line's card link (`CardName`) reads the provider through this trigger: a plain button with the card's id
// stands in, as no provider is mounted here.
vi.mock("../cards/card-detail-flow-trigger", () => ({
  CardDetailFlowTrigger: ({ oracleId, name, children }: { oracleId: string; name: string; children?: React.ReactNode }) => (
    <button type="button" data-flow-oracle={oracleId}>{children ?? name}</button>
  ),
}));

const sc = suggestedChangesV2Copy;
const RUN = "11111111-1111-4111-8111-111111111111";
const SET = "22222222-2222-4222-8222-222222222222";

const ask = (n = 3, extra: Partial<V2Ask> = {}): V2Ask => ({
  runId: RUN, requestedCount: n, units: 1, request: "Cut the clunky stuff for cheaper threats.",
  bracket: { choice: "keep", target: 2 }, restrictions: { capCents: null, sets: [], ownedOnly: false }, ...extra,
});
const adds = (k: number, extra: (i: number) => Partial<LineItem> = () => ({})) =>
  Array.from({ length: k }, (_, i) => v2Line(`a${i}`, "add", { position: i, ...extra(i) }));
const cuts = (k: number, extra: (i: number) => Partial<LineItem> = () => ({})) =>
  Array.from({ length: k }, (_, i) => v2Line(`c${i}`, "cut", { position: 100 + i, ...extra(i) }));
const liveOf = (items: LineItem[], extra: Partial<TuningLive> = {}): TuningLive => ({
  runId: RUN, phase: "additions", in: { add: false, cut: false }, refilling: { add: false, cut: false }, items, newestPriceAsOf: null, ...extra,
});

type Props = Parameters<typeof SuggestedChangesRun>[0];

function setup(over: Partial<Props> = {}) {
  const actions: SuggestionSetActions & { [K in keyof SuggestionSetActions]: ReturnType<typeof vi.fn> } = {
    apply: vi.fn(async () => ({ ok: true as const, itemIds: ["x", "y"] })),
    undo: vi.fn(async () => ({ ok: true as const, itemIds: ["x", "y"] })),
    pick: vi.fn(async () => ({ ok: true })),
    setBracket: vi.fn(async () => ({ permits: [3] })),
  };
  const onChanged = vi.fn(async () => null);
  const onAnnounce = vi.fn();
  const props = (p: Partial<Props>): Props => ({
    runId: RUN, ask: ask(), lines: [...adds(5), ...cuts(5)], live: null, startedAt: null, report: null, permits: [2],
    newestPriceAsOf: null, figures: { typeCounts: { Instants: 9 }, roles: [{ role: "removal", have: 6, target: 10 }] },
    drift: null, actions, onChanged, onAnnounce, onNewRun: vi.fn(), ...over, ...p,
  });
  const view = render(<SuggestedChangesRun {...props({})} />);
  return { actions, onChanged, onAnnounce, rerender: (p: Partial<Props>) => view.rerender(<SuggestedChangesRun {...props(p)} />) };
}

const pick = (name: string) => screen.getByRole("button", { name: `${sc.results.pick} Card ${name}` });
const pickedBtn = (name: string) => screen.getByRole("button", { name: `${sc.results.picked} Card ${name}` });
const done = () => document.querySelector('[data-testid="sc-done"]') as HTMLElement;
const bar = () => document.querySelector("[data-sc-bar]") as HTMLElement;
const apply = () => document.querySelector("[data-sc-apply]") as HTMLElement;
const phoneLine = () => document.querySelector("[data-sc-bar-phone]");
/** The confirmation's two warning lines, in order. */
const confirmWarn = () => [...document.querySelector("[data-sc-confirm-warn]")!.children].map((c) => c.textContent);
const confirmApply = () => document.querySelector("[data-sc-confirm-apply]") as HTMLElement;
/** The set's bracket has been read, so the confirmation lets Apply go. */
const read = () => waitFor(() => expect(confirmApply().getAttribute("aria-busy")).toBeNull());
const press = async (el: HTMLElement) => act(async () => { fireEvent.click(el); });

afterEach(() => {
  vi.useRealTimers();
});

describe("the wait", () => {
  it("appends rows in arrival order, marks the newest for a beat, and says where each list is", async () => {
    vi.useFakeTimers();
    const started = new Date(Date.now() - 12_000);
    const t = setup({ live: liveOf(adds(2)), lines: adds(2), startedAt: started });
    expect(document.querySelector("[data-sc-run]")!.getAttribute("data-sc-run")).toBe("wait");
    expect(document.querySelector("[data-sc-clock]")!.textContent).toContain(sc.wait.soFar(2, 0));
    expect(document.querySelector('[data-sc-end="add"]')!.textContent).toContain(sc.wait.stillFinding);
    expect(document.querySelector('[data-sc-end="add"]')!.textContent).toContain(sc.wait.soFarAsked(2, 5));
    expect(document.querySelector('[data-sc-end="cut"]')!.textContent).toBe(sc.wait.cutsNext);
    // Nothing drawn at mount is new.
    expect(document.querySelector("[data-sc-new]")).toBeNull();

    act(() => t.rerender({ live: liveOf(adds(3)), lines: adds(3) }));
    const rows = [...document.querySelectorAll('[data-sc-line="add"]')].map((r) => r.getAttribute("aria-label"));
    expect(rows).toEqual(["Card a0", "Card a1", "Card a2"]);
    expect(document.querySelectorAll("[data-sc-new]")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Card a2" }).querySelector("[data-sc-new]")).not.toBeNull();
    act(() => { vi.advanceTimersByTime(NEW_MARK_MS); });
    expect(document.querySelector("[data-sc-new]")).toBeNull();

    // The additions are in; the cuts arrive.
    const both = [...adds(5), ...cuts(1)];
    act(() => t.rerender({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both }));
    expect(document.querySelector('[data-sc-end="add"]')!.textContent).toContain(sc.wait.allIn(5));
    expect(document.querySelector('[data-sc-end="cut"]')!.textContent).toContain(sc.wait.stillFinding);
    // Apply waits for both lists, whatever is picked.
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    expect(bar().textContent).toContain(sc.wait.applyWaits);
    expect(bar().textContent).toContain(sc.wait.stillFindingTally);
  });

  it("stops the clock at the run's time and says done once the run is made in front of the reader (Wait E)", () => {
    vi.useFakeTimers();
    const both = [...adds(5), ...cuts(4)];
    const t = setup({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date(Date.now() - SLOW_NOTE_MS - 1000) });
    const clock = () => document.querySelector("[data-sc-clock]") as HTMLElement | null;
    expect(clock()!.textContent).toContain(sc.wait.leave);
    // The panel stops passing the start once the run is made; the clock stays, stopped, with no note or leave line.
    act(() => t.rerender({ live: null, startedAt: null, finishedHere: true }));
    expect(clock()!.getAttribute("data-sc-clock")).toBe("done");
    expect(clock()!.textContent).toContain(sc.wait.done(5, 4));
    expect(clock()!.textContent).not.toContain(sc.wait.soFar(5, 4));
    expect(clock()!.querySelector("[data-sc-wait-note]")).toBeNull();
    expect(clock()!.textContent).not.toContain(sc.wait.leave);
    const at = document.querySelector("[data-sc-elapsed]")!.textContent;
    expect(at).toBe("0:46");
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.querySelector("[data-sc-elapsed]")!.textContent).toBe(at);
  });

  it("lets the clock go once a full run is made in front of the reader: only Wait E (short) keeps it", () => {
    const both = [...adds(5), ...cuts(5)];
    const t = setup({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    expect(document.querySelector("[data-sc-clock]")).not.toBeNull();
    act(() => t.rerender({ live: null, startedAt: null, finishedHere: true }));
    expect(document.querySelector("[data-sc-clock]")).toBeNull();
  });

  it("draws no clock on a run the reader did not watch finish", () => {
    setup({ live: null, startedAt: null });
    expect(document.querySelector("[data-sc-clock]")).toBeNull();
  });

  it("draws the 45-second note, and never a Stop", () => {
    setup({ live: liveOf(adds(1)), lines: adds(1), startedAt: new Date(Date.now() - SLOW_NOTE_MS - 1000) });
    expect(document.querySelector("[data-sc-wait-note]")!.textContent).toContain("This is taking a while.");
    expect(screen.queryByRole("button", { name: /stop/i })).toBeNull();
  });

  it("groups a side only once it is all in (N from 4), never while it is arriving", () => {
    const both = [...adds(6), ...cuts(2)];
    setup({ ask: ask(4), live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    expect(document.querySelector('[data-sc-side="add"] [data-sc-group]')).not.toBeNull();
    expect(document.querySelector('[data-sc-side="cut"] [data-sc-group]')).toBeNull();
  });

  it("draws no group switch while the run streams, even with a side in; draws it once the run is done", () => {
    const both = [...adds(6), ...cuts(6)];
    const t = setup({ ask: ask(4), live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    expect(screen.queryByRole("radiogroup", { name: DECK_GROUPING_ARIA })).toBeNull();
    // Both sides in, still streaming: Wait draws no switch.
    act(() => t.rerender({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: true } }) }));
    expect(screen.queryByRole("radiogroup", { name: DECK_GROUPING_ARIA })).toBeNull();
    act(() => t.rerender({ live: null, startedAt: null, finishedHere: true }));
    expect(screen.getByRole("radiogroup", { name: DECK_GROUPING_ARIA })).toBeTruthy();
  });

  it("saves picks as they are made, capped at N a side", async () => {
    const t = setup({ live: liveOf(adds(5)), lines: adds(5), startedAt: new Date() });
    await press(pick("a0"));
    await press(pick("a1"));
    await press(pick("a2"));
    expect(t.actions.pick.mock.calls).toEqual([["a0", true], ["a1", true], ["a2", true]]);
    expect(pick("a3").getAttribute("aria-disabled")).toBe("true");
    await press(pick("a3"));
    expect(t.actions.pick).toHaveBeenCalledTimes(3);
    // Unpick to swap.
    await press(pickedBtn("a0"));
    expect(t.actions.pick).toHaveBeenLastCalledWith("a0", false);
    expect(pick("a3").getAttribute("aria-disabled")).toBeNull();
  });
});

describe("the results", () => {
  it("keeps Apply off on unequal counts and names the fix, and applies an equal set through the confirmation", async () => {
    const t = setup();
    expect(bar().textContent).toContain(sc.bar.empty);
    for (const id of ["a0", "a1", "a2", "c0", "c1"]) await press(pick(id));
    expect(document.querySelector('[data-sc-chip="add"]')!.textContent).toBe(sc.results.chosen(3));
    expect(pick("a3").getAttribute("aria-disabled")).toBe("true");
    expect(bar().textContent).toContain(sc.bar.wouldGo(100));
    expect(bar().textContent).toContain(sc.bar.unequal(3, 2, 1, "cut"));
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    await press(apply());
    expect(screen.queryByRole("dialog")).toBeNull();

    await press(pick("c2"));
    expect(apply().textContent).toBe(sc.bar.apply(6));
    // Three a side: the single-line flags cannot settle the set's bracket, so none is claimed.
    expect(bar().textContent).not.toContain("bracket");
    t.actions.apply.mockResolvedValueOnce({ ok: true, itemIds: ["c0", "c1", "c2", "a0", "a1", "a2"] });
    await press(apply());
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(sc.confirm.title(3))).toBeTruthy();
    expect(dialog.textContent).toContain(sc.confirm.lead("").trimEnd());
    expect(dialog.textContent).not.toContain("Bracket");
    expect(dialog.textContent).toContain(sc.confirm.comingIn(3));
    expect(dialog.textContent).toContain(sc.confirm.goingOut(3));
    // ✕ only: no second cancel.
    expect(within(dialog).getAllByRole("button").filter((b) => b.textContent === "Cancel")).toHaveLength(0);
    await read();
    await press(within(dialog).getByRole("button", { name: sc.confirm.apply(6) }));
    expect(t.actions.apply).toHaveBeenCalledWith(RUN, ["a0", "a1", "a2"], ["c0", "c1", "c2"], expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(t.onAnnounce).toHaveBeenCalledWith(sc.run.appliedLead(3, 4));
    expect(t.onChanged).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // Small items 4, item 2: a held addition's pull is staged in the confirmation and sent with the set, never on its own.
  it("sends a staged pull with the set, and only for a held addition", async () => {
    const GISHATH = { id: "d-gishath", name: "HD - Gishath", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const held = { owned: 1, hard: 1, soft: 0, free: -1, claims: [GISHATH] } as unknown as NonNullable<LineItem["availability"]>;
    const otherDecks = ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } });
    const t = setup({
      ask: otherDecks,
      lines: [...adds(5, (i) => ({ picked: i < 2, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i < 2 }))],
    });
    await press(apply());
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain(sc.confirm.heldFoot);
    await press(within(dialog).getByRole("button", { name: deckVersioningCopy.review.pullA11y("Card a0", GISHATH.name) }));
    expect(dialog.textContent).toContain(sc.confirm.pullsFrom(GISHATH.name));
    expect(pullCardFromDeck).not.toHaveBeenCalled();
    await read();
    await press(within(dialog).getByRole("button", { name: sc.confirm.apply(4) }));
    expect(t.actions.apply).toHaveBeenCalledWith(
      RUN, ["a0", "a1"], ["c0", "c1"], expect.stringMatching(/^[0-9a-f-]{36}$/), [{ itemId: "a0", sourceDeckId: GISHATH.id }],
    );
  });

  it("says a refused pull's own reason in the toast and unstages it, so Apply again sends the set without it", async () => {
    const GISHATH = { id: "d-gishath", name: "HD - Gishath", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const held = { owned: 1, hard: 1, soft: 0, free: -1, claims: [GISHATH] } as unknown as NonNullable<LineItem["availability"]>;
    const otherDecks = ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } });
    const t = setup({
      ask: otherDecks,
      lines: [...adds(5, (i) => ({ picked: i === 0, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i === 0 }))],
    });
    const reason = "fixture refusal reason";
    t.actions.apply.mockResolvedValueOnce({
      ok: false, message: deckTuningCopy.lists.applyRefused, refusal: { kind: "pull", itemId: "a0", message: reason },
    });
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: deckVersioningCopy.review.pullA11y("Card a0", GISHATH.name) }));
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(sc.applyFailed.title);
    expect(alert.textContent).toContain(reason);
    expect(alert.textContent).not.toContain(sc.applyFailed.detail);

    // The retry: the row offers Pull it again, and the set goes without the refused pull.
    await press(apply());
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).not.toContain(sc.confirm.pullsFrom(GISHATH.name));
    await press(within(dialog).getByRole("button", { name: sc.confirm.apply(2) }));
    expect(t.actions.apply).toHaveBeenLastCalledWith(RUN, ["a0"], ["c0"], expect.stringMatching(/^[0-9a-f-]{36}$/));
  });

  // The pressed control unmounts as the row redraws, so focus follows the row to its replacement, never to the page.
  it("moves focus to the staged row's Undo after Pull it, and back to Pull it after Undo", async () => {
    const GISHATH = { id: "d-gishath", name: "HD - Gishath", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const held = { owned: 1, hard: 1, soft: 0, free: -1, claims: [GISHATH] } as unknown as NonNullable<LineItem["availability"]>;
    setup({
      ask: ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } }),
      lines: [...adds(5, (i) => ({ picked: i === 0, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i === 0 }))],
    });
    await press(apply());
    const pullName = deckVersioningCopy.review.pullA11y("Card a0", GISHATH.name);
    await press(screen.getByRole("button", { name: pullName }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: sc.confirm.unstageA11y("Card a0", GISHATH.name) }));
    await press(screen.getByRole("button", { name: sc.confirm.unstageA11y("Card a0", GISHATH.name) }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: pullName }));
  });

  it("moves focus to the staged row's Undo after the picker's Pull from {deck}, and back to Pull it ▾ after Undo", async () => {
    const claim = (id: string, name: string, since: number) =>
      ({ id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true, since });
    const KRATOS = claim("d-kratos", "HD - Kratos", 1);
    const THORIN = claim("d-thorin", "HD - Thorin", 2);
    const held = { owned: 2, hard: 2, soft: 0, free: -1, claims: [KRATOS, THORIN] } as unknown as NonNullable<LineItem["availability"]>;
    setup({
      ask: ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } }),
      lines: [...adds(5, (i) => ({ picked: i === 0, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i === 0 }))],
    });
    await press(apply());
    const manyName = deckVersioningCopy.review.pullManyA11y("Card a0", 2);
    await press(screen.getByRole("button", { name: manyName }));
    await press(screen.getByRole("radio", { name: new RegExp(THORIN.name) }));
    await press(screen.getByRole("button", { name: deckVersioningCopy.review.source.confirm(THORIN.name) }));
    const undo = screen.getByRole("button", { name: sc.confirm.unstageA11y("Card a0", THORIN.name) });
    expect(document.activeElement).toBe(undo);
    await press(undo);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: manyName }));
  });

  it("reads the picker's source figures for the held additions once the confirmation opens", async () => {
    const GISHATH = { id: "d-gishath", name: "HD - Gishath", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const held = { owned: 1, hard: 1, soft: 0, free: -1, claims: [GISHATH] } as unknown as NonNullable<LineItem["availability"]>;
    const sourceFigures = vi.fn(async () => [[`${GISHATH.id}:o-a0`, { built: 99, inDraft: true }]] as [string, { built: number; inDraft: boolean }][]);
    const t = setup({
      ask: ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } }),
      lines: [...adds(5, (i) => ({ picked: i === 0, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i === 0 }))],
    });
    t.actions.sourceFigures = sourceFigures;
    t.rerender({});
    expect(sourceFigures).not.toHaveBeenCalled();
    await press(apply());
    expect(sourceFigures).toHaveBeenCalledWith([{ deckId: GISHATH.id, oracleId: "o-a0" }]);
    // Closed and opened again: read again, never the first opening's figures.
    await press(screen.getByRole("button", { name: sc.confirmClose }));
    await press(apply());
    expect(sourceFigures).toHaveBeenCalledTimes(2);
  });

  // #2425 round 6: two additions staged from one deck leave it two cards smaller.
  it("counts a pull already staged from a source in the next picker's figure for it", async () => {
    const claim = (id: string, name: string, since: number) =>
      ({ id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true, since });
    const GISHATH = claim("d-gishath", "HD - Gishath", 1);
    const KRATOS = claim("d-kratos", "HD - Kratos", 2);
    const held = { owned: 2, hard: 2, soft: 0, free: -1, claims: [GISHATH, KRATOS] } as unknown as NonNullable<LineItem["availability"]>;
    const t = setup({
      ask: ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } }),
      lines: [...adds(5, (i) => ({ picked: i < 2, availability: i < 2 ? held : null })), ...cuts(5, (i) => ({ picked: i < 2 }))],
    });
    t.actions.sourceFigures = vi.fn(async (pairs: { deckId: string; oracleId: string }[]) =>
      pairs.map((p) => [`${p.deckId}:${p.oracleId}`, { built: 99, inDraft: true }] as [string, { built: number; inDraft: boolean }]));
    t.rerender({});
    await press(apply());
    await act(async () => {});
    const review = deckVersioningCopy.review;
    await press(screen.getByRole("button", { name: review.pullManyA11y("Card a0", 2) }));
    await press(screen.getByRole("button", { name: review.source.confirm(GISHATH.name) }));
    await press(screen.getByRole("button", { name: review.pullManyA11y("Card a1", 2) }));
    const radio = (name: string) => screen.getByRole("radio", { name: new RegExp(name) });
    // Gishath gives up a0 already: a1 leaves it at 97, not 98. Kratos gives up nothing yet: 98.
    expect(radio(GISHATH.name).textContent).toContain(review.source.leaves(97));
    expect(radio(KRATOS.name).textContent).toContain(review.source.leaves(98));
  });

  it("takes a staged pull back with Undo, and then sends none", async () => {
    const GISHATH = { id: "d-gishath", name: "HD - Gishath", quantity: 1, mature: true, pending: false, commander: false, senior: true };
    const held = { owned: 1, hard: 1, soft: 0, free: -1, claims: [GISHATH] } as unknown as NonNullable<LineItem["availability"]>;
    const otherDecks = ask(3, { restrictions: { capCents: null, sets: [], ownedOnly: true, otherDecks: true } });
    const t = setup({
      ask: otherDecks,
      lines: [...adds(5, (i) => ({ picked: i === 0, availability: i === 0 ? held : null })), ...cuts(5, (i) => ({ picked: i === 0 }))],
    });
    await press(apply());
    const dialog = screen.getByRole("dialog");
    await press(within(dialog).getByRole("button", { name: deckVersioningCopy.review.pullA11y("Card a0", GISHATH.name) }));
    await press(within(dialog).getByRole("button", { name: sc.confirm.unstageA11y("Card a0", GISHATH.name) }));
    expect(dialog.textContent).not.toContain(sc.confirm.pullsFrom(GISHATH.name));
    await press(within(dialog).getByRole("button", { name: sc.confirm.apply(2) }));
    expect(t.actions.apply).toHaveBeenCalledWith(RUN, ["a0"], ["c0"], expect.stringMatching(/^[0-9a-f-]{36}$/));
  });

  it("closes the confirmation with nothing changed", async () => {
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    await press(apply());
    await press(screen.getByRole("button", { name: sc.confirmClose }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(t.actions.apply).not.toHaveBeenCalled();
  });

  it("treats an applied-then-undone set id (ok, no lines) as already done", async () => {
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    t.actions.apply.mockResolvedValueOnce({ ok: true, itemIds: [] });
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    expect(t.onChanged).toHaveBeenCalled();
    // Nothing was written: no "Applied" is said for it.
    expect(t.onAnnounce).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^Undo all/ })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says a failed apply in the shared toast and keeps the picks", async () => {
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    t.actions.apply.mockResolvedValueOnce({ ok: false, message: "refused" });
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    expect(screen.getByRole("alert").textContent).toContain(sc.applyFailed.title);
    expect(pickedBtn("a0")).toBeTruthy();
    expect(t.onChanged).not.toHaveBeenCalled();
  });

  it("a second refused apply arrives as a newer alert, not the first one left standing (small items 3, item 8)", async () => {
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    t.actions.apply.mockResolvedValue({ ok: false, message: "refused" });
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    const first = screen.getByRole("alert");
    await new Promise((r) => setTimeout(r, 5));
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).not.toBe(first);
  });

  it("holds an applied set's one Undo, keeps the rest pickable, and says it was undone", async () => {
    const applied = (i: number) => (i < 3 ? { verdict: "accepted" as const, applySet: SET, picked: true } : {});
    const t = setup({ lines: [...adds(5, applied), ...cuts(5, applied)] });
    expect(document.querySelector("[data-sc-lead]")!.textContent).toBe(sc.run.appliedLead(3, 4));
    expect(done().textContent).toContain(sc.bar.appliedHead);
    expect(done().textContent).toContain(sc.bar.appliedLine);
    expect(screen.getByRole("article", { name: "Card a0" }).textContent).toContain(sc.results.added);
    expect(screen.getByRole("article", { name: "Card c0" }).textContent).toContain(sc.results.cut);
    expect(pick("a3").getAttribute("aria-disabled")).toBeNull();
    t.actions.undo.mockResolvedValueOnce({ ok: true, itemIds: ["a0", "a1", "a2", "c0", "c1", "c2"] });
    await press(screen.getByRole("button", { name: sc.bar.undo(6) }));
    expect(t.actions.undo).toHaveBeenCalledWith(SET);
    expect(document.querySelector('[data-sc-notice="undone"]')!.textContent).toBe(sc.undone(6));
    expect(t.onChanged).toHaveBeenCalled();
  });

  it("offers the Undo of the set this visit applied, not the first set found", async () => {
    const OLD = "33333333-3333-4333-8333-333333333333";
    const before = (i: number) => (i === 0 ? { verdict: "accepted" as const, applySet: OLD, picked: true } : i < 3 ? { picked: true } : {});
    const t = setup({ lines: [...adds(5, before), ...cuts(5, before)] });
    t.actions.apply.mockResolvedValueOnce({ ok: true, itemIds: ["a1", "a2", "c1", "c2"] });
    await press(apply());
    await read();
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(4) }));
    const setId = t.actions.apply.mock.calls[0][3] as string;
    const after = (i: number) =>
      i === 0 ? { verdict: "accepted" as const, applySet: OLD, picked: true } : i < 3 ? { verdict: "accepted" as const, applySet: setId, picked: true } : {};
    act(() => t.rerender({ lines: [...adds(5, after), ...cuts(5, after)] }));
    await press(screen.getByRole("button", { name: sc.bar.undo(4) }));
    expect(t.actions.undo).toHaveBeenCalledWith(setId);
  });

  it("rolls a refused pick back and says so", async () => {
    const t = setup();
    t.actions.pick.mockResolvedValueOnce({ ok: false });
    await press(pick("a0"));
    expect(pick("a0")).toBeTruthy();
    expect(document.body.textContent).toContain(sc.run.pickRefused);
  });

  it("lets only a row's latest save roll it back: Pick, unpick, Pick with the first save failing last stays picked", async () => {
    const t = setup();
    const replies: Array<(r: { ok: boolean }) => void> = [];
    t.actions.pick.mockImplementation(() => new Promise((res) => { replies.push(res); }));
    await press(pick("a0"));
    await press(pickedBtn("a0"));
    await press(pick("a0"));
    expect(t.actions.pick.mock.calls).toEqual([["a0", true], ["a0", false], ["a0", true]]);
    await act(async () => { replies[1]({ ok: true }); replies[2]({ ok: true }); });
    await act(async () => { replies[0]({ ok: false }); });
    expect(pickedBtn("a0")).toBeTruthy();
    // The latest save failing still rolls back.
    await press(pickedBtn("a0"));
    await act(async () => { replies[3]({ ok: false }); });
    expect(pickedBtn("a0")).toBeTruthy();
  });

  it("stays flat at N = 3 and groups from N = 4 under the deck page's stored switch", async () => {
    setup();
    expect(document.querySelector("[data-sc-group]")).toBeNull();
    expect(screen.queryByRole("radiogroup", { name: DECK_GROUPING_ARIA })).toBeNull();
  });

  it("draws a run asked for the order in it, says so over each list, and offers no grouping", () => {
    // Two types, the second list's own order kept: grouping by type would move the creature.
    const mixed = adds(6, (i) => (i === 1 ? { typeGroup: "Creatures" } : {}));
    setup({ ask: ask(4), lines: [...mixed, ...cuts(6)], strongestFirst: true });
    expect(screen.queryByRole("radiogroup", { name: DECK_GROUPING_ARIA })).toBeNull();
    expect(document.querySelector("[data-sc-group]")).toBeNull();
    for (const side of ["add", "cut"]) expect(document.querySelector(`[data-sc-side="${side}"]`)!.textContent).toContain(sc.results.order);
  });

  it("claims no order for an older run, which it groups", () => {
    setup({ ask: ask(4), lines: [...adds(6), ...cuts(6)] });
    expect(document.body.textContent).not.toContain(sc.results.order);
    expect(document.querySelector("[data-sc-group]")).not.toBeNull();
  });

  it("claims the order of a list only once it is all in", () => {
    const both = [...adds(6), ...cuts(2)];
    setup({ ask: ask(4), live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date(), strongestFirst: true });
    expect(document.querySelector('[data-sc-side="add"]')!.textContent).toContain(sc.results.order);
    expect(document.querySelector('[data-sc-side="cut"]')!.textContent).not.toContain(sc.results.order);
  });

  it("groups by type with the deck's count, and By role writes the deck page's choice", async () => {
    setup({ ask: ask(4), lines: [...adds(6), ...cuts(6)] });
    const head = document.querySelector('[data-sc-side="add"] [data-sc-group="Instants"] h4') as HTMLElement;
    expect(head.textContent).toContain(sc.results.typeHead(9));
    await press(pick("a0"));
    expect((document.querySelector('[data-sc-side="add"] [data-sc-group="Instants"] h4') as HTMLElement).textContent)
      .toContain(sc.results.withPicks(10));
    await press(screen.getByRole("radio", { name: DECK_GROUPING_LABELS.role }));
    expect(localStorage.getItem(DECK_GROUPING_KEY)).toBe("role");
    expect((document.querySelector('[data-sc-side="add"] [data-sc-group="removal"] h4') as HTMLElement).textContent)
      .toContain(sc.results.roleHead(6, 10));
  });

  it("a short run charged 1 credit says 1 credit used, never 2", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0,
      drops: Array.from({ length: 9 }, (_, i) => ({ side: "add" as const, position: i, rule: "overCap" as const })),
      v2: {
        requestHash: "h", restrictions: { capCents: 200, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        shortReason: { add: "overCap", cut: null }, charge: { outcome: "spent" },
      },
    };
    setup({ ask: ask(10, { restrictions: { capCents: 200, sets: [], ownedOnly: false } }), lines: [...adds(6), ...cuts(9)], report });
    const short = document.querySelector("[data-sc-short]")!.textContent!;
    expect(short).toContain(sc.short.capCredit(1));
    expect(short).not.toContain(sc.short.capCredit(2));
  });

  it("a run the player's limits left with fewer than 5 swaps says 1 used and 1 returned", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0,
      drops: Array.from({ length: 5 }, (_, i) => ({ side: "add" as const, position: i, rule: "overCap" as const })),
      v2: {
        requestHash: "h", restrictions: { capCents: 200, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        shortReason: { add: "overCap", cut: null }, charge: { outcome: "spent", units: 1 },
      },
    };
    setup({ ask: ask(5, { few: true, restrictions: { capCents: 200, sets: [], ownedOnly: false } }), lines: [...adds(3), ...cuts(5)], report });
    const short = document.querySelector("[data-sc-short]")!.textContent!;
    expect(short).toContain(sc.short.fewCredit);
    expect(short).not.toContain(sc.short.capCredit(1));
  });

  it("on a run aimed at a strategy, names the card the bracket left out and asks for no more cuts than came in", () => {
    const report = (drops: ValidationReport["drops"], charge: object): ValidationReport => ({
      askedCount: 0, survivedCount: 0, keptCount: 0, drops,
      v2: {
        requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false }, cutAsk: 5,
        shortReason: { add: drops?.length ? "bracketAim" : null, cut: null }, charge: { outcome: "spent", ...charge },
      },
    });
    setup({ ask: ask(6, { toward: "Sagas" }), lines: [...adds(5), ...cuts(5)], report: report([{ side: "add", position: 5, rule: "bracketAim", name: "Big Card" }], {}) });
    expect(document.querySelector("[data-sc-short]")!.textContent).toContain(sc.short.towardBound(6, 5, ["Big Card"]));
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain("Toward Sagas");
    cleanup();
    setup({ ask: ask(6, { toward: "Sagas" }), lines: [...adds(6), ...cuts(5)], report: report([], { short: "run" }) });
    expect(document.querySelector("[data-sc-short]")!.textContent).toContain(sc.short.towardShort(6, 5));
    cleanup();
    // Every card it had, and still under 5: what came back is said beside what was asked.
    setup({ ask: ask(3, { toward: "Sagas", few: true }), lines: [...adds(3), ...cuts(3)], report: report([], { units: 1 }) });
    expect(document.querySelector("[data-sc-short]")).toBeNull();
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.short.fewCredit);
  });

  it("draws a short run's count and what bound it, and every count follows the shorter list", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0,
      drops: Array.from({ length: 19 }, (_, i) => ({ side: "add" as const, position: i, rule: "overCap" as const })),
      v2: {
        requestHash: "h", restrictions: { capCents: 200, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        shortReason: { add: "overCap", cut: null }, charge: { outcome: "spent" },
      },
    };
    setup({ ask: ask(20, { units: 2, restrictions: { capCents: 200, sets: [], ownedOnly: false } }), lines: [...adds(14), ...cuts(21)], report });
    expect(document.querySelector("[data-sc-short]")!.textContent).toContain("Found 14 additions under your $2 cap");
    // Its unit charged 2 credits, and the receipt says so.
    expect(document.querySelector("[data-sc-short]")!.textContent).toContain(sc.short.capCredit(2));
    expect(document.querySelector("[data-sc-short]")!.textContent).not.toContain(sc.short.capCredit(1));
    expect(document.querySelector("[data-sc-lead]")!.textContent).toBe(sc.results.lead(14));
    expect(document.querySelector('[data-sc-chip="cut"]')!.textContent).toBe(sc.results.chosen(0));
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.run.askedCap("$2"));
  });

  it("says a refunded short run gave the credit back", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: { requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false } },
    };
    setup({ ask: ask(10, { request: null }), lines: [...adds(8), ...cuts(12)], report });
    expect(document.querySelector('[data-sc-short="refunded"]')!.textContent).toContain(sc.short.refundCredit(1));
    expect(document.querySelector('[data-sc-short="refunded"]')!.textContent).toContain(sc.short.refundBody(10, 1));
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.results.noRequest);
  });

  it("a refunded short run that was charged 2 credits says both came back", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: { requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false } },
    };
    setup({ ask: ask(12, { request: null, units: 2 }), lines: [...adds(9), ...cuts(14)], report });
    const head = document.querySelector('[data-sc-short="refunded"]')!.textContent!;
    expect(head).toContain(sc.short.refundCredit(2));
    expect(head).toContain(sc.short.refundBody(12, 2));
    expect(head).not.toContain(sc.short.refundCredit(1));
  });

  it("a run whose cut call failed says its 2 credits came back when it was charged 2", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: {
        requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        cutsFailed: { errorClass: "timeout" },
      },
    };
    setup({ ask: ask(12, { units: 2 }), lines: adds(5), report });
    expect(document.body.textContent).toContain(sc.short.noCuts(2));
    expect(document.body.textContent).not.toContain(sc.short.noCuts(1));
  });

  it("reads a run whose cut call failed (plan P4) with its additions and nothing to apply", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: {
        requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        cutsFailed: { errorClass: "timeout" },
      },
    };
    setup({ lines: adds(5), report });
    expect(document.querySelector('[data-sc-short="noCuts"], [data-sc-notice="no-cuts"]')).not.toBeNull();
    expect(pick("a0").getAttribute("aria-disabled")).toBe("true");
    expect(apply().getAttribute("aria-disabled")).toBe("true");
  });

  it("holds Apply off a deck that drifted off 99, with the drift line and its link", () => {
    const onTopOff = vi.fn();
    setup({
      lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))],
      drift: { at: 98, over: -1, onTopOff },
    });
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector("[data-sc-drift]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: sc.tile.topOff }));
    expect(onTopOff).toHaveBeenCalled();
  });

  it("reports the bracket aim reached by a flagged addition, and missed without one (Apply still on)", async () => {
    const up = ask(3, { bracket: { choice: "up", target: 3 } });
    const lines = [...adds(5, (i) => ({ picked: i === 0, bracketAfter: i === 0 ? [3] : null })), ...cuts(5, (i) => ({ picked: i === 0 }))];
    const t = setup({ ask: up, lines });
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.results.aimed(3, "Clash"));
    expect(screen.getByRole("article", { name: "Card a0" }).querySelector("[data-sc-asked-flag]")!.textContent).toBe(sc.results.flagAsked);
    expect(bar().textContent).toContain(sc.bar.bracketReached(2, 3, "Clash"));
    t.rerender({ ask: up, lines: [...adds(5, (i) => ({ picked: i === 1 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    expect(bar().textContent).toContain(sc.bar.bracketMissed(3, "Clash", 2));
    expect(apply().getAttribute("aria-disabled")).toBeNull();
    await press(apply());
    expect(confirmWarn()).toEqual([sc.confirmWarn.missed(3), sc.confirmWarn.missedUp]);
    expect(document.querySelector("[data-sc-confirm-apply]")!.textContent).toContain(sc.confirm.applyStay(2));
  });

  it("claims no bracket on the press when a pick moves the deck short of the aim", async () => {
    const down = ask(3, { bracket: { choice: "down", target: 2 } });
    setup({ ask: down, permits: [4, 5], lines: [...adds(3, (i) => ({ picked: i === 0 })), ...cuts(3, (i) => ({ picked: i === 0, bracketAfter: i === 0 ? [3] : null }))] });
    await press(apply());
    expect(confirmWarn()).toEqual([sc.confirmWarn.missed(2), sc.confirmWarn.missedDown]);
    expect(confirmApply().textContent).toContain(sc.confirm.apply(2));
    expect(confirmApply().textContent).not.toContain(sc.confirm.applyStay(4));
  });

  it("gives the phone bar one short line where desktop has the sentence", async () => {
    setup();
    expect(phoneLine()!.textContent).toBe(sc.bar.phoneEmpty);
    expect(document.querySelector("[data-sc-bar-line]")!.className).toContain("hidden md:block");
    await press(pick("a0"));
    expect(phoneLine()!.textContent).toBe(sc.bar.phoneUnequal(1, sc.barSide.cut(1)));
    await press(pick("c0"));
    expect(phoneLine()!.textContent).toBe(sc.bar.bracketStays(2, "Battlecruiser"));
  });

  it("marks a Game Changer on both sides and in the confirmation, with its key; no key without one", async () => {
    const lines = [...adds(3, (i) => ({ gameChanger: i === 0, picked: i === 0 })), ...cuts(3, (i) => ({ gameChanger: i === 1, picked: i === 0 }))];
    const t = setup({ lines });
    const open = deckTuningCopy.lists.open;
    const fact = cardFactName("gameChanger");
    expect(screen.getByRole("button", { name: `${open("Card a0")}, ${fact}` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `${open("Card c1")}, ${fact}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `${open("Card a1")}, ${fact}` })).toBeNull();
    expect(screen.getByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeTruthy();
    await press(apply());
    expect(within(screen.getByRole("dialog")).getAllByRole("img", { name: fact })).toHaveLength(1);
    t.rerender({ lines, live: liveOf(lines) });
    expect(screen.queryByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeNull();
    t.rerender({ lines: [...adds(3), ...cuts(3)], live: null });
    expect(screen.queryByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeNull();
  });

  it("says a one-pair set keeps the bracket, in the bar and the confirmation", async () => {
    setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    expect(bar().textContent).toContain(sc.bar.bracketStays(2, "Battlecruiser"));
    await press(apply());
    expect(screen.getByRole("dialog").textContent).toContain(sc.confirm.lead("Bracket stays 2 · Battlecruiser."));
  });

  it("holds Apply off a failed cut call even with a cut picked while the cuts were arriving", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: {
        requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
        cutsFailed: { errorClass: "timeout" },
      },
    };
    setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(1, () => ({ picked: true }))], report });
    expect(document.querySelector('[data-sc-notice="no-cuts"]')).not.toBeNull();
    expect(apply().getAttribute("aria-disabled")).toBe("true");
  });

  it("holds Apply off picks an Undo gave back past the cap, and says how many a set takes", () => {
    // N = 3: a set of 3 undone beside 2 picked since leaves 5 picked a side; the server refuses more than N (`planPicks`).
    setup({ lines: [...adds(5, () => ({ picked: true })), ...cuts(5, () => ({ picked: true }))] });
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    expect(bar().textContent).toContain(sc.bar.none(3));
  });

  it("keeps an applied set applied, with its Undo, when the read after it fails; and an undone one undone", async () => {
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    t.actions.apply.mockResolvedValueOnce({ ok: true, itemIds: ["c0", "a0"] });
    await press(apply());
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(2) }));
    // `onChanged` resolved with nothing new: the rows still read pending from the panel.
    expect(screen.getByRole("article", { name: "Card a0" }).textContent).toContain(sc.results.added);
    expect(screen.getByRole("button", { name: sc.bar.undo(2) })).toBeTruthy();
    expect(document.querySelector("[data-sc-apply]")).toBeNull();
    t.actions.undo.mockResolvedValueOnce({ ok: true, itemIds: ["c0", "a0"] });
    await press(screen.getByRole("button", { name: sc.bar.undo(2) }));
    expect(screen.queryByRole("button", { name: /^Undo all/ })).toBeNull();
    expect(screen.getByRole("article", { name: "Card a0" }).textContent).not.toContain(sc.results.added);
  });

  it("names each card in the confirmation as a keyboard way to its details (the thumbnail is pointer-only)", async () => {
    setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    await press(apply());
    const dialog = screen.getByRole("dialog");
    openCard.mockClear();
    await press(within(dialog).getByRole("button", { name: deckTuningCopy.lists.open("Card c0") }));
    expect(openCard).toHaveBeenCalledWith("o-c0", expect.anything(), undefined, expect.anything());
    expect(within(dialog).getByRole("button", { name: deckTuningCopy.lists.open("Card a0") })).toBeTruthy();
  });

  it("gives an undone set back its eligibility when the read after the Undo fails: its picks apply again", async () => {
    // The read after the Apply landed: the set's rows are accepted and no longer apply (the add in, the cut out).
    const done = (side: "add" | "cut") => (): Partial<LineItem> => ({ verdict: "accepted", applySet: SET, picked: true, applies: false, inDeck: side === "add" });
    const t = setup({ lines: [...adds(3, done("add")), ...cuts(3, done("cut"))] });
    t.actions.undo.mockResolvedValueOnce({ ok: true, itemIds: ["a0", "a1", "a2", "c0", "c1", "c2"] });
    await press(screen.getByRole("button", { name: sc.bar.undo(6) }));
    // `onChanged` resolved with nothing new: the rows still read accepted, applies false, from the panel.
    expect(document.querySelector('[data-sc-chip="add"]')!.textContent).toBe(sc.results.chosen(3));
    expect(apply().getAttribute("aria-disabled")).toBeNull();
    expect(apply().textContent).toBe(sc.bar.apply(6));
  });

  it("does not count a saved pick the deck has moved past (its cut locked since): Apply stays off", () => {
    setup({
      lines: [
        ...adds(5, (i) => ({ picked: i < 2 })),
        ...cuts(5, (i) => ({ picked: i < 2, ...(i === 0 ? { applies: false, locked: true } : {}) })),
      ],
    });
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    expect(bar().textContent).toContain(sc.bar.unequal(2, 1, 1, "cut"));
  });

  it("asks the server for a set the flags cannot settle, and claims its outcome only for the picks it read (follow-up b)", async () => {
    vi.useFakeTimers();
    const up = ask(3, { bracket: { choice: "up", target: 3 } });
    const two = (i: number) => ({ picked: i < 2 });
    const t = setup({ ask: up, lines: [...adds(5, two), ...cuts(5, two)] });
    expect(bar().textContent).not.toContain(sc.bar.bracketReached(2, 3, "Clash"));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(t.actions.setBracket).toHaveBeenCalledWith(RUN, ["a0", "a1"], ["c0", "c1"]);
    expect(bar().textContent).toContain(sc.bar.bracketReached(2, 3, "Clash"));
    // The same picks after the deck moved (an Apply elsewhere): the old read no longer speaks for them.
    const moved = [...adds(5, two), ...cuts(5, two), v2Line("x", "add", { verdict: "accepted", applySet: SET })];
    t.rerender({ ask: up, lines: moved });
    expect(bar().textContent).not.toContain(sc.bar.bracketReached(2, 3, "Clash"));
    t.rerender({ ask: up, lines: [...adds(5, two), ...cuts(5, two)] });
    // Other picks: the read for the old set no longer speaks for them.
    t.rerender({ ask: up, lines: [...adds(5, (i) => ({ picked: i === 2 || i === 3 })), ...cuts(5, two)] });
    expect(bar().textContent).not.toContain(sc.bar.bracketReached(2, 3, "Clash"));
  });

  it("asks nothing while the run is still streaming", async () => {
    vi.useFakeTimers();
    const two = (i: number) => ({ picked: i < 2 });
    const both = [...adds(5, two), ...cuts(3, two)];
    const t = setup({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(t.actions.setBracket).not.toHaveBeenCalled();
  });

  it("asks nothing for a set of one line a side", async () => {
    vi.useFakeTimers();
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => ({ picked: i === 0 }))] });
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(t.actions.setBracket).not.toHaveBeenCalled();
  });

  it("asks the server about a Keep pair holding a cut that leaves the bracket alone, and claims nothing until it answers", async () => {
    vi.useFakeTimers();
    const lines = [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => (i === 0 ? { picked: true, bracketAfter: [1] } : {}))];
    const t = setup({ ask: ask(3, { bracket: { choice: "keep", target: 3 } }), permits: [3], lines });
    expect(bar().textContent).not.toContain(sc.bar.bracketStays(3, "Clash"));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(t.actions.setBracket).toHaveBeenCalledWith(RUN, ["a0"], ["c0"]);
    expect(bar().textContent).toContain(sc.bar.bracketStays(3, "Clash"));
  });

  describe("a Keep set that leaves its bracket (keep bracket warning)", () => {
    const moveOf = async (move: object | null, over: Partial<Props> = {}) => {
      vi.useFakeTimers();
      const lines = [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => (i === 0 ? { picked: true, bracketAfter: [2] } : {}))];
      const t = setup({ ask: ask(3, { bracket: { choice: "keep", target: 3 } }), permits: [3], lines, ...over });
      t.actions.setBracket!.mockResolvedValue({ permits: [2], move });
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      return t;
    };
    const w = sc.barMoved;

    it("names the cut that moves it and the first addition still open that would hold it, and leaves Apply on", async () => {
      await moveOf({ to: 2, causeId: "c0", holdIds: ["a0", "a2", "a3"] });
      expect(bar().textContent).toContain(w.meta("3", 2, "Battlecruiser"));
      expect(bar().textContent).toContain(`${w.lead("3 · Clash")} ${w.cutHold("Card c0", 2, "Card a2", "3")}`);
      // Hugh, 2026-12-23: a bracket is never a bare number in the sentence.
      expect(bar().textContent).toContain("to stay at bracket 3, or apply these and move to bracket 2.");
      expect(apply().getAttribute("aria-disabled")).toBeNull();
    });

    it("says to leave the card in when nothing would hold it, and says the move in the confirmation", async () => {
      await moveOf({ to: 2, causeId: "c0", holdIds: [] });
      expect(bar().textContent).toContain(w.cutLeave("Card c0", 2, "3"));
      expect(phoneLine()!.textContent).toBe(w.meta("3", 2, "Battlecruiser"));
      await press(apply());
      expect(confirmWarn()).toEqual([sc.confirmWarn.cut("Card c0", 2), sc.confirmWarn.keepFix("Card c0", "3")]);
      expect(document.querySelector("[data-sc-confirm-apply]")!.textContent).toContain(sc.confirm.applyMove(2));
    });

    it("holds the confirmation's Apply until the set's bracket is read, and lets it go when the read fails", async () => {
      vi.useFakeTimers();
      const lines = [...adds(5, (i) => ({ picked: i === 0 })), ...cuts(5, (i) => (i === 0 ? { picked: true, bracketAfter: [2] } : {}))];
      const t = setup({ ask: ask(3, { bracket: { choice: "keep", target: 3 } }), permits: [3], lines });
      t.actions.setBracket!.mockRejectedValue(new Error("offline"));
      await press(apply());
      expect(confirmApply().getAttribute("aria-busy")).toBe("true");
      // Its place is held from the open, so nothing moves under the finger when the warning lands.
      expect(screen.getByRole("button", { name: sc.confirm.changePicks })).toBeTruthy();
      await press(confirmApply());
      expect(t.actions.apply).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(confirmApply().getAttribute("aria-busy")).toBeNull();
      expect(screen.getByRole("button", { name: sc.confirm.changePicks })).toBeTruthy();
      await press(confirmApply());
      expect(t.actions.apply).toHaveBeenCalledTimes(1);
    });

    it("says it in two short lines in the confirmation, and Change picks goes back with nothing applied", async () => {
      const t = await moveOf({ to: 2, causeId: "c0", holdIds: ["a2"] });
      await press(apply());
      expect(confirmWarn()).toEqual([sc.confirmWarn.cut("Card c0", 2), sc.confirmWarn.addFix("Card a2", "3")]);
      await press(screen.getByRole("button", { name: sc.confirm.changePicks }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(t.actions.apply).not.toHaveBeenCalled();
      expect(pickedBtn("a0")).toBeTruthy();
      await press(apply());
      await press(document.querySelector("[data-sc-confirm-apply]") as HTMLElement);
      expect(t.actions.apply).toHaveBeenCalledTimes(1);
    });

    it("names an addition that raises it, and no card when no single pick does it", async () => {
      const t = await moveOf({ to: 4, causeId: "a0", holdIds: ["c1"] });
      expect(bar().textContent).toContain(w.addHold("Card a0", 4, "Card c1", "3"));
      await press(apply());
      expect(confirmWarn()).toEqual([sc.confirmWarn.add("Card a0", 4), sc.confirmWarn.cutFix("Card c1", "3")]);
      await press(screen.getByRole("button", { name: sc.confirm.changePicks }));
      t.actions.setBracket!.mockResolvedValue({ permits: [4], move: { to: 4, causeId: null, holdIds: [] } });
      await press(pick("a1"));
      await press(pick("c1"));
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(bar().textContent).toContain(w.several(4, "3"));
      await press(apply());
      expect(confirmWarn()).toEqual([sc.confirmWarn.several(4), sc.confirmWarn.changeFix("3")]);
    });

    it("asks again when the deck's list changes, even where its bracket did not", async () => {
      const t = await moveOf({ to: 2, causeId: "c0", holdIds: [] }, { listKey: "x:1" });
      expect(bar().textContent).toContain(w.cutLeave("Card c0", 2, "3"));
      t.actions.setBracket!.mockResolvedValue({ permits: [3], move: null });
      t.rerender({ listKey: "x:1,y:1" });
      expect(bar().textContent).not.toContain(w.cutLeave("Card c0", 2, "3"));
      await act(async () => { await vi.advanceTimersByTimeAsync(500); });
      expect(t.actions.setBracket).toHaveBeenCalledTimes(2);
      expect(bar().textContent).toContain(sc.bar.bracketStays(3, "Clash"));
    });

    it("names a kept range by its two numbers", async () => {
      await moveOf({ to: 4, causeId: "a0", holdIds: [] }, { ask: ask(3, { bracket: { choice: "keep", target: 3, low: 2 } }), permits: [2, 3],
        lines: [...adds(5, (i) => (i === 0 ? { picked: true, bracketAfter: [4] } : {})), ...cuts(5, (i) => ({ picked: i === 0 }))] });
      expect(bar().textContent).toContain(`${w.lead("2 or 3")} ${w.addLeave("Card a0", 4, "2 or 3")}`);
      await press(apply());
      expect(confirmWarn()).toEqual([sc.confirmWarn.add("Card a0", 4), sc.confirmWarn.leaveFix("Card a0", "2 or 3")]);
    });

    it("claims nothing when the server names no move, and the line's own flag speaks for itself alone", async () => {
      await moveOf(null);
      expect(bar().textContent).not.toContain("You asked to keep");
      expect(document.querySelector('[data-sc-line="cut"] [data-testid="bracket-flag"]')!.textContent).toContain(sc.onItsOwn.lowers);
    });
  });

  it("says Keep over a range as the intake offered it (follow-up d)", () => {
    setup({ ask: ask(3, { bracket: { choice: "keep", target: 2, low: 1 } }), permits: [1, 2] });
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.run.askedKeepRange(1, 2, "Exhibition or Battlecruiser"));
  });

  it("says the Keep the run was asked, not the deck's bracket today", () => {
    setup({ permits: [3] });
    expect(document.querySelector("[data-sc-asked]")!.textContent).toContain(sc.run.askedKeep(2, "Battlecruiser"));
  });

  it("draws a run the deck moved past read-only: no Pick, no bar, open lines Not picked", () => {
    setup({ readOnly: true, lines: [...adds(2, (i) => (i === 0 ? { verdict: "accepted", applySet: SET } : {})), ...cuts(2)] });
    expect(document.querySelector("[data-sc-pick]")).toBeNull();
    expect(bar()).toBeNull();
    expect(screen.getByRole("article", { name: "Card a1" }).textContent).toContain(sc.results.notPicked);
  });
});

describe("History: a run reopened from History", () => {
  const h = sc.history;
  // Three of each applied as one set, two of each left open (History B's fixture).
  const appliedLines = () => [
    ...adds(5, (i) => (i < 3 ? { verdict: "accepted", applySet: SET } : {})),
    ...cuts(5, (i) => (i < 3 ? { verdict: "accepted", applySet: SET } : {})),
  ];

  it("same version (History B): its note, You asked beside the lead, when it was applied, its Undo and the rest still pickable", () => {
    setup({ lines: appliedLines(), past: { date: "Oct 26", stale: false }, readFrom: <span data-testid="read-from">read from</span> });
    expect(document.querySelector("[data-sc-past-note]")!.textContent).toBe(tuningHubCopy.history.review.note.suggested("Oct 26"));
    const sbs = document.querySelector("[data-sc-side-by-side]") as HTMLElement;
    expect(sbs.className).toContain("md:grid-cols-2");
    expect(sbs.querySelector("[data-sc-asked]")).not.toBeNull();
    expect(sbs.querySelector("[data-testid=read-from]")).not.toBeNull();
    expect(sbs.querySelector("[data-sc-lead]")!.textContent).toBe(`${h.oldRunLead(3, "Oct 26")} ${h.oldRunRest(4)}`);
    expect(sbs.querySelector("[data-sc-lead] b")!.textContent).toBe(h.oldRunLead(3, "Oct 26"));
    expect(document.querySelectorAll("[data-sc-lead]")).toHaveLength(1);
    // No version known: one line at every width.
    expect(document.querySelector("[data-sc-lead-wide]")).toBeNull();
    expect(done().textContent).toContain(sc.bar.undo(6));
    expect(pick("a3")).toBeTruthy();
    expect(document.querySelector('[data-sc-chip="add"]')!.textContent).toBe(sc.results.applied(3));
    // The figure and its word are one inline box inside the chip's inline-flex, so the space between them stays.
    const box = document.querySelector('[data-sc-chip="add"] > [data-sc-lead-count]')!;
    expect(box.textContent).toBe("3 applied");
    expect(document.querySelector('[data-sc-chip="add"]')!.childNodes).toHaveLength(1);
  });

  it("same version on desktop (History B): the lead names the version; the phone keeps the shorter line", () => {
    setup({ lines: appliedLines(), past: { date: "Oct 26", stale: false, version: 4 } });
    const narrow = document.querySelector("[data-sc-lead-narrow]") as HTMLElement;
    const wide = document.querySelector("[data-sc-lead-wide]") as HTMLElement;
    expect(narrow.textContent).toBe(` ${h.oldRunRest(4)}`);
    expect(narrow.className).toContain("md:hidden");
    expect(wide.textContent).toBe(` ${h.oldRunRestVersion(4, 4)}`);
    expect(wide.className).toContain("hidden md:inline");
    expect(h.oldRunRestVersion(4, 4)).toBe("The other 4 are still pickable while the deck is on version 4.");
  });

  it("says the applied set's own day, its newest answered line, not the run's (History B and C)", () => {
    // Applied Oct 28 (UTC noon, so every zone agrees on the day), from a run of Oct 26.
    const applied = [
      ...adds(5, (i) => (i < 3 ? { verdict: "accepted", applySet: SET, verdictAt: i === 2 ? "2026-10-28T12:00:00.000Z" : "2026-10-27T12:00:00.000Z" } : {})),
      ...cuts(5, (i) => (i < 3 ? { verdict: "accepted", applySet: SET, verdictAt: "2026-10-27T12:00:00.000Z" } : {})),
    ];
    const t = setup({ lines: applied, past: { date: "Oct 26", stale: false } });
    expect(document.querySelector("[data-sc-lead] b")!.textContent).toBe(h.oldRunLead(3, "Oct 28"));
    act(() => t.rerender({ readOnly: true, past: { date: "Oct 26", stale: true } }));
    expect(document.querySelector("[data-sc-lead]")!.textContent).toContain(h.staleApplied(h.pair(3, 3), "Oct 28"));
    // No line says when: the run's day.
    act(() => t.rerender({ readOnly: false, past: { date: "Oct 26", stale: false }, lines: applied.map((l) => ({ ...l, verdictAt: null })) }));
    expect(document.querySelector("[data-sc-lead] b")!.textContent).toBe(h.oldRunLead(3, "Oct 26"));
  });

  it("says today for a set this visit applied, though the follow-up read never came (History B)", async () => {
    // The run's day is any day but today, so the lead can only say today by reading the write's own time.
    const today = historyDay(new Date().toISOString());
    const runDay = today === "Oct 26" ? "Oct 25" : "Oct 26";
    const t = setup({ lines: [...adds(5, (i) => ({ picked: i < 3 })), ...cuts(5, (i) => ({ picked: i < 3 }))], past: { date: runDay, stale: false } });
    t.actions.apply.mockResolvedValueOnce({ ok: true, itemIds: ["a0", "a1", "a2", "c0", "c1", "c2"] });
    await press(apply());
    await read();
    await press(within(screen.getByRole("dialog")).getByRole("button", { name: sc.confirm.apply(6) }));
    expect(document.querySelector("[data-sc-lead] b")!.textContent).toBe(h.oldRunLead(3, today));
  });

  it("same version with one row left: singular; with none left: the clause is left out at both widths", () => {
    const one = [
      ...adds(4, (i) => (i < 3 ? { verdict: "accepted", applySet: SET } : {})),
      ...cuts(3, () => ({ verdict: "accepted", applySet: SET })),
    ];
    const t = setup({ lines: one, past: { date: "Oct 26", stale: false, version: 4 } });
    expect(document.querySelector("[data-sc-lead-narrow]")!.textContent).toBe(" The other one is still pickable.");
    expect(document.querySelector("[data-sc-lead-wide]")!.textContent).toBe(" The other one is still pickable while the deck is on version 4.");
    const none = [...adds(3, () => ({ verdict: "accepted", applySet: SET })), ...cuts(3, () => ({ verdict: "accepted", applySet: SET }))];
    act(() => t.rerender({ lines: none }));
    expect(document.querySelector("[data-sc-lead]")!.textContent).toBe(h.oldRunLead(3, "Oct 26"));
    expect(document.querySelector("[data-sc-lead-wide]")).toBeNull();
    expect(h.oldRunRest(0)).toBe("");
    expect(h.oldRunRestVersion(0, 4)).toBe("");
  });

  it("stale (History C): the past-run note, no Picks and no bar, rows Added / Cut / Not picked, and what was applied when", () => {
    const lines = [
      ...adds(5, (i) => (i < 2 ? { verdict: "accepted", applySet: SET } : {})),
      ...cuts(5, (i) => (i < 2 ? { verdict: "accepted", applySet: SET } : {})),
    ];
    setup({ lines, readOnly: true, past: { date: "Oct 19", stale: true } });
    expect(document.querySelector("[data-sc-past-note]")!.textContent).toBe(tuningHubCopy.history.pastNoteUncounted);
    expect(document.querySelector("[data-sc-pick]")).toBeNull();
    expect(bar()).toBeNull();
    expect(document.querySelector("[data-sc-apply]")).toBeNull();
    expect(screen.getByRole("article", { name: "Card a0" }).textContent).toContain(sc.results.added);
    expect(screen.getByRole("article", { name: "Card c0" }).textContent).toContain(sc.results.cut);
    expect(screen.getByRole("article", { name: "Card a4" }).textContent).toContain(sc.results.notPicked);
    const lead = document.querySelector("[data-sc-lead]")!;
    expect(lead.textContent).toBe(`${h.staleLists(5, 5)}${h.staleApplied(h.pair(2, 2), "Oct 19")}`);
    expect(lead.querySelector("b")!.textContent).toBe(h.staleLists(5, 5));
    // The chip says what was applied, in quiet ink; the phone halves count the rows.
    const chip = document.querySelector('[data-sc-chip="add"]') as HTMLElement;
    expect(chip.textContent).toBe(sc.results.applied(2));
    expect(chip.style.color).toBe("var(--fg-muted)");
    expect(screen.getByRole("tab", { name: /Additions/ }).textContent).toContain("5");
  });

  it("stale with a counted list (History C): the note says how many cards the list has changed by", () => {
    setup({ readOnly: true, past: { date: "Oct 19", stale: true, moved: 7 } });
    expect(document.querySelector("[data-sc-past-note]")!.textContent).toBe(tuningHubCopy.history.pastNote(7));
    expect(tuningHubCopy.history.pastNote(7)).toBe("A past run, read-only. The list has changed by 7 cards since; nothing here can be applied now.");
  });

  it("stale with no count (a run saved before its list was stored): the uncounted note", () => {
    setup({ readOnly: true, past: { date: "Oct 19", stale: true, moved: null } });
    expect(document.querySelector("[data-sc-past-note]")!.textContent).toBe(tuningHubCopy.history.pastNoteUncounted);
  });

  it("stale with nothing applied: the lists alone, and no chip", () => {
    setup({ readOnly: true, past: { date: "Oct 19", stale: true } });
    expect(document.querySelector("[data-sc-lead]")!.textContent).toBe(h.staleListsOnly(5, 5));
    expect(document.querySelector("[data-sc-chip]")).toBeNull();
  });

  it("a set applied in this visit (Results-3 D) keeps its own lead, and the phone halves say what was applied", () => {
    setup({ lines: appliedLines() });
    expect(document.querySelector("[data-sc-past-note]")).toBeNull();
    expect(document.querySelector("[data-sc-side-by-side]")).toBeNull();
    expect(document.querySelector("[data-sc-lead]")!.textContent).toBe(sc.run.appliedLead(3, 4));
    expect(screen.getByRole("tab", { name: /Additions/ }).textContent).toContain(sc.results.applied(3));
  });
});

describe("the design-review fixes", () => {
  it("says what an all-in side asked for, and keeps the end lines on a run that finished short in front of the reader (Wait D, E)", () => {
    const both = [...adds(5), ...cuts(4)];
    const t = setup({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    const end = (side: string) => document.querySelector(`[data-sc-end="${side}"]`) as HTMLElement | null;
    expect(end("add")!.getAttribute("data-sc-end-state")).toBe("in");
    expect(end("add")!.textContent).toContain(sc.wait.askedFor(5));
    act(() => t.rerender({ live: null, startedAt: null, finishedHere: true }));
    expect(document.querySelector('[data-sc-notice="finished-short"]')).not.toBeNull();
    expect(end("cut")!.getAttribute("data-sc-end-state")).toBe("in");
    expect(end("cut")!.textContent).toContain(sc.wait.allIn(4));
    expect(end("cut")!.textContent).toContain(sc.wait.askedFor(5));
  });

  it("states the cut call's stored ask on the cuts' end line (follow-up c)", () => {
    // Five additions kept would imply an ask of 8; the cut call asked 15, and the line says so.
    const both = [...adds(5), ...cuts(4)];
    setup({ ask: ask(10), live: liveOf(both, { phase: "cuts", in: { add: true, cut: true }, cutAsk: 15 }), lines: both, startedAt: new Date() });
    const end = document.querySelector('[data-sc-end="cut"]') as HTMLElement;
    expect(end.textContent).toContain(sc.wait.askedFor(15));
  });

  it("drops the end lines once a full run is made", () => {
    const both = [...adds(5), ...cuts(5)];
    const t = setup({ live: liveOf(both, { phase: "cuts", in: { add: true, cut: false } }), lines: both, startedAt: new Date() });
    act(() => t.rerender({ live: null, startedAt: null, finishedHere: true }));
    expect(document.querySelector("[data-sc-end]")).toBeNull();
  });

  it("dims a whole row once its side is full, never a picked one", async () => {
    setup();
    for (const id of ["a0", "a1", "a2"]) await press(pick(id));
    const row = (id: string) => screen.getByRole("article", { name: `Card ${id}` });
    expect(row("a3").style.opacity).toBe("0.78");
    expect(row("a0").style.opacity).toBe("");
    expect(row("c0").style.opacity).toBe("");
  });

  it("strikes a cut's name only once it is made", () => {
    setup({ lines: [...adds(2, (i) => (i === 0 ? { verdict: "accepted", applySet: SET } : {})), ...cuts(2, (i) => (i === 0 ? { verdict: "accepted", applySet: SET } : {}))] });
    const name = (id: string) => screen.getByRole("article", { name: `Card ${id}` }).querySelector("button[aria-label]:not([data-sc-pick])") as HTMLElement;
    expect(name("c1").className).not.toContain("line-through");
    expect(name("c0").className).toContain("line-through");
  });

  it("draws only the quiet count with nothing picked, then the signed tally", async () => {
    setup();
    const tallyEl = () => document.querySelector("[data-sc-tally]") as HTMLElement;
    expect(document.querySelector("[data-sc-tally-quiet]")!.textContent).toBe(sc.run.nonePicked);
    expect(tallyEl().textContent).toBe(sc.run.nonePicked);
    await press(pick("a0"));
    expect(document.querySelector("[data-sc-tally-quiet]")).toBeNull();
    expect(tallyEl().textContent).toContain("+1 in");
  });

  it("says how many credits are left once a short run gave its credit back", () => {
    const report: ValidationReport = {
      askedCount: 0, survivedCount: 0, keptCount: 0, refunded: true,
      v2: { requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false } },
    };
    setup({ ask: ask(10), lines: [...adds(8), ...cuts(12)], report, credits: { left: 5, total: 5 } });
    expect(document.querySelector('[data-sc-short="refunded"]')!.textContent).toContain(sc.short.refundCreditLeft(1, 5, 5));
  });
});

describe("why these cards", () => {
  const whyReport = (why?: V2Why): ValidationReport => ({
    askedCount: 0, survivedCount: 0, keptCount: 0,
    v2: {
      requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false },
      charge: { outcome: "spent" }, ...(why ? { why } : {}),
    },
  });
  const WHY: V2Why = {
    lead: "Cheaper threats in, the clunky top end out.",
    add: [{ text: "Two are cheap threats, like " }, { card: "Card a1", oracleId: "o-a1" }, { text: "." }],
    cut: [{ text: "Two cost too much for what they do, like " }, { card: "Card c0", oracleId: "o-c0" }, { text: "." }],
  };
  const box = () => document.querySelector("[data-sc-why]") as HTMLElement | null;
  const sideLine = (side: "add" | "cut") => document.querySelector(`[data-sc-why-side="${side}"]`) as HTMLElement | null;
  const streaming = (n: number) => ({ ask: ask(n), live: liveOf(adds(2), { ask: ask(n) }), lines: adds(2), startedAt: new Date() });

  it("holds the box and both lists' lines while a run of N = WHY_MIN_N streams", () => {
    setup(streaming(WHY_MIN_N));
    expect(box()!.getAttribute("data-sc-why")).toBe("held");
    const region = screen.getByRole("region", { name: sc.whyBox.title });
    expect(region).toBe(box());
    expect(region.textContent).toContain(sc.whyBox.heldBox);
    for (const side of ["add", "cut"] as const) {
      expect(sideLine(side)!.getAttribute("data-sc-why-held")).toBe("true");
      expect(sideLine(side)!.textContent).toContain(sc.whyBox.heldSide);
    }
  });

  it("draws nothing while a run of N = WHY_MIN_N - 1 streams, and holds it from WHY_MIN_N", () => {
    const t = setup(streaming(WHY_MIN_N - 1));
    expect(box()).toBeNull();
    expect(sideLine("add")).toBeNull();
    expect(sideLine("cut")).toBeNull();
    act(() => t.rerender(streaming(WHY_MIN_N)));
    expect(box()!.getAttribute("data-sc-why")).toBe("held");
    expect(sideLine("add")).not.toBeNull();
  });

  it("fills the box and each list's line from the stored report, with the side lines' card links", () => {
    setup({ ask: ask(WHY_MIN_N), lines: [...adds(6), ...cuts(6)], report: whyReport(WHY) });
    const region = screen.getByRole("region", { name: sc.whyBox.title });
    expect(region.getAttribute("data-sc-why")).toBe("");
    expect(region.textContent).toContain(WHY.lead);
    expect(region.textContent).not.toContain(sc.whyBox.heldBox);
    const add = sideLine("add")!;
    expect(add.hasAttribute("data-sc-why-held")).toBe(false);
    expect(add.textContent).toContain("Two are cheap threats, like Card a1.");
    expect(within(add).getByRole("button", { name: "Card a1" }).getAttribute("data-flow-oracle")).toBe("o-a1");
    const cut = sideLine("cut")!;
    expect(cut.hasAttribute("data-sc-why-held")).toBe(false);
    expect(cut.textContent).toContain("Two cost too much for what they do, like Card c0.");
    expect(within(cut).getByRole("button", { name: "Card c0" }).getAttribute("data-flow-oracle")).toBe("o-c0");
  });

  it("draws no box and no side line when the finished run's report holds no why", () => {
    const t = setup({ ask: ask(WHY_MIN_N), lines: [...adds(6), ...cuts(6)], report: whyReport() });
    expect(box()).toBeNull();
    expect(sideLine("add")).toBeNull();
    expect(sideLine("cut")).toBeNull();
    act(() => t.rerender({ report: whyReport(WHY) }));
    expect(box()!.textContent).toContain(WHY.lead);
  });

  it("draws nothing on a run reopened from History that stored no why", () => {
    const t = setup({ ask: ask(WHY_MIN_N), lines: [...adds(6), ...cuts(6)], report: whyReport(), past: { date: "Oct 26", stale: false } });
    expect(box()).toBeNull();
    expect(sideLine("add")).toBeNull();
    expect(sideLine("cut")).toBeNull();
    act(() => t.rerender({ report: whyReport(WHY) }));
    expect(box()!.textContent).toContain(WHY.lead);
  });
});

describe("afterStaged", () => {
  const figures = new Map([
    ["d1:o-a", { built: 99, inDraft: true }],
    ["d1:o-b", { built: 99, inDraft: true }],
    ["d2:o-b", { built: 60, inDraft: false }],
  ]);
  it("takes each other staged pull from a source off that source's figures, never a pull of the same card", () => {
    const out = afterStaged(figures, [{ deckId: "d1", oracleId: "o-a" }]);
    expect(out.get("d1:o-a")).toEqual({ built: 99, inDraft: true });
    expect(out.get("d1:o-b")).toEqual({ built: 98, inDraft: true });
    expect(out.get("d2:o-b")).toEqual({ built: 60, inDraft: false });
  });
  // A pull of a card the source's draft already cut writes only a release: the deck keeps its size.
  it("does not count a staged pull whose card the source's draft already cut", () => {
    const cut = new Map([
      ["d1:o-a", { built: 98, inDraft: false }],
      ["d1:o-b", { built: 98, inDraft: true }],
    ]);
    const out = afterStaged(cut, [{ deckId: "d1", oracleId: "o-a" }]);
    expect(out.get("d1:o-b")).toEqual({ built: 98, inDraft: true });
    // The picker's "→ N cards" for B: 98 less B's own copy.
    const b = out.get("d1:o-b")!;
    expect(b.inDraft ? b.built - 1 : b.built).toBe(97);
  });

  it("does not count a staged pull whose figure was never read", () => {
    const out = afterStaged(new Map([["d1:o-b", { built: 98, inDraft: true }]]), [{ deckId: "d1", oracleId: "o-a" }]);
    expect(out.get("d1:o-b")!.built).toBe(98);
  });

  it("leaves the figures as read with nothing staged", () => {
    expect(afterStaged(figures, [])).toEqual(figures);
  });
});

describe("another flow's press in the bar (Precon Upgrade fresh start R2, call 11)", () => {
  const picks = (over: Partial<Props> = {}) => ({ lines: [...adds(3, () => ({ picked: true })), ...cuts(3, () => ({ picked: true }))], ask: ask(3), ...over });
  const flowPress = (over: Partial<NonNullable<Props["press"]>> = {}) => ({ label: (n: number) => `Start the deck with these ${n} swaps`, onPress: vi.fn(), ...over });

  it("takes the Apply place with its own words and sends the picked line ids, never the confirmation or the set apply", async () => {
    const p = flowPress();
    const t = setup({ ...picks(), press: p });
    expect(apply()).toHaveTextContent("Start the deck with these 3 swaps");
    await press(apply());
    expect(p.onPress).toHaveBeenCalledWith(["a0", "a1", "a2"], ["c0", "c1", "c2"]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(t.actions.apply).not.toHaveBeenCalled();
  });

  it("stays off on uneven counts, still in its own words, and never falls back to the confirmation", async () => {
    const p = flowPress();
    setup({ ...picks({ lines: [...adds(3, () => ({ picked: true })), ...cuts(3, (i) => ({ picked: i > 0 }))] }), press: p });
    expect(apply()).toHaveAttribute("aria-disabled", "true");
    expect(apply()).toHaveTextContent("Start the deck with these 3 swaps");
    await press(apply());
    expect(p.onPress).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("an off press says its note in the bar and does nothing; a pending one holds", async () => {
    const p = flowPress({ off: true, note: "The list changed." });
    const t = setup({ ...picks(), press: p });
    expect(within(bar()).getByRole("note")).toHaveTextContent("The list changed.");
    await press(apply());
    expect(p.onPress).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    const q = flowPress({ pending: true });
    t.rerender({ press: q });
    expect(apply()).toHaveAttribute("aria-busy", "true");
    await press(apply());
    expect(q.onPress).not.toHaveBeenCalled();
  });

  it("names the cap with none picked", () => {
    setup({ ...picks({ lines: [...adds(3), ...cuts(3)] }), press: flowPress() });
    expect(apply()).toHaveTextContent("Start the deck with these 3 swaps");
    expect(apply()).toHaveAttribute("aria-disabled", "true");
  });

  it("leaves out You asked when asked to, and draws it otherwise", () => {
    const { rerender } = setup({ ...picks(), youAsked: false });
    expect(document.querySelector("[data-sc-asked]")).toBeNull();
    rerender({ youAsked: true });
    expect(document.querySelector("[data-sc-asked]")).not.toBeNull();
  });
});

describe("a line with no reason (fresh start R2: an Upgrade cut kept before cuts carried one)", () => {
  it("draws no empty reason paragraph", () => {
    setup({ lines: [...adds(1), v2Line("c0", "cut", { rationale: "" })], ask: ask(1) });
    expect(screen.getByRole("article", { name: "Card c0" }).querySelector("p")).toBeNull();
    expect(screen.getByRole("article", { name: "Card a0" }).querySelector("p")).not.toBeNull();
  });
});

describe("the Maybeboard press (C8)", () => {
  const DECK = "00000000-0000-4000-8000-0000000000d1";
  const move = { ok: true, changed: true, undo: { op: "unpark", oracleId: "o-a0", source: "suggested", addedAt: null } };
  const draw = (boxed: string[] = [], maybeIds?: string[]) => render(
    <DeckMaybeProvider deckId={DECK} cards={boxed.map((id) => ({ oracleId: id, name: id, manaCost: null, typeLine: null, owned: false, imageUri: null }))}>
      <SuggestedChangesRun
        runId={RUN} ask={ask()} lines={[...adds(3), ...cuts(3)]} live={null} startedAt={null} report={maybeIds ? readReport(maybeIds) : null} permits={[2]}
        newestPriceAsOf={null} figures={{ typeCounts: {}, roles: [] }} drift={null}
        actions={{ apply: vi.fn(), undo: vi.fn(), pick: vi.fn(async () => ({ ok: true })), setBracket: vi.fn() } as never}
        onChanged={vi.fn(async () => null)} onAnnounce={vi.fn()} onNewRun={vi.fn()}
      />
    </DeckMaybeProvider>,
  );
  const readReport = (maybeIds: string[]): ValidationReport => ({
    askedCount: 3, survivedCount: 3, keptCount: 3,
    v2: { requestHash: "h", restrictions: { capCents: null, sets: [], ownedOnly: false }, in: { add: true, cut: true }, refilling: { add: false, cut: false }, maybeIds },
  });
  const send = (name: string) => screen.getByRole("button", { name: maybeCopy.sendAria(`Card ${name}`) });

  it("marks an addition the run found on the Maybeboard, still a line to pick, its lit square taking it off", async () => {
    for (const f of Object.values(maybeStub)) f.mockReset().mockResolvedValue(move);
    draw(["o-a0"], ["o-a0", "o-z"]);
    const line = screen.getByRole("article", { name: "Card a0" });
    expect(within(line).getAllByText(sc.maybe.from).length).toBeGreaterThan(0);
    expect(line.querySelector("[data-sc-sent]")).toBeNull();
    expect(line.querySelector("[data-sc-pick]")).not.toBeNull();
    const lit = within(line).getByRole("button", { name: maybeCopy.onBoardAria("Card a0") });
    expect(lit.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelectorAll("[data-sc-from-maybe]").length).toBe(line.querySelectorAll("[data-sc-from-maybe]").length);
    expect(document.querySelector("[data-sc-maybe-checked]")).toBeNull();
    await press(lit);
    expect(maybeStub.unpark).toHaveBeenCalledWith(DECK, "o-a0");
    // Off the box, the line still says where it came from, and its square sends it back.
    expect(send("a0")).toBeTruthy();
    expect(line.querySelector("[data-sc-from-maybe]")).not.toBeNull();
  });

  it("says the Maybeboard was checked when no addition came from it, and nothing when it held nothing", () => {
    draw(["o-z"], ["o-z"]);
    expect(document.querySelector("[data-sc-maybe-checked]")!.textContent).toBe(sc.maybe.checked(1));
    cleanup();
    draw();
    expect(document.querySelector("[data-sc-maybe-checked]")).toBeNull();
  });

  it("says an empty Maybeboard had nothing to pick from, only to a request that named it", () => {
    const run = (request: string, report: ValidationReport | null) => {
      cleanup();
      setup({ lines: [...adds(3), ...cuts(3)], ask: { ...ask(), request }, report });
      return document.querySelector("[data-sc-maybe-empty]")?.textContent ?? null;
    };
    expect(run("Use my maybeboard first", readReport([]))).toBe(sc.maybe.empty);
    expect(run("More ramp", readReport([]))).toBeNull();
    // Never read (an older run, or a failed read): it claims nothing.
    expect(run("Use my maybeboard first", null)).toBeNull();
    expect(run("Use my maybeboard first", readReport(["o-z"]))).toBeNull();
  });

  it("reads Sent for a card sent from the results, which the run did not find there", () => {
    draw(["o-a1"], ["o-z"]);
    const line = screen.getByRole("article", { name: "Card a1" });
    expect(line.querySelector("[data-sc-sent]")).not.toBeNull();
    expect(line.querySelector("[data-sc-from-maybe]")).toBeNull();
  });

  it("sends an addition to the box, never the deck, and a cut out of the 99", async () => {
    for (const f of Object.values(maybeStub)) f.mockReset().mockResolvedValue(move);
    draw();
    await press(send("a0"));
    expect(maybeStub.park).toHaveBeenCalledWith(DECK, "o-a0", "suggested");
    expect(maybeStub.out).not.toHaveBeenCalled();
    await press(send("c0"));
    expect(maybeStub.out).toHaveBeenCalledWith(DECK, "o-c0", "suggested");
    // No toast: the line itself reads Sent. (The draft announcer is a status region of its own and stays empty.)
    expect(screen.queryAllByRole("status").filter((el) => el.textContent)).toEqual([]);
  });

  it("reads Sent in the Pick's place with its own Undo, and counts toward no pick", () => {
    draw(["o-a0"]);
    const line = screen.getByRole("article", { name: "Card a0" });
    expect(line.querySelector("[data-sc-sent]")!.textContent).toContain(maybeCopy.sentTag);
    expect(line.textContent).toContain(maybeCopy.line.sentAdd);
    expect(line.querySelector("[data-sc-pick]")).toBeNull();
    expect(line.querySelector("[data-sc-send]")).toBeNull();
    expect(within(line).getByRole("button", { name: `${maybeCopy.undo.action} Card a0` })).toBeTruthy();
  });

  it("holds a sent line out of the picks even when it was picked", () => {
    for (const f of Object.values(maybeStub)) f.mockReset().mockResolvedValue(move);
    render(
      <DeckMaybeProvider deckId={DECK} cards={[{ oracleId: "o-a0", name: "a0", manaCost: null, typeLine: null, owned: false, imageUri: null }]}>
        <SuggestedChangesRun
          runId={RUN} ask={ask()} lines={[...adds(3, (i) => (i === 0 ? { picked: true } : {})), ...cuts(3)]} live={null} startedAt={null}
          report={null} permits={[2]} newestPriceAsOf={null} figures={{ typeCounts: {}, roles: [] }} drift={null}
          actions={{ apply: vi.fn(), undo: vi.fn(), pick: vi.fn(), setBracket: vi.fn() } as never}
          onChanged={vi.fn(async () => null)} onAnnounce={vi.fn()} onNewRun={vi.fn()}
        />
      </DeckMaybeProvider>,
    );
    expect(document.querySelector('[data-sc-line="add"][data-sc-picked]')).toBeNull();
  });
});
