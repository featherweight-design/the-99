// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { availabilityCopy } from "../../lib/copy/availability";

const undoPullCardsFromDeck = vi.hoisted(() => vi.fn());
vi.mock("../../app/decks/actions", () => ({ undoPullCardsFromDeck }));

const { HeldPullToast } = await import("./held-pull-toast");
const h = availabilityCopy.deckSummary.heldIn;
const pulled = ["a", "b"].map((oracleId) => ({
  oracleId, draft: { quantity: 1, auto: false }, versionId: "v1", release: "2026-12-19T00:00:00.000Z", printing: null,
}));
afterEach(() => { cleanup(); undoPullCardsFromDeck.mockReset(); });
const draw = () => render(<HeldPullToast sourceDeckId="elves" askingDeckId="thranduil" deckName="Elves" pulled={pulled} onDone={vi.fn()} />);

describe("HeldPullToast (held copies P3)", () => {
  it("counts what moved, and takes focus from the pressed row", () => {
    const row = document.createElement("div");
    row.setAttribute("data-held-row", "");
    const press = document.createElement("button");
    row.append(press);
    document.body.append(row);
    press.focus();
    draw();
    expect(screen.getByText(h.toast(2, "Elves"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: h.undo })).toHaveFocus();
    row.remove();
  });

  it("waits with its word kept and the busy edge, then says the cards are back", async () => {
    let answer: (v: unknown) => void = () => {};
    undoPullCardsFromDeck.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    draw();
    const undo = screen.getByRole("button", { name: new RegExp(h.undo) });
    fireEvent.click(undo);
    expect(undo).toHaveAttribute("aria-busy", "true");
    expect(undo).not.toBeDisabled();
    expect(undo.querySelector("[data-busy-edge]")).not.toBeNull();
    expect(undoPullCardsFromDeck).toHaveBeenCalledWith("elves", "thranduil", pulled);
    await act(async () => answer({ ok: true }));
    await waitFor(() => expect(screen.getByText(h.undone(2, "Elves"))).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: h.undo })).toBeNull();
  });

  it("becomes the deck's alert when the Undo is refused", async () => {
    undoPullCardsFromDeck.mockResolvedValueOnce({ ok: false, message: h.undoRefused("Elves") });
    draw();
    fireEvent.click(screen.getByRole("button", { name: h.undo }));
    expect(await screen.findByRole("alert")).toHaveTextContent(h.undoRefused("Elves"));
  });
});
