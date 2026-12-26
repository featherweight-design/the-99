// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const stub = vi.hoisted(() => ({ park: vi.fn(), unpark: vi.fn(), out: vi.fn(), undo: vi.fn(), parkMany: vi.fn(), unparkMany: vi.fn() }));

vi.mock("../../app/decks/maybe-actions", () => ({
  parkCard: stub.park,
  unparkCard: stub.unpark,
  promoteMaybeCard: vi.fn(),
  sendCardOut: stub.out,
  undoMaybeMove: stub.undo,
  parkCards: stub.parkMany,
  unparkCards: stub.unparkMany,
}));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import type { MaybeCard } from "../../lib/decks/maybe-read";
import { maybeCopy } from "../../lib/copy/maybe";
import { DeckMaybeProvider } from "./deck-maybe-context";
import { useDeckMaybe } from "./deck-maybe-handle";

afterEach(cleanup);

const DECK = "00000000-0000-4000-8000-0000000000d1";
const held: MaybeCard = { oracleId: "c1", name: "Card 1", manaCost: null, typeLine: "Creature", owned: true, imageUri: null };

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

// A deck row's ⋮ Send: the answer it awaits, and the refusal line it reads once it is back in place.
function OutProbe({ id, onAnswer, onUndo = () => {} }: { id: string; onAnswer: (ok: boolean) => void; onUndo?: (ok: boolean) => void }) {
  const m = useDeckMaybe();
  if (!m) return null;
  return (
    <>
      <button type="button" onClick={() => void m.out({ oracleId: id, name: id }, "list")().then(onAnswer)}>{`send ${id}`}</button>
      <button type="button" onClick={() => void m.undo(id, true, "promote").then(onUndo)}>{`undo ${id}`}</button>
      <button type="button" onClick={() => m.clearOutRefusal(id)}>{`clear ${id}`}</button>
      <button type="button" onClick={() => m.remove({ oracleId: id, name: id, manaCost: null, typeLine: null, owned: false, imageUri: null })}>{`box remove ${id}`}</button>
      <p data-testid="line">{m.outRefusal(id) ?? ""}</p>
    </>
  );
}

describe("the deck row's ⋮ Send to Maybeboard", () => {
  it("a refusal answers false, is kept for the row's line under itself, and draws no toast", async () => {
    stub.out.mockReset().mockResolvedValue({ ok: false, message: maybeCopy.error.full });
    const onAnswer = vi.fn();
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <OutProbe id="c1" onAnswer={onAnswer} />
      </DeckMaybeProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("send c1")); });
    expect(stub.out).toHaveBeenCalledWith(DECK, "c1", "list");
    expect(onAnswer).toHaveBeenCalledWith(false);
    expect(screen.getByTestId("line").textContent).toBe(maybeCopy.error.full);
    expect(screen.getAllByText(maybeCopy.error.full)).toHaveLength(1);
  });

  it("an accepted send answers true and leaves no line", async () => {
    stub.out.mockReset().mockResolvedValue({ ok: true, undo: { op: "promote", oracleId: "c1" } });
    const onAnswer = vi.fn();
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <OutProbe id="c1" onAnswer={onAnswer} />
      </DeckMaybeProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("send c1")); });
    expect(onAnswer).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("line").textContent).toBe("");
  });

  it("the box draws the send at once, and the server call waits for the row's starter", () => {
    stub.out.mockReset().mockReturnValue(new Promise(() => {}));
    function Lazy() {
      const m = useDeckMaybe();
      if (!m) return null;
      return <button type="button" onClick={() => void m.out({ oracleId: "c1", name: "c1" }, "list")}>lazy</button>;
    }
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <Lazy />
        <Probe id="c1" />
      </DeckMaybeProvider>,
    );
    fireEvent.click(screen.getByText("lazy"));
    expect(screen.getByText("c1:on")).toBeTruthy();
    expect(stub.out).not.toHaveBeenCalled();
  });

  it("a refused send's line goes on the card's next press", async () => {
    stub.out.mockReset().mockResolvedValue({ ok: false, message: maybeCopy.error.full });
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <OutProbe id="c1" onAnswer={() => {}} />
      </DeckMaybeProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("send c1")); });
    expect(screen.getByTestId("line").textContent).toBe(maybeCopy.error.full);
    fireEvent.click(screen.getByText("clear c1"));
    expect(screen.getByTestId("line").textContent).toBe("");
  });

  it("the slot's Undo replays the send's own promote token", async () => {
    stub.out.mockReset().mockResolvedValue({ ok: true, undo: { op: "promote", oracleId: "c1" } });
    stub.undo.mockReset().mockResolvedValue({ ok: true, undo: null });
    stub.unpark.mockReset().mockResolvedValue({ ok: true, undo: { op: "park", oracleId: "c1", source: "list", addedAt: null } });
    const onUndo = vi.fn();
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <OutProbe id="c1" onAnswer={() => {}} onUndo={onUndo} />
      </DeckMaybeProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("send c1")); });
    await act(async () => { fireEvent.click(screen.getByText("undo c1")); });
    expect(stub.undo).toHaveBeenCalledWith(DECK, { op: "promote", oracleId: "c1" });
    expect(onUndo).toHaveBeenLastCalledWith(true);
  });

  it("the slot's Undo refuses a move a later box press made, rather than replay it", async () => {
    stub.out.mockReset().mockResolvedValue({ ok: true, undo: { op: "promote", oracleId: "c1" } });
    stub.undo.mockReset().mockResolvedValue({ ok: true, undo: null });
    stub.unpark.mockReset().mockResolvedValue({ ok: true, undo: { op: "park", oracleId: "c1", source: "list", addedAt: null } });
    const onUndo = vi.fn();
    render(
      <DeckMaybeProvider deckId={DECK} cards={[]}>
        <OutProbe id="c1" onAnswer={() => {}} onUndo={onUndo} />
      </DeckMaybeProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("send c1")); });
    await act(async () => { fireEvent.click(screen.getByText("box remove c1")); });
    await act(async () => { fireEvent.click(screen.getByText("undo c1")); });
    expect(stub.undo).not.toHaveBeenCalled();
    expect(onUndo).toHaveBeenLastCalledWith(false);
  });
});

describe("several cards in one press", () => {
  const settled = vi.fn();
  function Many() {
    const m = useDeckMaybe();
    return <button type="button" onClick={() => m?.sendAll(["c1", "c2"], !m.holds("c1"), settled)}>many</button>;
  }
  const drawMany = (cards: MaybeCard[] = []) => render(
    <DeckMaybeProvider deckId={DECK} cards={cards}><Probe id="c1" /><Probe id="c2" /><Many /></DeckMaybeProvider>,
  );

  it("lights them all at the press, over one action", () => {
    stub.parkMany.mockReset().mockReturnValue(new Promise(() => {}));
    drawMany();
    fireEvent.click(screen.getByText("many"));
    expect(screen.getByText("c1:on")).toBeTruthy();
    expect(screen.getByText("c2:on")).toBeTruthy();
  });

  it("rolls them all back on a refusal, and hands its words to the caller rather than the page's toast", async () => {
    settled.mockReset();
    stub.parkMany.mockReset().mockResolvedValue({ ok: false, message: "Full." });
    drawMany();
    await act(async () => { fireEvent.click(screen.getByText("many")); });
    expect(stub.parkMany).toHaveBeenCalledWith(DECK, ["c1", "c2"], "suggested");
    expect(screen.getByText("c1:off")).toBeTruthy();
    expect(screen.getByText("c2:off")).toBeTruthy();
    expect(settled).toHaveBeenCalledWith({ ok: false, message: "Full." });
    expect(screen.queryByText("Full.")).toBeNull();
  });

  it("hands back the cards that moved, which may be fewer than it asked for", async () => {
    settled.mockReset();
    stub.parkMany.mockReset().mockResolvedValue({ ok: true, changed: true, undo: null, sent: ["c2"] });
    drawMany();
    await act(async () => { fireEvent.click(screen.getByText("many")); });
    expect(settled).toHaveBeenCalledWith({ ok: true, ids: ["c2"] });
  });

  it("speaks of the cards, not one card, when the move did not go through", async () => {
    settled.mockReset();
    stub.parkMany.mockReset().mockRejectedValue(new Error("offline"));
    drawMany();
    await act(async () => { fireEvent.click(screen.getByText("many")); });
    expect(settled).toHaveBeenCalledWith({ ok: false, message: maybeCopy.error.fallbackMany });
  });

  it("takes them back the same way", async () => {
    stub.unparkMany.mockReset().mockReturnValue(new Promise(() => {}));
    drawMany([held, { ...held, oracleId: "c2", name: "Card 2" }]);
    await act(async () => { fireEvent.click(screen.getByText("many")); });
    expect(stub.unparkMany).toHaveBeenCalledWith(DECK, ["c1", "c2"]);
    expect(screen.getByText("c1:off")).toBeTruthy();
    expect(screen.getByText("c2:off")).toBeTruthy();
  });
});
