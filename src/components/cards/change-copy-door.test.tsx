// Change copy opens at the press (Hugh, 2026-12-24): the chooser stands on its shapes while the card is read, says in place
// when it could not be, and a chooser closed while it reads is not opened again by the late answer.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ openMoveCopy: vi.fn(), pickOtherDeck: vi.fn(), dropOtherDeckPick: vi.fn() }));
vi.mock("../../app/decks/move-copy-actions", () => m);
vi.mock("../../app/decks/assignment-actions", () => ({ assignCopy: vi.fn() }));

import { gotItCopy } from "../../lib/copy/i-got-it";
import { moveCopyCopy } from "../../lib/copy/move-copy";
import { ChangeCopyDoor } from "./change-copy-door";

const c = gotItCopy.receipt;
const READ = {
  card: {
    oracleId: "sol", cardName: "", arrived: 1, ownedBefore: 0, fromImport: true, owned: 1,
    claimants: [
      { deckId: "eldrazi", deckName: "HD - Eldrazi", quantity: 1, commanderCopies: 0, granted: 0, since: 1, versionNumber: 1, allocated: 1 },
      { deckId: "brago", deckName: "HD - Brago", quantity: 1, commanderCopies: 0, granted: 0, since: 2, versionNumber: 1, allocated: 0 },
    ],
  },
  other: { decks: [], pendingDeckIds: [] },
};
const press = () => fireEvent.click(screen.getByTestId("change-copy-link"));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("ChangeCopyDoor", () => {
  it("opens at the press, then draws the decks", async () => {
    let land!: (v: unknown) => void;
    m.openMoveCopy.mockReturnValue(new Promise((r) => { land = r; }));
    render(<ChangeCopyDoor oracleId="sol" cardName="Sol Ring" owned={1} />);
    press();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByText("HD - Brago")).toBeNull();
    await act(async () => { land(READ); });
    expect(screen.getByText("HD - Brago")).toBeTruthy();
  });

  it("says in the chooser when the read fails, and Try again reads again", async () => {
    m.openMoveCopy.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(READ);
    render(<ChangeCopyDoor oracleId="sol" cardName="Sol Ring" owned={1} />);
    await act(async () => { press(); });
    expect(screen.getByRole("dialog").textContent).toContain(moveCopyCopy.loadFailed);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: c.tryAgain })); });
    expect(screen.getByText("HD - Brago")).toBeTruthy();
  });

  it("a late answer opens nothing once the chooser is closed", async () => {
    let land!: (v: unknown) => void;
    m.openMoveCopy.mockReturnValue(new Promise((r) => { land = r; }));
    render(<ChangeCopyDoor oracleId="sol" cardName="Sol Ring" owned={1} />);
    press();
    fireEvent.click(screen.getByRole("button", { name: c.done }));
    await act(async () => { land(READ); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
