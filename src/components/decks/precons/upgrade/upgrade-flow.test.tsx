import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { OfferedCommander, PanelRun, UpgradePanel } from "../../../../lib/precons/upgrade/run";
import { runKey } from "../../../../lib/precons/upgrade/targets";

const seen = vi.hoisted(() => vi.fn(async (_runId: string) => ({ ok: true })));
const picked = vi.hoisted(() => vi.fn(async (_runId: string, lineId: string, _p: boolean) => ({ ok: true as const, unpicked: [lineId] })));
vi.mock("../../../../lib/precons/upgrade/actions", () => ({ markUpgradeSeenAction: seen, pickUpgradeLineAction: picked, upgradeSetBracketAction: vi.fn(async () => null) }));
// The result's lists are Suggested changes' own (fresh start R2): their lines read the page's card details, which both mounts provide.
vi.mock("../../../cards/card-detail-context", async (importActual) => (await import("../../../../test/card-detail-mock")).withSplitHooks({
  ...(await importActual<typeof import("../../../cards/card-detail-context")>()),
  useCardDetail: () => ({ open: vi.fn(), registerSheet: () => () => {}, openOracleId: null, revealing: false, prefetch: () => {} }),
  useCardIntent: () => ({}),
}));
vi.mock("../../../../app/decks/actions", () => ({ pullCardFromDeck: vi.fn() }));
import { UpgradeFlow } from "./upgrade-flow";
import { checkInCopy } from "../../../../lib/copy/report";
import { preconUpgradeDeckCopy } from "../../../../lib/copy/precon-upgrade";
import { guidedBuildCopy } from "../../../../lib/copy/guided-build";
import { preconUpgradeCopy } from "../../../../lib/copy/precon-upgrade";

const strat = (key: string, label: string) => ({ key, label, blurb: `${label} blurb`, source: "edhrec" as const, backingIds: ["c1"], backing: [{ oracleId: "c1", name: "Card One" }] });
const lead = (key: string, name: string, strategies: ReturnType<typeof strat>[]): OfferedCommander => ({
  key, isFace: key === "rootha", cards: [{ oracleId: key, name, manaCost: "{2}{U}{R}", cmc: 4, typeLine: "Legendary Creature" }], line: `${name} line`, strategies,
});
const panel = (over: Partial<UpgradePanel> = {}): UpgradePanel => ({
  boxBracket: 2, boxPermits: [1, 2], figures: {},
  commanders: [lead("rootha", "Rootha", [strat("spellslinger", "Spells")]), lead("muddle", "Muddle", [strat("tokens", "Tokens")])],
  runs: [], listFp: "x", cards: {},
  allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null }, priceStore: null,
  ...over,
});
const run: PanelRun = {
  id: "r", status: "done", strategyKey: runKey("rootha", 3, "spellslinger"), strategyLabel: "Spells", refunded: false, createdAt: new Date("2026-11-10T12:00:00Z"), pricesAsOf: new Date("2026-11-10T12:00:00Z"), pairs: [],
  buyTotalCents: 0, bracketBefore: 2, bracketAfter: 3, bracketTarget: 3, listFp: "x", toBuy: { cards: 0, cents: 0, priced: 0 }, pricesDated: { behind: false, when: "Monday" }, owned: 0, themes: {}, deck: null, seenAt: new Date("2026-11-10T12:01:00Z"), unpicked: [],
};
const open = (p = panel(), extra: Partial<Parameters<typeof UpgradeFlow>[0]> = {}) =>
  render(<UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={p} art={new Map()} onClose={() => {}} {...extra} />);
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

describe("UpgradeFlow", () => {
  it("opens on what to expect with no pick and no tracker", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Upgrade Prismari Artistry" })).toBeInTheDocument();
    expect(screen.getByText(/We swap 12 to 18 cards/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("list", { name: preconUpgradeCopy.flow.stepsLabel })).toBeNull();
    expect(screen.getByRole("button", { name: "Next · Commander" })).toBeEnabled();
  });

  it("preselects nothing: Next stays off until a commander is chosen", () => {
    open();
    press("Next · Commander");
    expect(screen.getAllByRole("radio").every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    expect(screen.getByRole("button", { name: guidedBuildCopy.sheet.next.bracket })).toBeDisabled();
    expect(screen.getByText(preconUpgradeCopy.commander.none)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Muddle/ }));
    expect(screen.getByRole("button", { name: guidedBuildCopy.sheet.next.bracket })).toBeEnabled();
  });

  it("offers the box's bracket and those above it, the box's own marked, and preselects none", () => {
    open(panel({ boxBracket: 3 }));
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    const rungs = screen.getAllByRole("radio");
    expect(rungs.map((r) => r.getAttribute("data-bracket"))).toEqual(["3", "4"]);
    expect(rungs.every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    expect(within(rungs[0]).getByText(preconUpgradeCopy.bracket.boxOwn)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: guidedBuildCopy.press.guided })).toBeDisabled();
  });

  it("skips a one-option Commander step and a Bracket step for a box at 4", () => {
    open(panel({ boxBracket: 4, commanders: [lead("rootha", "Rootha", [strat("spellslinger", "Spells")])] }));
    expect(screen.getByRole("button", { name: guidedBuildCopy.press.guided })).toBeInTheDocument();
    press(guidedBuildCopy.press.guided);
    expect(screen.getByText("Worked out for Rootha at bracket 4, from the deck’s own cards.")).toBeInTheDocument();
  });

  it("walks to the confirm, which is off while the run is not wired, and a new commander clears the strategy", () => {
    open();
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
    expect(screen.getByText(/uses 2 · /)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upgrade toward Spells" })).toBeDisabled();
    // Back to Commander through the tracker, and a different one drops the strategy.
    fireEvent.click(screen.getByRole("button", { name: /Commander/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Muddle/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    press(guidedBuildCopy.press.guided);
    expect(screen.getByText(preconUpgradeCopy.strategy.none)).toBeInTheDocument();
  });

  it("presses the confirm with the three picks once the run is wired", () => {
    const onConfirm = vi.fn();
    open(panel(), { onConfirm });
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
    press("Upgrade toward Spells");
    expect(onConfirm).toHaveBeenCalledWith({ commander: "rootha", bracket: 3, strategy: "spellslinger" });
  });

  it("turns the foot into the ask when these picks match a kept run", () => {
    open(panel({ runs: [run] }), { onConfirm: vi.fn() });
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
    expect(screen.getByText(/You ran Spells with Rootha at bracket 3 on Nov 10/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: preconUpgradeCopy.same.run })).toBeInTheDocument();
  });

  it("disables the press and says why when no credits are left", () => {
    open(panel({ allowance: { used: 5, limit: 5, reopensAt: null, nextAt: null } }), { onConfirm: vi.fn() });
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
    expect(screen.getByRole("button", { name: "Upgrade toward Spells" })).toBeDisabled();
  });

  it("says a run needs 2 when one free credit is left, instead of the spent line", () => {
    open(panel({ allowance: { used: 4, limit: 5, reopensAt: null, nextAt: null } }), { onConfirm: vi.fn() });
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
    expect(screen.getByText(preconUpgradeCopy.strategy.freeOnly)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upgrade toward Spells" })).toBeDisabled();
  });

  describe("after the press", () => {
    const strategyPicks = { commander: "rootha", bracket: 3 as const, strategy: "spellslinger" };
    const twelve = [0, 1].map((n) => ({ cutId: `c${n}`, cut: `Cut ${n}`, addId: `a${n}`, add: `Add ${n}`, addCents: 100, reason: "r", cutReason: null, position: n }));
    const done = { ...run, pairs: twelve, themes: {} };

    it("draws the wait, with the press waiting (look kept, busy, never disabled) and the credits held", () => {
      open(panel(), { view: { kind: "wait", picks: strategyPicks, startedAt: Date.now() }, onConfirm: vi.fn() });
      expect(screen.getByText("Finding swaps toward Spells")).toBeInTheDocument();
      expect(screen.getByText(preconUpgradeCopy.wait.held)).toBeInTheDocument();
      const press = screen.getByRole("button", { name: "Upgrade toward Spells" });
      expect(press).not.toBeDisabled();
      expect(press).toHaveAttribute("aria-busy", "true");
      expect(press).toHaveAttribute("aria-disabled", "true");
      expect(press.className).not.toContain("bg-[color:var(--elevated)]");
    });

    it("a failed run keeps the picks and offers Try again", () => {
      const onRetry = vi.fn();
      open(panel(), { view: { kind: "failed", picks: strategyPicks }, onRetry });
      expect(screen.getByText(preconUpgradeCopy.failed.line)).toBeInTheDocument();
      press(preconUpgradeCopy.failed.retry);
      expect(onRetry).toHaveBeenCalledOnce();
    });

    it("a result carries the Start press off until it is wired, and Try another strategy returns to the strategy with the commander and bracket kept", () => {
      open(panel({ runs: [done] }), { view: { kind: "results", runId: "r" }, onConfirm: vi.fn() });
      expect(screen.getByRole("dialog", { name: preconUpgradeCopy.flow.resultTitle })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Start the deck with these 2 swaps" })).toHaveAttribute("aria-disabled", "true");
      press(/Try another strategy/);
      expect(screen.getByText("Worked out for Rootha at bracket 3, from the deck’s own cards.")).toBeInTheDocument();
      expect(screen.getAllByRole("radio").every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    });

    it("starts a deck from a result once Start is wired", () => {
      const onStart = vi.fn();
      open(panel({ runs: [done] }), { view: { kind: "results", runId: "r" }, onStart });
      press("Start the deck with these 2 swaps");
      expect(onStart).toHaveBeenCalledWith("r", { adds: ["a0", "a1"], cuts: ["c0", "c1"] });
    });

    it("fresh start R2: the press is in the lists' bar, there is no foot, and Try another strategy follows the lists", () => {
      open(panel({ runs: [done] }), { view: { kind: "results", runId: "r" }, onStart: vi.fn() });
      const bar = document.querySelector("[data-sc-bar]") as HTMLElement;
      expect(within(bar).getByRole("button", { name: "Start the deck with these 2 swaps" })).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Start the deck/ })).toHaveLength(1);
      expect(bar.compareDocumentPosition(screen.getByRole("button", { name: /Try another strategy/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("fresh start R2: starts with only the adds and cuts picked, and turns the press off on uneven counts", async () => {
      const onStart = vi.fn();
      const onPicked = vi.fn();
      open(panel({ runs: [done] }), { view: { kind: "results", runId: "r" }, onStart, onPicked });
      fireEvent.click(screen.getByRole("button", { name: "✓ Picked Add 0" }));
      await vi.waitFor(() => expect(onPicked).toHaveBeenCalledWith("r", ["a-a0"]));
      expect(picked).toHaveBeenCalledWith("r", "a-a0", false);
      // One add out, both cuts in: uneven, so the press is off.
      press("Start the deck with these 2 swaps");
      expect(onStart).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "✓ Picked Cut 1" }));
      press("Start the deck with these 1 swaps");
      expect(onStart).toHaveBeenCalledWith("r", { adds: ["a1"], cuts: ["c0"] });
    });

    it("opens the kept run of the same picks from the ask, free", () => {
      open(panel({ runs: [done] }), { onConfirm: vi.fn() });
      press("Next · Commander");
      fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
      press(guidedBuildCopy.sheet.next.bracket);
      fireEvent.click(screen.getAllByRole("radio")[1]);
      press(guidedBuildCopy.press.guided);
      fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
      press(/Open Nov 10/);
      expect(screen.getByRole("dialog", { name: preconUpgradeCopy.flow.resultTitle })).toBeInTheDocument();
    });
  });

  describe("History", () => {
    const old = { ...run, id: "old", strategyKey: runKey("muddle", 2, "tokens"), strategyLabel: "Tokens", bracketTarget: 2, createdAt: new Date("2026-11-09T12:00:00Z"), pairs: [], themes: {} };

    it("draws the link only once a kept run exists", () => {
      const first = open();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
      first.unmount();
      open(panel({ runs: [run] }));
      expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
    });

    it("lists every kept run newest first by month, opens one with a way back, and starts a new upgrade", () => {
      open(panel({ runs: [old, run] }));
      press("History");
      expect(screen.getByText(preconUpgradeCopy.history.sub)).toBeInTheDocument();
      const rows = screen.getAllByRole("button", { name: /led by/ });
      expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Spells · led by Rootha · bracket 3"), expect.stringContaining("Tokens · led by")]);
      const body = screen.getByRole("dialog").querySelector<HTMLElement>(".overflow-y-auto")!;
      body.scrollTop = 250;
      fireEvent.scroll(body);
      fireEvent.click(rows[0]);
      expect(body.scrollTop).toBe(0);
      // An unused run draws no note (addendum fresh start, call 5).
      expect(document.querySelector("[data-used-note]")).toBeNull();
      expect(screen.queryByRole("list", { name: preconUpgradeCopy.flow.stepsLabel })).toBeNull();
      press(preconUpgradeCopy.history.back);
      expect(screen.getByText(preconUpgradeCopy.history.sub)).toBeInTheDocument();
      // Back to the list, at the row that was pressed.
      expect(body.scrollTop).toBe(250);
      press(preconUpgradeCopy.history.newUpgrade);
      expect(screen.getByText(/We swap 12 to 18 cards/)).toBeInTheDocument();
    });

    it("New upgrade starts with nothing picked, whatever was picked before", () => {
      open(panel({ runs: [run] }), { view: { kind: "results", runId: "r" } });
      press("History");
      press(preconUpgradeCopy.history.newUpgrade);
      press("Next · Commander");
      expect(screen.getAllByRole("radio").every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    });

    it("names the lead by its short name and leaves out a bracket it does not know", () => {
      open(panel({ runs: [{ ...run, bracketTarget: null, bracketAfter: null, strategyKey: runKey("rootha", 3, "spellslinger") }] }));
      press("History");
      expect(screen.getByText("Spells · led by Rootha")).toBeInTheDocument();
    });

    it("lists a short run with its credits back", () => {
      open(panel({ runs: [{ ...run, refunded: true, pairs: twelveCards(9) }] }));
      press("History");
      expect(document.querySelector("[data-run-went]")!.textContent).toBe("9 swaps · credits back · no deck yet");
    });

    it("says where each run went, with the same row as the start screen (call 4)", () => {
      open(panel({ runs: [{ ...run, deck: { id: "d1", name: "Prismari Artistry" } }, { ...old, refunded: true, pairs: twelveCards(9) }] }));
      const startRow = document.querySelector("[data-last-run] [data-run-went]")!;
      expect(startRow.textContent).toBe("0 swaps · in Prismari Artistry");
      press("History");
      const went = [...document.querySelectorAll("[data-run-went]")];
      expect(went.map((w) => w.textContent)).toEqual(["0 swaps · in Prismari Artistry", "9 swaps · credits back · no deck yet"]);
      // `no deck yet` alone takes the accent ink; `in <deck>` stays in the line's faint.
      const notYet = within(went[1] as HTMLElement).getByText(preconUpgradeCopy.history.notYet);
      expect(notYet.className).toContain("text-[color:var(--accent-text)]");
      expect(went[0].querySelector("[class*='accent-text']")).toBeNull();
      // The line wraps on a phone rather than cutting the deck's name.
      expect(went[0].className).not.toContain("truncate");
      // The newest run keeps the stronger edge in both lists.
      expect(document.querySelectorAll("[data-run-row]")[0].className).toContain("border-[color:var(--border-strong)]");
      expect(document.querySelectorAll("[data-run-row]")[1].className).toContain("border-[color:var(--border)]");
    });

    it("a run in a deck opened from History keeps ‹ History, with the note and its press live", () => {
      open(panel({ runs: [{ ...run, pairs: twelveCards(1), deck: { id: "d1", name: "Prismari Artistry" } }] }), { onStart: vi.fn() });
      press("History");
      fireEvent.click(screen.getAllByRole("button", { name: /led by/ })[0]);
      expect(screen.getByText("Already in Prismari Artistry. Opening it again uses no credit.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: preconUpgradeCopy.history.back })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: preconUpgradeCopy.history.backLink })).toBeNull();
      expect(screen.getByRole("button", { name: "Start the deck with these 1 swaps" })).not.toHaveAttribute("aria-disabled");
    });
  });

  describe("the start screen (addendum fresh start)", () => {
    const old = { ...run, id: "old", strategyLabel: "Tokens", strategyKey: runKey("muddle", 2, "tokens"), bracketTarget: 2, createdAt: new Date("2026-11-09T12:00:00Z") };

    it("draws Your last upgrade over the intro's lead for the newest kept run, with the History link, and the intro as shipped", () => {
      open(panel({ runs: [old, run] }));
      const block = document.querySelector("[data-last-run]")!;
      expect(within(block as HTMLElement).getByText(preconUpgradeCopy.history.kicker).className).toContain("font-mono");
      expect(block.querySelectorAll("[data-run-row]")).toHaveLength(1);
      expect(block.querySelector("[data-run-row]")!.getAttribute("data-run-row")).toBe("r");
      expect(block.querySelector("[data-run-row]")!.className).toContain("border-[color:var(--border-strong)]");
      // Above the lead: the block comes before the intro's text in the body.
      const lead = screen.getByText(/We swap 12 to 18 cards/);
      expect(block.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next · Commander" })).toBeInTheDocument();
    });

    it("draws no block and no History link when no run is kept", () => {
      open();
      expect(document.querySelector("[data-last-run]")).toBeNull();
      expect(screen.queryByText(preconUpgradeCopy.history.kicker)).toBeNull();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
    });

    it("opens the row's run with ‹ Back to the start screen: no tracker, no History link, and no note for an unused run", () => {
      const onStart = vi.fn();
      open(panel({ runs: [{ ...run, pairs: twelveCards(1) }] }), { onStart });
      fireEvent.click(document.querySelector("[data-last-run] button")!);
      expect(screen.getByRole("dialog", { name: preconUpgradeCopy.flow.resultTitle })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: preconUpgradeCopy.history.backLink })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: preconUpgradeCopy.history.back })).toBeNull();
      expect(screen.queryByRole("button", { name: "History" })).toBeNull();
      expect(screen.queryByRole("list", { name: preconUpgradeCopy.flow.stepsLabel })).toBeNull();
      expect(document.querySelector("[data-used-note]")).toBeNull();
      press("Start the deck with these 1 swaps");
      expect(onStart).toHaveBeenCalledWith("r", { adds: ["a0"], cuts: ["c0"] });
      press(preconUpgradeCopy.history.backLink);
      expect(screen.getByText(preconUpgradeCopy.history.kicker)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
    });

    it("a run already in a deck opens under the dashed note, its press live", () => {
      open(panel({ runs: [{ ...run, pairs: twelveCards(1), deck: { id: "d1", name: "Prismari Artistry" } }] }), { onStart: vi.fn() });
      fireEvent.click(document.querySelector("[data-last-run] button")!);
      const note = document.querySelector("[data-used-note]")!;
      expect(note.textContent).toBe("Already in Prismari Artistry. Opening it again uses no credit.");
      expect(note.className).toContain("border-dashed");
      expect(screen.getByRole("button", { name: "Start the deck with these 1 swaps" })).not.toHaveAttribute("aria-disabled");
    });

    it("a fresh result keeps its History link and tracker, and draws no note even for a run in a deck", () => {
      open(panel({ runs: [{ ...run, pairs: twelveCards(1), deck: { id: "d1", name: "Prismari Artistry" } }] }), { view: { kind: "results", runId: "r" } });
      expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: preconUpgradeCopy.history.backLink })).toBeNull();
      expect(document.querySelector("[data-used-note]")).toBeNull();
    });

    it("History's New upgrade returns to the start screen", () => {
      open(panel({ runs: [run] }), { view: { kind: "results", runId: "r" } });
      press("History");
      press(preconUpgradeCopy.history.newUpgrade);
      expect(screen.getByText(preconUpgradeCopy.history.kicker)).toBeInTheDocument();
    });
  });
});

const twelveCards = (n: number) => Array.from({ length: n }, (_, i) => ({ cutId: `c${i}`, cut: `Cut ${i}`, addId: `a${i}`, add: `Add ${i}`, addCents: 100, reason: "r", cutReason: null, position: i }));

describe("UpgradeFlow on the deck page (A2c): Apply in place of Start", () => {
  const applyOn = (over: Partial<NonNullable<Parameters<typeof UpgradeFlow>[0]["apply"]>> = {}) => ({ nextVersion: 1, onApply: vi.fn(), pending: false, refusals: {}, ...over });
  const withPairs = (over: Partial<PanelRun> = {}) => panel({ runs: [{ ...run, pairs: twelveCards(1), ...over }] });

  it("says the intro's last line in the deck's words, with the version the commit makes", () => {
    open(panel(), { apply: applyOn({ nextVersion: 2 }) });
    expect(screen.getByText(preconUpgradeDeckCopy.introVersions(2).head)).toBeInTheDocument();
    expect(screen.getByText(/you commit them as v2\./)).toBeInTheDocument();
    expect(screen.queryByText(/start a deck from it/)).toBeNull();
  });

  it("applies the shown result with one press, and holds the press while it is out", () => {
    const a = applyOn();
    const p = withPairs();
    const { rerender } = open(p, { view: { kind: "results", runId: "r" }, apply: a });
    expect(screen.queryByRole("button", { name: /Start the deck/ })).toBeNull();
    press("Apply these 1 swaps");
    expect(a.onApply).toHaveBeenCalledWith("r", { adds: ["a0"], cuts: ["c0"] });
    rerender(<UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={p} art={new Map()} onClose={() => {}} view={{ kind: "results", runId: "r" }} apply={{ ...a, pending: true }} />);
    expect(screen.getByRole("button", { name: "Applying…" })).toHaveAttribute("aria-disabled", "true");
  });

  it("turns the press off with the line saying why when the list moved", () => {
    open(withPairs({ listFp: "old" }), { view: { kind: "results", runId: "r" }, apply: applyOn() });
    expect(screen.getByRole("note")).toHaveTextContent("so its swaps can’t apply to this deck");
    expect(screen.getByRole("button", { name: "Apply these 1 swaps" })).toHaveAttribute("aria-disabled", "true");
  });

  it("says a refusal only for the run it was about", () => {
    open(withPairs(), { view: { kind: "results", runId: "r" }, apply: applyOn({ refusals: { r: preconUpgradeDeckCopy.locked } }) });
    expect(screen.getByRole("note")).toHaveTextContent("Unlock it to apply the swaps.");
    expect(screen.getByRole("button", { name: "Apply these 1 swaps" })).toHaveAttribute("aria-disabled", "true");
    cleanup();
    openAnotherRun();
  });
});

function openAnotherRun() {
  // Another run, with no refusal recorded for it: its press is on.
  const other = { ...run, id: "r2", pairs: twelveCards(1) };
  render(<UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={panel({ runs: [other] })} art={new Map()} onClose={() => {}} view={{ kind: "results", runId: "r2" }} apply={{ nextVersion: 1, onApply: vi.fn(), pending: false, refusals: { r: "x" } }} />);
  expect(screen.getByRole("button", { name: "Apply these 1 swaps" })).not.toHaveAttribute("aria-disabled");
}

describe("UpgradeFlow's close (fresh start: the next press follows the opening rule, not where the player went)", () => {
  it("closing from History closes with nothing to report", () => {
    const onClose = vi.fn();
    const p = panel({ runs: [{ ...run, pairs: twelveCards(1) }] });
    render(<UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={p} art={new Map()} onClose={onClose} view={{ kind: "results", runId: "r" }} />);
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenLastCalledWith();
  });
});

describe("UpgradeFlow's wait (Hugh's bug a)", () => {
  it("draws v2's firefly round the wait box while the run is out, and not on a result", () => {
    const { unmount } = open(panel(), { view: { kind: "wait", picks: { commander: "rootha", bracket: 3, strategy: "spellslinger" }, startedAt: Date.now() } });
    expect(screen.getByRole("status").className).toContain("ai-sweep");
    unmount();
    open(panel({ runs: [{ ...run, pairs: twelveCards(1) }] }), { view: { kind: "results", runId: "r" } });
    expect(document.querySelector(".ai-sweep")).toBeNull();
  });
});

describe("UpgradeFlow's bare close on every step (addendum A3)", () => {
  const picks = { commander: "rootha", bracket: 3 as const, strategy: "spellslinger" };
  const withPairs = panel({ runs: [{ ...run, pairs: twelveCards(1) }] });
  const theClose = () => {
    const xs = screen.getAllByRole("button", { name: "Close" });
    // One ✕ in the window, never a second one, and never a foot press that only closes.
    expect(xs).toHaveLength(1);
    return xs[0];
  };
  const isBare = (x: HTMLElement) => {
    expect(x).toHaveTextContent("✕");
    // SocialModal's: a 44 × 44 hit, 15px in --fg-muted, pulled to the padding edge, drawn at both widths and with no plate.
    for (const c of ["h-[44px]", "w-[44px]", "text-[15px]", "text-[color:var(--fg-muted)]", "-mr-[10px]", "flex", "border-0", "bg-transparent"]) expect(x.className).toContain(c);
    for (const c of ["hidden", "md:flex", "rounded-full", "border-solid"]) expect(x.className.split(/\s+/)).not.toContain(c);
  };
  const toStrategy = () => {
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
  };

  it("focuses the ✕ when the window opens", () => {
    open();
    expect(theClose()).toHaveFocus();
  });

  it("focuses the ✕, not the History link before it, when a past run exists", () => {
    open(panel({ runs: [run] }));
    expect(screen.getByRole("button", { name: "History" })).toBeInTheDocument();
    expect(theClose()).toHaveFocus();
  });

  it("the intro: the ✕, and no Not now; Next is the foot's one press", () => {
    const onClose = vi.fn();
    open(panel(), { onClose });
    isBare(theClose());
    expect(screen.queryByRole("button", { name: checkInCopy.notNow })).toBeNull();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.getByRole("button", { name: "Next · Commander" }).className).toContain("flex-1");
    fireEvent.click(theClose());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("Commander, Bracket and Strategy: the ✕, and Back stays", () => {
    open();
    press("Next · Commander");
    isBare(theClose());
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    isBare(theClose());
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    isBare(theClose());
    press("Back");
    expect(screen.getByRole("button", { name: guidedBuildCopy.press.guided })).toBeInTheDocument();
  });

  it("Strategy's same-picks ask: the ✕, and its two presses as shipped", () => {
    open(panel({ runs: [run] }), { onConfirm: vi.fn() });
    toStrategy();
    expect(screen.getByRole("button", { name: preconUpgradeCopy.same.run })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open Nov 10/ })).toBeInTheDocument();
    isBare(theClose());
  });

  it("the Wait: the ✕ closes, its Back is gone, and the waiting press is the foot's one, full width on a phone", () => {
    const onClose = vi.fn();
    open(panel(), { view: { kind: "wait", picks, startedAt: Date.now() }, onClose });
    isBare(theClose());
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    const pressOff = screen.getByRole("button", { name: "Upgrade toward Spells" });
    expect(pressOff).toHaveAttribute("aria-busy", "true");
    expect(pressOff.className).toContain("flex-1");
    expect(screen.getByText(preconUpgradeCopy.wait.held)).toBeInTheDocument();
    fireEvent.click(theClose());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("the failed run: the ✕, and its Back (to Strategy) stays", () => {
    open(panel(), { view: { kind: "failed", picks }, onRetry: vi.fn() });
    isBare(theClose());
    press("Back");
    expect(screen.getByText("Worked out for Rootha at bracket 3, from the deck’s own cards.")).toBeInTheDocument();
  });

  it("a result: History just before the ✕", () => {
    open(withPairs, { view: { kind: "results", runId: "r" } });
    const x = theClose();
    isBare(x);
    expect(screen.getByRole("button", { name: "History" }).nextElementSibling).toBe(x);
  });

  it("History: the ✕, ‹ Back stays, its Close is gone and New upgrade goes full width on a phone", () => {
    open(withPairs, { view: { kind: "results", runId: "r" } });
    press("History");
    isBare(theClose());
    expect(screen.getByRole("button", { name: preconUpgradeCopy.history.backLink })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: preconUpgradeCopy.history.newUpgrade }).className).toContain("flex-1");
    // The ✕ is the only press named Close.
    expect(screen.getAllByRole("button").filter((b) => b.textContent === "Close")).toHaveLength(0);
  });

  it("a past result opened from History: the ✕, and ‹ History stays", () => {
    open(withPairs);
    press("History");
    fireEvent.click(screen.getAllByRole("button", { name: /led by/ })[0]);
    isBare(theClose());
    expect(screen.getByRole("button", { name: preconUpgradeCopy.history.back })).toBeInTheDocument();
  });
});

describe("UpgradeFlow: the credits path (addendum credits)", () => {
  const one = { used: 0, limit: 1, reopensAt: null, nextAt: null };
  const zero = { used: 1, limit: 1, reopensAt: new Date("2026-11-13T02:01:00Z"), nextAt: new Date("2026-11-13T02:01:00Z") };
  const toStrategy = () => {
    press("Next · Commander");
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    press(guidedBuildCopy.sheet.next.bracket);
    fireEvent.click(screen.getAllByRole("radio")[1]);
    press(guidedBuildCopy.press.guided);
    fireEvent.click(screen.getByRole("radio", { name: /Spells/ }));
  };
  afterEach(() => { cleanup(); window.sessionStorage.clear(); });

  it("C1a: 1 free credit, payments on: the intro says the shortfall with the link, no standing line, Next stays on", () => {
    open(panel({ allowance: { ...one, payments: true } }));
    expect(screen.getByText(preconUpgradeCopy.intro.shortMore)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Get more credits/ })).toHaveAttribute("href", "/credits");
    expect(screen.queryByText(/this run uses 2/)).toBeNull();
    expect(screen.getByRole("button", { name: "Next · Commander" })).toBeEnabled();
  });

  it("C1b: payments off: the off sentence and no link", () => {
    open(panel({ allowance: one }));
    expect(screen.getByText(preconUpgradeCopy.intro.shortOff)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Get more credits/ })).toBeNull();
  });

  it("C2c: 0 credits, payments on: the press line is freeOnly with the link, never the reset time", () => {
    open(panel({ allowance: { ...zero, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    expect(screen.getByText(preconUpgradeCopy.strategy.freeOnly)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Get more credits/ })).toBeInTheDocument();
    expect(screen.queryByText(/reset at/)).toBeNull();
    expect(screen.getByRole("button", { name: "Upgrade toward Spells" })).toBeDisabled();
  });

  it("weekly free credits at the daily limit: the press line says the same, with no link to buy more", () => {
    open(panel({ allowance: { used: 2, limit: 3, reopensAt: null, nextAt: zero.nextAt, weekly: true, pack: 40, paidUsedToday: 20, paidLimit: 20, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    expect(screen.getByText(preconUpgradeCopy.strategy.shortWeekly)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Get more credits/ })).toBeNull();
  });

  it("a daily limit of 5 with 1 left is not the shortfall: the intro keeps its standing line", () => {
    open(panel({ allowance: { used: 4, limit: 5, reopensAt: null, nextAt: null, payments: true } }));
    expect(screen.queryByText(/you’ll need more credits/)).toBeNull();
    expect(screen.getByText(/this run uses 2/)).toBeInTheDocument();
  });

  it("weekly free credits: with 1 of 3 left the intro and the press line say 2 can't be spent, never that a free credit covers 1", () => {
    open(panel({ allowance: { used: 2, limit: 3, reopensAt: null, nextAt: zero.nextAt, weekly: true, payments: true } }), { onConfirm: vi.fn() });
    expect(screen.getByText(preconUpgradeCopy.intro.shortWeekly)).toBeInTheDocument();
    toStrategy();
    expect(screen.getByText(preconUpgradeCopy.strategy.shortWeekly)).toBeInTheDocument();
  });

  it("G22: Get more credits keeps the picks, and the next open is at Strategy with them and the press on", () => {
    open(panel({ allowance: { ...one, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    fireEvent.click(screen.getByRole("link", { name: /Get more credits/ }));
    cleanup();
    open(panel({ allowance: { ...one, pack: 40, paidUsedToday: 0, paidLimit: 20, payments: true } }), { onConfirm: vi.fn() });
    expect(screen.getByRole("radio", { name: /Spells/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Upgrade toward Spells" })).toBeEnabled();
  });

  it("G22: a confirmed run forgets the picks", () => {
    const onConfirm = vi.fn();
    open(panel({ allowance: { ...one, payments: true } }), { onConfirm });
    toStrategy();
    fireEvent.click(screen.getByRole("link", { name: /Get more credits/ }));
    cleanup();
    open(panel({ allowance: { ...one, pack: 40, paidUsedToday: 0, paidLimit: 20, payments: true } }), { onConfirm });
    press("Upgrade toward Spells");
    expect(onConfirm).toHaveBeenCalledWith({ commander: "rootha", bracket: 3, strategy: "spellslinger" });
    cleanup();
    open(panel({ allowance: { ...one, payments: true } }));
    expect(screen.getByRole("button", { name: "Next · Commander" })).toBeInTheDocument();
  });

  it("G22: the kept picks serve one return: closed at Strategy, the next open is the intro", () => {
    open(panel({ allowance: { ...one, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    fireEvent.click(screen.getByRole("link", { name: /Get more credits/ }));
    cleanup();
    open(panel({ allowance: { ...one, payments: true } }));
    expect(screen.getByRole("radio", { name: /Spells/ })).toBeChecked();
    cleanup();
    open(panel({ allowance: { ...one, payments: true } }));
    expect(screen.getByRole("button", { name: "Next · Commander" })).toBeInTheDocument();
  });

  it("G22: a flow that may be back from Credits reads the panel again once as it opens", () => {
    const onReread = vi.fn();
    open(panel({ allowance: { ...one, payments: true } }), { onReread });
    expect(onReread).toHaveBeenCalledTimes(1);
    cleanup();
    const funded = vi.fn();
    open(panel({ allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null } }), { onReread: funded });
    expect(funded).not.toHaveBeenCalled();
  });

  it("a paid limit that is shut keeps the shipped freeOnly line, with no Get more credits", () => {
    open(panel({ allowance: { ...one, pack: 5, paidUsedToday: 20, paidLimit: 20, payments: true } }), { onConfirm: vi.fn() });
    expect(screen.queryByText(/you’ll need more credits/)).toBeNull();
    toStrategy();
    expect(screen.getByText(preconUpgradeCopy.strategy.freeOnly)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Get more credits/ })).toBeNull();
  });

  it("G22: a run in flight opens on its wait and leaves the kept picks for later", () => {
    open(panel({ allowance: { ...one, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    fireEvent.click(screen.getByRole("link", { name: /Get more credits/ }));
    cleanup();
    open(panel({ allowance: { ...one, payments: true } }), { view: { kind: "wait", picks: { commander: "rootha", bracket: 3, strategy: "spellslinger" }, startedAt: Date.now() } });
    expect(window.sessionStorage.length).toBe(1);
  });

  it("G22: a modified click on Get more credits keeps nothing (Credits opens in another tab)", () => {
    open(panel({ allowance: { ...one, payments: true } }), { onConfirm: vi.fn() });
    toStrategy();
    fireEvent.click(screen.getByRole("link", { name: /Get more credits/ }), { metaKey: true });
    expect(window.sessionStorage.length).toBe(0);
  });

  it("G22: storage that throws keeps nothing and the flow still opens on its intro", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    open(panel({ allowance: one }));
    expect(screen.getByRole("button", { name: "Next · Commander" })).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe("UpgradeFlow marks a shown result seen (fresh start 1/4)", () => {
  afterEach(() => { cleanup(); seen.mockClear(); });

  it("marks a done result it shows whose seenAt is null, once, even when the flow comes back to it", () => {
    const unseen = panel({ runs: [{ ...run, seenAt: null }] });
    const { rerender } = open(unseen, { view: { kind: "results", runId: "r" }, onConfirm: vi.fn() });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith("r");
    rerender(<UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={unseen} art={new Map()} onClose={() => {}} view={{ kind: "results", runId: "r" }} onConfirm={vi.fn()} />);
    // Leave the result for the picks, then come back to the same run through History in the same mount: the panel still
    // says unseen (it is not read again), so only the flow's own guard keeps a second call away.
    press(/Try another strategy/);
    expect(screen.getAllByRole("radio").length).toBeGreaterThan(0);
    // Strategy, Bracket, Commander, then the intro, where History is offered.
    press("Back");
    press("Back");
    press("Back");
    press("History");
    fireEvent.click(screen.getAllByRole("button", { name: /led by/ })[0]);
    expect(screen.getByRole("dialog", { name: preconUpgradeCopy.flow.resultTitle })).toBeInTheDocument();
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("lets a later showing mark again when the call was rejected", async () => {
    seen.mockRejectedValueOnce(new Error("offline"));
    open(panel({ runs: [{ ...run, seenAt: null }] }), { view: { kind: "results", runId: "r" } });
    expect(seen).toHaveBeenCalledTimes(1);
    await act(async () => {});
    press("History");
    fireEvent.click(screen.getAllByRole("button", { name: /led by/ })[0]);
    expect(screen.getByRole("dialog", { name: preconUpgradeCopy.flow.resultTitle })).toBeInTheDocument();
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("tells the caller which run it showed, once", () => {
    const onSeen = vi.fn();
    open(panel({ runs: [{ ...run, seenAt: null }] }), { view: { kind: "results", runId: "r" }, onSeen });
    expect(onSeen).toHaveBeenCalledOnce();
    expect(onSeen).toHaveBeenCalledWith("r");
  });

  it("leaves a result already seen alone, and marks nothing on the picks", () => {
    open(panel({ runs: [run] }), { view: { kind: "results", runId: "r" } });
    expect(seen).not.toHaveBeenCalled();
    cleanup();
    open(panel({ runs: [{ ...run, seenAt: null }] }), { view: { kind: "results", runId: "r" }, onConfirm: vi.fn() });
    expect(seen).toHaveBeenCalledTimes(1);
    seen.mockClear();
    press(/Try another strategy/);
    expect(screen.getAllByRole("radio").length).toBeGreaterThan(0);
    expect(seen).not.toHaveBeenCalled();
  });
});

describe("UpgradeFlow's scroll", () => {
  it("opens each step at its top", () => {
    open();
    const body = screen.getByRole("dialog").querySelector<HTMLElement>(".overflow-y-auto")!;
    body.scrollTop = 300;
    press("Next · Commander");
    expect(body.scrollTop).toBe(0);
    body.scrollTop = 300;
    // A pick is made in the step, so it moves nothing.
    fireEvent.click(screen.getByRole("radio", { name: /Rootha/ }));
    expect(body.scrollTop).toBe(300);
    press(guidedBuildCopy.sheet.next.bracket);
    expect(body.scrollTop).toBe(0);
  });
});
