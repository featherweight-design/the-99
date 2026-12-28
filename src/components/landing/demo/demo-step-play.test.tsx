// The last step's table: it opens on the demo's game, and Escape closes what is open over the table before it can reach the demo's
// own dialog, which closes on it.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { trackerCopy } from "../../../lib/copy/tracker";
import type { Projected } from "../../../lib/demo/projected";
import { StepPlay } from "./demo-step-play";

afterEach(cleanup);

const data = { decks: { played: { deckName: "Ashen Banner Parade", commander: { name: "Ashling, the Limitless", artCropUri: null } } } } as unknown as Projected;

describe("StepPlay", () => {
  it("seats four players on the demo's game", () => {
    render(<StepPlay data={data} />);
    expect(screen.getAllByTestId("tracker-panel")).toHaveLength(4);
    for (const name of ["Chandra", "Jace", "Liliana", "Ajani"]) expect(screen.getByRole("button", { name: `${name}’s sheet` })).toBeInTheDocument();
  });

  // The demo's dialog listens on the window (`useDialogA11y`), so that is where the key must not arrive.
  const escapeFrom = (el: Element) => {
    const dialog = vi.fn();
    window.addEventListener("keydown", dialog);
    fireEvent.keyDown(el, { key: "Escape" });
    window.removeEventListener("keydown", dialog);
    return dialog.mock.calls.length;
  };

  it("closes the Menu on Escape and keeps the key from the dialog around it, then lets the next one through", () => {
    render(<StepPlay data={data} />);
    fireEvent.click(screen.getByTestId("strip-menu"));
    expect(screen.getByTestId("strip-menu-turns")).toBeInTheDocument();
    expect(escapeFrom(screen.getByTestId("strip-menu-turns"))).toBe(0);
    expect(screen.queryByTestId("strip-menu-turns")).toBeNull();
    expect(escapeFrom(screen.getByTestId("strip-menu"))).toBe(1);
  });

  it("closes the dice menu, then a roll with focus left on the page, before the dialog", () => {
    render(<StepPlay data={data} />);
    fireEvent.click(screen.getByTestId("strip-dice"));
    expect(escapeFrom(document.body)).toBe(0);
    expect(screen.queryByTestId("dice-menu")).toBeNull();
    fireEvent.click(screen.getByTestId("strip-dice"));
    fireEvent.click(screen.getByRole("menuitem", { name: trackerCopy.dice.d20Aria }));
    expect(screen.getByTestId("dice-roll")).toBeInTheDocument();
    expect(escapeFrom(document.body)).toBe(0);
    expect(screen.queryByTestId("dice-roll")).toBeNull();
    expect(escapeFrom(document.body)).toBe(1);
  });

  it("draws a roll outside the scaled table, so a landed die's button sits on the die", () => {
    render(<StepPlay data={data} />);
    fireEvent.click(screen.getByTestId("strip-dice"));
    fireEvent.click(screen.getByRole("menuitem", { name: trackerCopy.dice.d20Aria }));
    expect(screen.getByTestId("dice-roll").closest("[style*='scale(']")).toBeNull();
    expect(screen.getAllByTestId("tracker-panel")[0].closest("[style*='scale(']")).not.toBeNull();
  });

  it("keeps a roll to the table: its result is placed on the table, not on the window", async () => {
    render(<StepPlay data={data} />);
    fireEvent.click(screen.getByTestId("strip-dice"));
    fireEvent.click(screen.getByRole("menuitem", { name: trackerCopy.dice.d20Aria }));
    const result = (await screen.findByTestId("dice-value")).parentElement!.parentElement!;
    expect(result).toHaveClass("absolute");
    expect(result).not.toHaveClass("fixed");
    expect(screen.getByTestId("demo-play")).toContainElement(result);
  });
});
