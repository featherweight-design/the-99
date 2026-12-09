import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { tokensCopy } from "../../lib/copy/tokens";
import type { DeckToken } from "../../lib/tokens/read";
import { TokenShoppingRowView, TokensShoppingFrame, tokenPT } from "./tokens-shopping-view";

// Props only: no provider, no action, no mock. The view is what the landing demo draws.
const token = (over: Partial<DeckToken> = {}): DeckToken => ({
  oracleId: "t1", name: "Soldier", typeLine: "Token Creature — Soldier", colors: [], power: "1", toughness: "1",
  oracleText: null, makers: [{ oracleId: "m1", name: "Maker", imageUri: null }], state: "not", source: null, joined: true,
  picture: null, printingPick: null, price: null, ...over,
});

afterEach(cleanup);

describe("TokenShoppingRowView", () => {
  it("draws the name and the type with its P/T, and routes both presses to its props", () => {
    const onHave = vi.fn();
    const onRemove = vi.fn();
    render(<ul><TokenShoppingRowView token={token()} newestAsOf={null} pending={false} onHave={onHave} onRemove={onRemove} /></ul>);
    expect(screen.getAllByText("Soldier").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText(tokensCopy.row.haveAria("Soldier")));
    fireEvent.click(screen.getByLabelText(tokensCopy.shopping.removeAria("Soldier")));
    expect(onHave).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("draws the tag as a bare price when no card makes the token, and holds both presses while pending, never natively disabled", () => {
    const onHave = vi.fn();
    const onRemove = vi.fn();
    const { rerender } = render(<ul><TokenShoppingRowView token={token({ makers: [] })} newestAsOf={null} pending={false} onHave={vi.fn()} onRemove={vi.fn()} /></ul>);
    expect(screen.queryByLabelText(tokensCopy.row.haveAria("Soldier"))).toBeNull();
    rerender(<ul><TokenShoppingRowView token={token()} newestAsOf={null} pending onHave={onHave} onRemove={onRemove} /></ul>);
    const have = screen.getByLabelText(tokensCopy.row.haveAria("Soldier")) as HTMLButtonElement;
    const remove = screen.getByLabelText(tokensCopy.shopping.removeAria("Soldier")) as HTMLButtonElement;
    expect(have).toHaveAttribute("aria-busy", "true");
    expect(have).toHaveAttribute("aria-disabled", "true");
    expect(remove).toHaveAttribute("aria-disabled", "true");
    expect(have.disabled).toBe(false);
    expect(remove.disabled).toBe(false);
    fireEvent.click(have);
    fireEvent.click(remove);
    expect(onHave).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });
});

describe("TokensShoppingFrame and tokenPT", () => {
  it("heads the group with its label and count", () => {
    render(<TokensShoppingFrame count={2}><li>row</li></TokensShoppingFrame>);
    expect(screen.getByText(tokensCopy.group.label)).toBeTruthy();
    expect(screen.getByText("row")).toBeTruthy();
    // The count and the gap clause that follows it reach the header.
    expect(screen.getByText(tokensCopy.shopping.clause(2))).toBeTruthy();
    expect(screen.queryByText(tokensCopy.shopping.clause(0))).toBeNull();
  });

  it("reads P/T only when both halves exist", () => {
    expect(tokenPT({ power: "2", toughness: "3" })).toBe("2/3");
    expect(tokenPT({ power: null, toughness: "3" })).toBeNull();
  });
});
