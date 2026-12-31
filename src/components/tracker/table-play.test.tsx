// The table's play seats with the setter's guests appended (D10 addendum, E3, G6).
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  seen: [] as unknown[],
  rosters: [] as string[],
  go: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  load: vi.fn(),
  sheet: null as null | { setup: unknown; onReady: (r: unknown) => void; onClose: () => void },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: m.replace, push: m.push }) }));
vi.mock("../../app/friends/table/setup-actions", () => ({ loadNewGameAction: m.load }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));
vi.mock("./table-new-game", () => ({
  TableNewGame: (p: { setup: unknown; onReady: (r: unknown) => void; onClose: () => void }) => {
    m.sheet = p;
    return <div data-testid="new-game-sheet">{p.setup ? "read" : "reading"}</div>;
  },
}));
vi.mock("./play-surface", () => ({
  PlaySurface: (p: { seats: unknown[] | null; roster: string; onNewGame?: (go: () => void) => void }) => {
    m.seen.push(p.seats);
    m.rosters.push(p.roster);
    return (
      <>
        <div data-testid="surface">{p.seats ? p.seats.length : "none"}</div>
        {p.onNewGame ? <button onClick={() => p.onNewGame!(m.go)}>new game</button> : null}
      </>
    );
  },
}));

import type { PlaySeat } from "../../lib/tracker/seat";
import { trackerCopy } from "../../lib/copy/tracker";
import { readTableGuests, writeTableGuests } from "../../lib/tracker/table-guests";
import { TablePlay, withGuests } from "./table-play";

const seat = (n: number): PlaySeat => ({ seat: n, you: n === 1, name: `P${n}`, art: null, partnerArt: null, commander: "", partner: null, deck: null });

describe("withGuests", () => {
  it("numbers guests on from the table's highest seat, after the table's seats", () => {
    const out = withGuests([seat(1), seat(2)], [{ name: "Sam" }, { name: "Rae" }]);
    expect(out?.map((s) => [s.seat, s.name, s.guest ?? false])).toEqual([[1, "P1", false], [2, "P2", false], [3, "Sam", true], [4, "Rae", true]]);
  });

  it("answers null over six seats in all, so Start stays unavailable", () => {
    expect(withGuests([seat(1), seat(2), seat(3), seat(4), seat(5)], [{ name: "A" }, { name: "B" }])).toBeNull();
  });

  it("keeps six seats exactly", () => {
    expect(withGuests([seat(1), seat(2), seat(3), seat(4), seat(5)], [{ name: "A" }])).toHaveLength(6);
  });
});

describe("TablePlay", () => {
  beforeEach(() => {
    localStorage.clear();
    m.seen.length = 0;
    m.rosters.length = 0;
    m.sheet = null;
    vi.clearAllMocks();
  });
  afterEach(cleanup);
  const props = (seats: PlaySeat[] | null) => ({ tableId: "t1", roster: "r", expiresAt: Date.now() + 3_600_000, backHref: "/friends/table/t1", podName: null, seats }) as unknown as Parameters<typeof TablePlay>[0];

  it("draws the surface once the device read lands, never before, so setup never opens on a table about to gain seats", async () => {
    writeTableGuests("t1", [{ key: "g1", name: "Sam" }], Date.now() + 3_600_000);
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    expect(await screen.findByTestId("surface")).toHaveTextContent("3");
    expect(m.seen.every((s) => (s as unknown[]).length === 3)).toBe(true);
  });

  it("passes the seats through unchanged with no guests", async () => {
    const seats = [seat(1), seat(2)];
    render(<TablePlay {...props(seats)} />);
    await screen.findByTestId("surface");
    expect(m.seen.at(-1)).toBe(seats);
  });

  const press = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "new game" }));
    await act(async () => {});
  };

  it("asks for tonight's decks at the press and goes on only once the sheet answers, on the table as it is now", async () => {
    m.load.mockResolvedValue({ kind: "friends" });
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    fireEvent.click(await screen.findByRole("button", { name: "new game" }));
    expect(screen.getByTestId("new-game-sheet")).toHaveTextContent("reading");
    await act(async () => {});
    expect(screen.getByTestId("new-game-sheet")).toHaveTextContent("read");
    expect(m.go).not.toHaveBeenCalled();
    act(() => m.sheet!.onReady({ tableId: "t1", now: { roster: "r2", seats: [seat(1), seat(2), seat(3)] }, guests: [{ key: "g1", name: "Sam" }] }));
    expect(m.go).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("new-game-sheet")).toBeNull();
    expect(screen.getByTestId("surface")).toHaveTextContent("4");
    expect(m.rosters.at(-1)).toBe("r2");
    expect(readTableGuests("t1").map((g) => g.name)).toEqual(["Sam"]);
  });

  it("closing the sheet goes nowhere, also when the read lands late", async () => {
    let land = (_: unknown) => {};
    m.load.mockReturnValue(new Promise((r) => (land = r)));
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    fireEvent.click(await screen.findByRole("button", { name: "new game" }));
    act(() => m.sheet!.onClose());
    await act(async () => land({ kind: "friends" }));
    expect(screen.queryByTestId("new-game-sheet")).toBeNull();
    expect(m.go).not.toHaveBeenCalled();
  });

  it("closing the sheet while Next saves keeps the result", async () => {
    m.load.mockResolvedValue({ kind: "friends" });
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    await press();
    const { onReady, onClose } = m.sheet!;
    act(() => onClose());
    act(() => onReady({ tableId: "t1", now: { roster: "r2", seats: [seat(1), seat(2)] }, guests: [] }));
    expect(m.go).not.toHaveBeenCalled();
    expect(m.rosters.at(-1)).toBe("r");
  });

  it("goes on with the last game's seats when the table cannot be read, and says so", async () => {
    m.load.mockRejectedValue(new Error("offline"));
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    await press();
    expect(m.go).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(trackerCopy.result.newGameOffline);
  });

  it("goes on quietly when the table has closed, and asks nothing where no seats are drawn", async () => {
    m.load.mockResolvedValue(null);
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    await press();
    expect(m.go).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    render(<TablePlay {...props(null)} />);
    await screen.findByTestId("surface");
    expect(screen.queryByRole("button", { name: "new game" })).toBeNull();
  });

  it("leaves for the table's page over six seats, and for /play when no friend is left", async () => {
    m.load.mockResolvedValue({ kind: "pod" });
    render(<TablePlay {...props([seat(1), seat(2)])} />);
    await press();
    act(() => m.sheet!.onReady({ tableId: "t1", now: { roster: "r2", seats: [1, 2, 3, 4, 5, 6, 7].map(seat) }, guests: [] }));
    expect(m.push).toHaveBeenCalledWith("/friends/table/t1");
    await press();
    act(() => m.sheet!.onReady(null));
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith("/play?from=table"));
    expect(m.go).not.toHaveBeenCalled();
  });
});
