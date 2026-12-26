import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckStrategies } from "../../lib/commander-strategies/deck";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { DeckMaybeCtx, type DeckMaybeValue, type SentAll } from "./deck-maybe-handle";
import { RefineStrategy } from "./refine-strategy";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../app/decks/tuning-hub-actions", () => ({ readRefineStrategy: vi.fn() }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

const copy = strategyIdeasCopy.refine;
const card = (n: number, owned = false) => ({ oracleId: `c${n}`, name: `Card ${n}`, imageUri: null, owned, availability: null, price: null, job: `job ${n}` });
const words = { role: "strategy" as const, pitch: "p", why: "w", early: "e", catch: "c", hinge: null, hingeOracleId: null };
const data: DeckStrategies = {
  newestAsOf: null, sets: { c1: ["dsk"] }, leads: ["boss"],
  strategies: {
    typical: null,
    ideas: [
      { ...words, id: "whole", kind: "build", name: "Walkers", cards: [card(1), card(2, true)] },
      { ...words, id: "extra", kind: "add", name: "Sagas", cards: [card(1), card(3, true), card(4)] },
    ],
  },
};

const sendAll = vi.fn();
const onEditWins = vi.fn();
const onSwaps = vi.fn();
const maybe = (held: readonly string[]) => ({ holds: (id: string) => held.includes(id), sendAll }) as unknown as DeckMaybeValue;
type Props = Partial<React.ComponentProps<typeof RefineStrategy>>;
const tree = (held: readonly string[], over: Props) => (
  <CardDetailProvider>
    <DeckMaybeCtx.Provider value={maybe(held)}>
      <RefineStrategy deckId="d" commander="Boss" inDeck={new Set(["c1"])} wins="It grinds." onEditWins={onEditWins} onSwaps={onSwaps} read={read} {...over} />
    </DeckMaybeCtx.Provider>
  </CardDetailProvider>
);
const read = vi.fn(async (): Promise<DeckStrategies | null> => data);
const draw = async (held: readonly string[] = [], over: Props = {}) => {
  const view = render(tree(held, over));
  await act(async () => {});
  return { ...view, again: (next: readonly string[], o: Props = over) => view.rerender(tree(next, o)) };
};
const strategy = (name: string) => within(screen.getByRole("heading", { name }).closest("article")!);

beforeEach(() => { sendAll.mockReset(); onEditWins.mockReset(); onSwaps.mockReset(); read.mockReset().mockResolvedValue(data); });

describe("Refine strategy", () => {
  it("measures each strategy against the deck, and counts the missing cards the reader owns", async () => {
    await draw();
    expect(strategy("Walkers").getByText(copy.inDeck(1, 2))).toBeInTheDocument();
    expect(strategy("Walkers").getByText(copy.more(1))).toBeInTheDocument();
    expect(strategy("Sagas").getByText(copy.inDeck(1, 3))).toBeInTheDocument();
  });

  it("opens the swaps for a strategy the deck is short of, with every card of it", async () => {
    const { again } = await draw();
    fireEvent.click(strategy("Sagas").getByRole("button", { name: copy.swapsAria("Sagas") }));
    expect(onSwaps).toHaveBeenCalledWith(expect.objectContaining({ id: "extra", name: "Sagas", kind: "add" }));
    expect(onSwaps.mock.calls[0]![0].cards.map((c: { oracleId: string }) => c.oracleId)).toEqual(["c1", "c3", "c4"]);
    again([], { inDeck: new Set(["c1", "c3", "c4"]) });
    expect(strategy("Sagas").queryByRole("button", { name: copy.swapsAria("Sagas") })).toBeNull();
    expect(strategy("Walkers").getByRole("button", { name: copy.swapsAria("Walkers") })).toBeInTheDocument();
  });

  it("follows the list as it changes, without another read", async () => {
    const { again } = await draw();
    again([], { inDeck: new Set(["c1", "c2"]) });
    expect(strategy("Walkers").getByText(copy.inDeck(2, 2))).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("holds the shapes until the Overview has answered too, then lands once", async () => {
    const { again } = await draw([], { wins: undefined });
    expect(screen.queryByRole("heading", { name: "Walkers" })).toBeNull();
    again([], { wins: "It grinds." });
    expect(screen.getByRole("heading", { name: "Walkers" })).toBeInTheDocument();
    expect(screen.getByText("It grinds.")).toBeInTheDocument();
  });

  it("goes to the full Overview from how the deck wins, and leaves the box out with no plan", async () => {
    const { again } = await draw();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.edit.replace(" →", "")) }));
    expect(onEditWins).toHaveBeenCalledTimes(1);
    again([], { wins: null });
    expect(screen.queryByText(copy.now)).toBeNull();
  });

  it("says a failed read plainly", async () => {
    read.mockRejectedValue(new Error("down"));
    await draw();
    expect(screen.getByText(copy.failed.heading)).toBeInTheDocument();
  });
});

describe("an addition's missing cards to the Maybeboard", () => {
  it("is offered on an addition alone, and sends only what is in neither place", async () => {
    await draw(["c3"]);
    expect(strategy("Walkers").queryByRole("button", { name: /Maybeboard/ })).toBeNull();
    fireEvent.click(strategy("Sagas").getByRole("button", { name: copy.maybeAria(1, "Sagas") }));
    expect(sendAll).toHaveBeenCalledWith(["c4"], true, expect.any(Function));
  });

  it("says they are there, and Undo takes back this press's cards alone", async () => {
    // c3 was there already, on another device: the server sent c4 alone.
    sendAll.mockImplementation((_ids: string[], _to: boolean, settled: (r: SentAll) => void) => settled({ ok: true, ids: ["c4"] }));
    const { again } = await draw();
    fireEvent.click(screen.getByRole("button", { name: copy.maybeAria(2, "Sagas") }));
    again(["c3", "c4"]);
    expect(screen.getByText(copy.sent(2))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: copy.undoAria("Sagas") }));
    expect(sendAll).toHaveBeenLastCalledWith(["c4"], false, expect.any(Function));
  });

  it("keeps Undo to press again when it is refused", async () => {
    const { again } = await draw();
    fireEvent.click(screen.getByRole("button", { name: copy.maybeAria(2, "Sagas") }));
    again(["c3", "c4"]);
    sendAll.mockImplementation((_ids: string[], _to: boolean, settled: (r: SentAll) => void) => settled({ ok: false, message: "Offline." }));
    fireEvent.click(screen.getByRole("button", { name: copy.undoAria("Sagas") }));
    expect(screen.getByText("Offline.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.undoAria("Sagas") })).toBeInTheDocument();
  });

  it("offers no Undo for cards an earlier visit sent", async () => {
    await draw(["c3", "c4"]);
    expect(screen.getByText(copy.sent(2))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.undoAria("Sagas") })).toBeNull();
  });

  it("puts a refusal under the press", async () => {
    sendAll.mockImplementation((_ids: string[], _to: boolean, settled: (r: SentAll) => void) => settled({ ok: false, message: "No room." }));
    await draw();
    fireEvent.click(screen.getByRole("button", { name: copy.maybeAria(2, "Sagas") }));
    expect(strategy("Sagas").getByText("No room.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.maybeAria(2, "Sagas") })).toBeInTheDocument();
  });
});
