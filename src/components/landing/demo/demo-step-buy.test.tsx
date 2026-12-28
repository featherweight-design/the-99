// Buy only what's missing: the sheet stands open on a card a friend has a spare of, and Ask, Take and Undo swap move the step's own
// state. On the committed data, so the step is checked on what the landing ships.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { spareCopy } from "../../../lib/copy/social";
import { swapToolsCopy } from "../../../lib/copy/swap-tools";
import { projected } from "../../../lib/demo/projected";
import { DemoProviders } from "./demo-providers";
import { StepBuy } from "./demo-step-buy";

const fetchMock = vi.fn();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const data = projected()!;
const draw = () => render(<DemoProviders onOpen={() => {}} onClose={() => {}} openOracleId={null}><StepBuy data={data} /></DemoProviders>);
const sheet = () => screen.getByTestId("demo-buy-sheet");

describe("StepBuy", () => {
  it("opens on Extraplanar Lens, with a friend's spare over the cheaper cards", () => {
    draw();
    expect(within(sheet()).getByRole("heading", { name: spareCopy.modalTitleBoth })).toBeInTheDocument();
    expect(within(sheet()).getByText("Jace")).toBeInTheDocument();
    const lens = data.decks.under.cards.find((c) => c.name === "Extraplanar Lens")!;
    expect(within(sheet()).getAllByTestId("stand-in-pick")).toHaveLength(data.buyWays.cards[lens.oracleId].picks.length);
  });

  it("says which row the sheet stands open on before any press", () => {
    draw();
    const open = screen.getAllByTestId("other-ways").filter((b) => b.getAttribute("aria-expanded") === "true");
    expect(open.map((b) => b.getAttribute("aria-label"))).toEqual([expect.stringContaining("Extraplanar Lens")]);
  });

  it("puts focus back on the row's press when a swap is undone from the list, and on Take from the sheet", () => {
    draw();
    const first = () => within(sheet()).getAllByRole("button", { name: /^Take / })[0];
    const label = first().getAttribute("aria-label");
    first().focus();
    fireEvent.click(first());
    const undo = within(sheet()).getByRole("button", { name: /^Undo/ });
    undo.focus();
    fireEvent.click(undo);
    expect(document.activeElement).toHaveAttribute("aria-label", label);
    fireEvent.click(first());
    const listUndo = within(screen.getByTestId("swap-receipt")).getByRole("button");
    listUndo.focus();
    fireEvent.click(listUndo);
    expect(document.activeElement).toHaveAttribute("data-testid", "other-ways");
  });

  it("marks every over-limit row with cheaper cards, and no other", () => {
    draw();
    expect(screen.getAllByTestId("other-ways")).toHaveLength(Object.keys(data.buyWays.cards).length);
  });

  it("asks a friend in memory: the row reads Requested and nothing is fetched", async () => {
    draw();
    fireEvent.click(within(sheet()).getByTestId("friend-spare-ask"));
    await waitFor(() => expect(within(sheet()).getByTestId("friend-spare-status")).toHaveTextContent(spareCopy.request.requested));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes a stand-in, leaves a receipt in the row's place, and puts the card back on Undo swap", () => {
    draw();
    const before = screen.getAllByTestId("other-ways").length;
    fireEvent.click(within(sheet()).getAllByRole("button", { name: /^Take / })[1]);
    expect(within(sheet()).getByTestId("stand-in-taken")).toHaveFocus();
    expect(within(sheet()).queryByRole("button", { name: /^Take / })).toBeNull();
    expect(screen.getAllByTestId("other-ways")).toHaveLength(before - 1);
    fireEvent.click(within(screen.getByTestId("swap-receipt")).getByRole("button"));
    expect(screen.queryByTestId("swap-receipt")).toBeNull();
    expect(screen.getAllByTestId("other-ways")).toHaveLength(before);
  });

  it("turns the sheet to the row pressed, with no friends' section where no friend has one", () => {
    draw();
    const opal = screen.getAllByTestId("other-ways").find((b) => b.getAttribute("aria-label")?.includes("Mox Opal"))!;
    fireEvent.click(opal);
    expect(opal).toHaveAttribute("aria-expanded", "true");
    expect(within(sheet()).getByRole("heading", { name: swapToolsCopy.sheet.title })).toBeInTheDocument();
    expect(within(sheet()).queryByTestId("friend-spares")).toBeNull();
  });
});
