// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const stub = vi.hoisted(() => ({ park: vi.fn(), unpark: vi.fn() }));

vi.mock("../../app/decks/maybe-actions", () => ({
  parkCard: stub.park,
  unparkCard: stub.unpark,
  promoteMaybeCard: vi.fn(),
  sendCardOut: vi.fn(),
  undoMaybeMove: vi.fn(),
}));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import type { MaybeCard } from "../../lib/decks/maybe-read";
import { DeckMaybeProvider } from "./deck-maybe-context";
import { useDeckMaybe } from "./deck-maybe-handle";

afterEach(cleanup);

const DECK = "00000000-0000-4000-8000-0000000000d1";
const held: MaybeCard = { oracleId: "c1", name: "Card 1", manaCost: null, owned: true, imageUri: null };

// One park/unpark control per card: its label is what the box's `holds` says right now.
function Probe({ id }: { id: string }) {
  const m = useDeckMaybe();
  if (!m) return null;
  const on = m.holds(id);
  return <button type="button" onClick={() => (on ? m.unpark({ oracleId: id, name: id }) : m.park({ oracleId: id, name: id }, "search"))}>{`${id}:${on ? "on" : "off"}`}</button>;
}

const draw = (cards: MaybeCard[]) =>
  render(
    <DeckMaybeProvider deckId={DECK} cards={cards}>
      <Probe id="c1" />
      <Probe id="c2" />
    </DeckMaybeProvider>,
  );

describe("the Maybeboard's optimistic presses", () => {
  it("lights the card at the press, before the action answers", () => {
    stub.park.mockReset().mockReturnValue(new Promise(() => {}));
    draw([]);
    fireEvent.click(screen.getByText("c1:off"));
    expect(screen.getByText("c1:on")).toBeTruthy();
  });

  it("takes the card off at the press", () => {
    stub.unpark.mockReturnValue(new Promise(() => {}));
    draw([held]);
    fireEvent.click(screen.getByText("c1:on"));
    expect(screen.getByText("c1:off")).toBeTruthy();
  });

  it("rolls a refused press back", async () => {
    stub.park.mockResolvedValue({ ok: false, message: "No." });
    draw([]);
    await act(async () => { fireEvent.click(screen.getByText("c1:off")); });
    expect(screen.getByText("c1:off")).toBeTruthy();
  });

  it("does not hold another card's press behind a slow one", async () => {
    stub.park.mockReset().mockReturnValue(new Promise(() => {}));
    draw([]);
    fireEvent.click(screen.getByText("c1:off"));
    fireEvent.click(screen.getByText("c2:off"));
    expect(screen.getByText("c1:on")).toBeTruthy();
    expect(screen.getByText("c2:on")).toBeTruthy();
    await waitFor(() => expect(stub.park).toHaveBeenCalledTimes(2));
  });
});
