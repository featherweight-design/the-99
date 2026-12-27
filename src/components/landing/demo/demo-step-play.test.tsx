// The last step's table: it opens on the demo's game, and Escape closes what is open over the table before it can reach the demo's
// own dialog, which closes on it.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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

  it("closes the Menu on Escape and keeps the key from the dialog around it, then lets the next one through", () => {
    const outside = vi.fn();
    render(<div onKeyDown={outside}><StepPlay data={data} /></div>);
    fireEvent.click(screen.getByTestId("strip-menu"));
    expect(screen.getByTestId("strip-menu-turns")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId("strip-menu-turns"), { key: "Escape" });
    expect(screen.queryByTestId("strip-menu-turns")).toBeNull();
    expect(outside).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByTestId("strip-menu"), { key: "Escape" });
    expect(outside).toHaveBeenCalledTimes(1);
  });
});
