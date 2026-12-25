import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { StrategyRead } from "@/lib/strategy/load";
import type { StrategyAxis } from "@/lib/strategy/score";
import { toFocus, type Focus } from "@/lib/strategy/focus-pick";
import { StrategyBlock } from "./strategy-block";
import { strategyFocusCopy } from "../../lib/copy/strategy-focus";

const axis = (key: StrategyAxis["key"], copies: number): StrategyAxis => ({ key, family: "theme", copies, score: copies });
const ok = (over: Partial<StrategyRead> = {}): StrategyRead => ({
  strategy: { state: "ok", axes: [axis("typal:Ally", 22), axis("spellslinger", 14), axis("tokens", 11)] },
  picks: [],
  pending: null,
  ...over,
});

function draw(read: StrategyRead, focus: Focus | null = null) {
  const onPick = vi.fn();
  const view = render(<StrategyBlock read={read} focus={focus} refused={false} onPick={onPick} />);
  return { ...view, onPick, group: () => screen.getByRole("group") };
}

describe("StrategyBlock", () => {
  it("lists each strategy with its count and an empty checkbox, and says no focus yet", () => {
    const { group } = draw(ok());
    const rows = within(group()).getAllByRole("checkbox");
    expect(rows.map((r) => r.textContent)).toEqual(["Allies22 cards", "Spells matter14 cards", "Tokens11 cards"]);
    expect(rows.every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    expect(screen.getByText(strategyFocusCopy.noFocusClause)).toBeTruthy();
    expect(screen.getByText(strategyFocusCopy.footNone)).toBeTruthy();
    expect(document.querySelectorAll('[data-centre="empty"]').length).toBeGreaterThan(0);
  });

  it("picks a focus by its legend row, and Clear focus clears it", () => {
    const { group, onPick } = draw(ok(), "tokens");
    expect(within(group()).getByRole("checkbox", { name: /Tokens/ }).getAttribute("aria-checked")).toBe("true");
    expect(document.querySelectorAll('[data-centre="medallion"]').length).toBeGreaterThan(0);
    // A second row joins the first, and a press on a picked one takes it back out.
    fireEvent.click(within(group()).getByRole("checkbox", { name: /Allies/ }));
    expect(onPick).toHaveBeenLastCalledWith(toFocus(["tokens", "typal:Ally"]));
    fireEvent.click(within(group()).getByRole("checkbox", { name: /Tokens/ }));
    expect(onPick).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole("button", { name: strategyFocusCopy.clearFocus }));
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  it("holds two: both arcs and glyphs light, the other rows are unavailable, and nothing is replaced silently", () => {
    const { group, onPick } = draw(ok(), toFocus(["tokens", "spellslinger"]));
    expect(screen.getByText(strategyFocusCopy.kickerFull)).toBeTruthy();
    const rows = within(group()).getAllByRole("checkbox");
    expect(rows.map((r) => [r.getAttribute("aria-checked"), (r as HTMLButtonElement).disabled])).toEqual([["false", true], ["true", false], ["true", false]]);
    // Two rings are drawn (phone and desktop), each with both.
    expect(document.querySelectorAll('[data-arc="focus"]').length).toBe(4);
    expect(document.querySelectorAll('[data-centre="medallion"] svg').length).toBe(4);
    expect(screen.getByText(strategyFocusCopy.footFocus(["Tokens", "Spells matter"]))).toBeTruthy();
    fireEvent.click(rows[1]);
    expect(onPick).toHaveBeenLastCalledWith("tokens");
  });

  it("names the focus in the band and the foot, and opens Suggested changes from the foot when none is picked", () => {
    const onOpen = vi.fn();
    const { rerender } = render(<StrategyBlock read={ok()} focus={null} refused={false} onPick={vi.fn()} onOpenSuggested={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: strategyFocusCopy.openSuggested }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByText(strategyFocusCopy.themes(3))).toBeTruthy();
    rerender(<StrategyBlock read={ok()} focus="tokens" refused={false} onPick={vi.fn()} onOpenSuggested={onOpen} />);
    expect(screen.getByText(strategyFocusCopy.footFocus(["Tokens"]))).toBeTruthy();
    expect(screen.queryByRole("button", { name: strategyFocusCopy.openSuggested })).toBeNull();
  });

  it("counts pending changes since the last commit, and grows the focus arc", () => {
    const { group } = draw(ok({ pending: { tokens: { added: 2, removed: 0 }, spellslinger: { added: 0, removed: 1 } } }), "tokens");
    // The live 11 Tokens include the 2 added: the legend reads the committed 9, then +2.
    expect(within(group()).getByRole("checkbox", { name: /Tokens/ }).textContent).toBe("Tokens9 +2 cards✓");
    expect(within(group()).getByRole("checkbox", { name: /Spells/ }).textContent).toBe("Spells matter15 −1 cards");
    expect(document.querySelectorAll('[data-arc="growth"]').length).toBeGreaterThan(0);
  });

  it("keeps a focus outside the top five as a sixth, marked row", () => {
    const read = ok({ picks: [{ key: "mill", axis: axis("mill", 4), inTop: false }] });
    const { group } = draw(read, "mill");
    const sixth = within(group()).getAllByRole("checkbox").at(-1)!;
    expect(sixth.textContent).toBe("Millyour focus4 cards✓");
    expect(sixth.getAttribute("aria-checked")).toBe("true");
  });

  it("draws one box, and no pick, when the deck is too small", () => {
    draw({ strategy: { state: "tooSmall", nonland: 18 }, picks: [], pending: null });
    expect(screen.getByText(/This one has 18\./)).toBeTruthy();
    expect(document.querySelector('[data-strategy-empty="tooSmall"]')).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("draws one box, and no pick, when nothing stands out", () => {
    draw({ strategy: { state: "none" }, picks: [], pending: null });
    expect(screen.getByText(strategyFocusCopy.none.lead)).toBeTruthy();
    expect(document.querySelector('[data-strategy-empty="none"]')).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByText(strategyFocusCopy.noFocusClause)).toBeNull();
  });

  it("names the count's noun by the figure drawn first", () => {
    const { group } = draw(ok({ strategy: { state: "ok", axes: [axis("tokens", 1)] }, pending: { tokens: { added: 0, removed: 1 } } }));
    expect(within(group()).getByRole("checkbox").textContent).toBe("Tokens2 −1 cards");
  });
});
